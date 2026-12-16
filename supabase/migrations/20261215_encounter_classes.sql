-- Um produto comercial (e um ID Bling), várias turmas. A primeira turma é
-- representada por encounter_class_id NULL nos pedidos anteriores à migração.
-- Não regravar pedidos existentes, valores, pagamentos ou access_days.
BEGIN;
CREATE TABLE public.encounter_classes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
 class_number integer NOT NULL CHECK(class_number>0),
 is_open boolean NOT NULL DEFAULT true,
 event_date date NOT NULL, starts_at time(0) NOT NULL, ends_at time(0) NOT NULL,
 meeting_url text CHECK(meeting_url IS NULL OR char_length(meeting_url) BETWEEN 1 AND 500),
 regular_price_cents integer NOT NULL CHECK(regular_price_cents>0),
 promotional_price_cents integer,
 promo_starts_on date, promo_ends_on date,
 access_days integer NOT NULL CHECK(access_days BETWEEN 0 AND 36500),
 delivery_active boolean NOT NULL,
 opened_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz,
 UNIQUE(product_id,class_number), UNIQUE(id,product_id),
 CHECK(ends_at>starts_at),
 CHECK((is_open AND closed_at IS NULL) OR (NOT is_open AND closed_at IS NOT NULL)),
 CHECK((promotional_price_cents IS NULL AND promo_starts_on IS NULL AND promo_ends_on IS NULL)
 OR (promotional_price_cents IS NOT NULL AND promotional_price_cents>0 AND promotional_price_cents<regular_price_cents
 AND promo_starts_on IS NOT NULL AND promo_ends_on IS NOT NULL AND promo_starts_on<=promo_ends_on))
);
CREATE UNIQUE INDEX encounter_one_open_class ON public.encounter_classes(product_id) WHERE is_open;
CREATE TABLE public.encounter_class_materials (
 class_id uuid NOT NULL REFERENCES public.encounter_classes(id) ON DELETE RESTRICT,
 material_id uuid NOT NULL REFERENCES public.commerce_v2_materials(id) ON DELETE RESTRICT,
 release_mode text NOT NULL CHECK(release_mode IN ('after_payment','scheduled')),
 release_date date, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(class_id,material_id),
 CHECK((release_mode='after_payment' AND release_date IS NULL) OR (release_mode='scheduled' AND release_date IS NOT NULL))
);
CREATE TABLE public.encounter_class_checkout_ready(
 product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE RESTRICT,
 verified_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.encounter_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.encounter_class_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.encounter_class_checkout_ready ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.encounter_classes,public.encounter_class_materials,public.encounter_class_checkout_ready FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.encounter_classes,public.encounter_class_materials,public.encounter_class_checkout_ready TO service_role;
ALTER TABLE public.orders ADD COLUMN encounter_class_id uuid;
ALTER TABLE public.orders ADD CONSTRAINT orders_encounter_class_product_fk
 FOREIGN KEY(encounter_class_id,product_id) REFERENCES public.encounter_classes(id,product_id) ON DELETE RESTRICT;
CREATE INDEX orders_encounter_class_idx ON public.orders(encounter_class_id) WHERE encounter_class_id IS NOT NULL;
-- Mantém a mesma proteção dos pedidos atuais; separa o escopo das turmas novas.
DROP INDEX public.orders_one_pending_per_product_document_method_idx;
CREATE UNIQUE INDEX orders_one_pending_per_product_document_method_idx ON public.orders
 (product_id,customer_document,(metadata->>'payment_method')) WHERE encounter_class_id IS NULL AND status='pending'
 AND customer_document IS NOT NULL AND metadata->>'payment_method' IN ('pix','boleto') AND metadata->>'fiscal_analysis_quote_id' IS NULL;
CREATE UNIQUE INDEX orders_one_pending_per_class_document_method_idx ON public.orders
 (encounter_class_id,customer_document,(metadata->>'payment_method')) WHERE encounter_class_id IS NOT NULL AND status='pending'
 AND customer_document IS NOT NULL AND metadata->>'payment_method' IN ('pix','boleto') AND metadata->>'fiscal_analysis_quote_id' IS NULL;
-- O gatilho existente também precisa distinguir turmas ao bloquear cobranças duplicadas.
DO $$ DECLARE original text; updated text; BEGIN
 SELECT pg_get_functiondef('public.guard_first_purchase_duplicate_order()'::regprocedure) INTO original;
 updated:=replace(original,'where existing.product_id=NEW.product_id','where existing.product_id=NEW.product_id
     and existing.encounter_class_id IS NOT DISTINCT FROM NEW.encounter_class_id');
 IF updated=original THEN RAISE EXCEPTION 'Gatilho de duplicidade divergente; revisar antes de migrar'; END IF;
 EXECUTE updated;
END $$;
-- A primeira edição mantém a configuração legada enquanto aberta; seu snapshot
-- é atualizado atomicamente no fechamento. Não altera as datas dos pedidos.
INSERT INTO public.encounter_classes(product_id,class_number,event_date,starts_at,ends_at,meeting_url,
 regular_price_cents,promotional_price_cents,promo_starts_on,promo_ends_on,access_days,delivery_active)
SELECT c.sales_product_id,1,s.event_date,s.starts_at,s.ends_at,l.url,
 o.regular_price_cents,o.promotional_price_cents,o.promo_starts_on,o.promo_ends_on,coalesce(c.access_days,90),c.student_delivery_active
 FROM public.commerce_v2_products c JOIN public.encounter_schedules s ON s.product_id=c.sales_product_id
 LEFT JOIN public.encounter_access_links l ON l.product_id=c.sales_product_id
 JOIN public.commerce_v2_offers o ON o.product_id=c.id
 WHERE c.product_type='online_event' AND c.sales_product_id IS NOT NULL
 AND o.currency='BRL' AND (SELECT count(*) FROM public.commerce_v2_offers z WHERE z.product_id=c.id)=1;

CREATE FUNCTION public.open_next_encounter_class(
 p_catalog_id uuid,p_expected_class uuid,p_event_date date,p_starts_at time,p_ends_at time,
 p_meeting_url text,p_regular integer,p_promo integer,p_promo_start date,p_promo_end date,p_access_days integer,
 p_releases jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c public.commerce_v2_products%ROWTYPE; old public.encounter_classes%ROWTYPE;
 sale public.products%ROWTYPE; cfg public.encounter_schedules%ROWTYPE;
 new_id uuid; n integer; snapshot_count integer; chosen_count integer;
BEGIN
 SELECT * INTO c FROM public.commerce_v2_products WHERE id=p_catalog_id AND product_type='online_event' FOR UPDATE;
 IF NOT FOUND OR c.sales_product_id IS NULL THEN RAISE EXCEPTION 'Produto de encontro inválido'; END IF;
 -- A mesma linha é bloqueada pelo gatilho das novas reservas de pedido.
 SELECT * INTO sale FROM public.products WHERE id=c.sales_product_id FOR UPDATE;
 IF NOT FOUND OR NOT sale.active OR NOT sale.checkout_enabled OR sale.bling_product_id IS NULL OR sale.bling_product_id<=0
 OR NOT EXISTS(SELECT 1 FROM public.encounter_class_checkout_ready WHERE product_id=sale.id)
 THEN RAISE EXCEPTION 'Checkout de turmas ainda não homologado'; END IF;
 SELECT * INTO old FROM public.encounter_classes WHERE product_id=sale.id AND is_open FOR UPDATE;
 IF NOT FOUND OR old.id IS DISTINCT FROM p_expected_class THEN RAISE EXCEPTION 'Turma atual alterada; recarregue'; END IF;
 IF p_event_date IS NULL OR p_event_date < (now() AT TIME ZONE 'America/Sao_Paulo')::date
 OR p_starts_at IS NULL OR p_ends_at IS NULL OR p_ends_at<=p_starts_at
 OR extract(second from p_starts_at)<>0 OR extract(second from p_ends_at)<>0
 OR p_access_days IS NULL OR p_access_days NOT BETWEEN 0 AND 36500
 OR p_meeting_url IS NULL OR p_meeting_url !~ '^https://(meet[.]google[.]com|calendar[.]google[.]com)/[^[:space:]]+$'
 OR p_regular IS NULL OR p_regular<=0 OR p_regular>1000000000
 OR (p_promo IS NULL AND (p_promo_start IS NOT NULL OR p_promo_end IS NOT NULL))
 OR (p_promo IS NOT NULL AND (p_promo<=0 OR p_promo>=p_regular OR p_promo_start IS NULL OR p_promo_end IS NULL OR p_promo_end<p_promo_start))
 OR p_releases IS NULL OR jsonb_typeof(p_releases)<>'array' OR jsonb_array_length(p_releases)>500
 THEN RAISE EXCEPTION 'Dados da nova turma inválidos'; END IF;
 IF old.class_number=1 THEN
  -- Congela a agenda, link e materiais da primeira turma no momento da troca.
  SELECT * INTO cfg FROM public.encounter_schedules WHERE product_id=sale.id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agenda anterior indisponível'; END IF;
  IF (SELECT count(*) FROM public.commerce_v2_offers WHERE product_id=c.id)<>1 THEN RAISE EXCEPTION 'Oferta anterior indisponível'; END IF;
  UPDATE public.encounter_classes t SET event_date=cfg.event_date,starts_at=cfg.starts_at,ends_at=cfg.ends_at,
   meeting_url=(SELECT url FROM public.encounter_access_links WHERE product_id=sale.id),
   regular_price_cents=o.regular_price_cents,promotional_price_cents=o.promotional_price_cents,
   promo_starts_on=o.promo_starts_on,promo_ends_on=o.promo_ends_on,
   access_days=coalesce(c.access_days,90),delivery_active=c.student_delivery_active
   FROM public.commerce_v2_offers o WHERE t.id=old.id AND o.product_id=c.id;
  INSERT INTO public.encounter_class_materials(class_id,material_id,release_mode,release_date,created_at)
   SELECT old.id,m.material_id,m.release_mode,m.release_date,m.created_at
   FROM public.commerce_v2_product_materials m JOIN public.commerce_v2_material_product_eligibility e
   ON e.product_id=m.product_id AND e.material_id=m.material_id WHERE m.product_id=c.id;
  SELECT * INTO old FROM public.encounter_classes WHERE id=old.id;
 END IF;
 IF p_event_date<=old.event_date THEN RAISE EXCEPTION 'A nova turma deve acontecer depois da anterior'; END IF;
 SELECT count(*) INTO snapshot_count FROM public.encounter_class_materials WHERE class_id=old.id;
 SELECT count(*),count(DISTINCT x.material_id) INTO n,chosen_count
 FROM jsonb_to_recordset(p_releases) AS x(material_id uuid,release_mode text,release_date date);
 IF snapshot_count=0 OR n<>snapshot_count OR chosen_count<>n OR EXISTS(
 SELECT 1 FROM jsonb_to_recordset(p_releases) AS x(material_id uuid,release_mode text,release_date date)
 LEFT JOIN public.encounter_class_materials m ON m.class_id=old.id AND m.material_id=x.material_id
 LEFT JOIN public.commerce_v2_materials f ON f.id=x.material_id
 WHERE m.material_id IS NULL OR f.id IS NULL OR f.is_archived OR NOT f.available_to_student OR f.storage_path IS NULL
 OR x.release_mode IS NULL OR x.release_mode NOT IN ('after_payment','scheduled')
 OR (x.release_mode='scheduled' AND x.release_date IS NULL)
 OR (x.release_mode='after_payment' AND x.release_date IS NOT NULL)
 ) THEN RAISE EXCEPTION 'Confira todos os materiais da turma'; END IF;
 -- A troca é indivisível; qualquer falha posterior desfaz o fechamento.
 UPDATE public.encounter_classes SET is_open=false,closed_at=now() WHERE id=old.id;
 INSERT INTO public.encounter_classes(product_id,class_number,event_date,starts_at,ends_at,meeting_url,
 regular_price_cents,promotional_price_cents,promo_starts_on,promo_ends_on,access_days,delivery_active)
 VALUES(sale.id,old.class_number+1,p_event_date,p_starts_at,p_ends_at,p_meeting_url,
 p_regular,p_promo,p_promo_start,p_promo_end,p_access_days,true) RETURNING id INTO new_id;
 INSERT INTO public.encounter_class_materials(class_id,material_id,release_mode,release_date)
 SELECT new_id,x.material_id,x.release_mode,x.release_date FROM jsonb_to_recordset(p_releases)
 AS x(material_id uuid,release_mode text,release_date date);
 RETURN new_id;
END; $$;
REVOKE ALL ON FUNCTION public.open_next_encounter_class(uuid,uuid,date,time,time,text,integer,integer,date,date,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.open_next_encounter_class(uuid,uuid,date,time,time,text,integer,integer,date,date,integer,jsonb) TO service_role;
CREATE FUNCTION public.guard_encounter_class_order() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE t public.encounter_classes%ROWTYPE; today date; expected integer;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF OLD.encounter_class_id IS DISTINCT FROM NEW.encounter_class_id OR
   (OLD.encounter_class_id IS NOT NULL AND OLD.product_id IS DISTINCT FROM NEW.product_id) THEN
   RAISE EXCEPTION 'Inscrição não pode trocar de turma';
  END IF;
  RETURN NEW;
 END IF;
 -- Evita uma reserva atravessar a troca de turma. Não depende de relógio do site.
 IF NOT EXISTS(SELECT 1 FROM public.encounter_classes WHERE product_id=NEW.product_id) THEN
  IF NEW.encounter_class_id IS NOT NULL THEN RAISE EXCEPTION 'Turma inválida'; END IF;
  RETURN NEW;
 END IF;
 PERFORM 1 FROM public.products WHERE id=NEW.product_id FOR SHARE;
 SELECT * INTO t FROM public.encounter_classes WHERE product_id=NEW.product_id AND is_open;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inscrições encerradas'; END IF;
 IF t.class_number=1 THEN
  IF NEW.encounter_class_id IS NOT NULL THEN RAISE EXCEPTION 'Inscrição inválida para primeira turma'; END IF;
  RETURN NEW; -- compatibilidade integral com as reservas existentes
 END IF;
 IF NEW.encounter_class_id IS DISTINCT FROM t.id THEN RAISE EXCEPTION 'A turma foi encerrada; atualize a página'; END IF;
 today:=(now() AT TIME ZONE 'America/Sao_Paulo')::date;
 IF today>t.event_date OR (today=t.event_date AND (now() AT TIME ZONE 'America/Sao_Paulo')::time>=t.starts_at) THEN RAISE EXCEPTION 'Inscrições encerradas'; END IF;
 expected:=CASE WHEN t.promotional_price_cents IS NOT NULL AND today BETWEEN t.promo_starts_on AND t.promo_ends_on
 THEN t.promotional_price_cents ELSE t.regular_price_cents END;
 IF NEW.amount_cents IS DISTINCT FROM expected OR NEW.currency IS DISTINCT FROM 'BRL' THEN RAISE EXCEPTION 'Preço desatualizado; atualize a página'; END IF;
 NEW.access_days:=t.access_days;
 RETURN NEW;
END; $$;
-- Nome posterior ao gatilho snapshot_order_access_days, para respeitar prazo da turma.
CREATE TRIGGER zz_guard_encounter_class_order BEFORE INSERT OR UPDATE OF encounter_class_id,product_id ON public.orders
 FOR EACH ROW EXECUTE FUNCTION public.guard_encounter_class_order();
REVOKE ALL ON FUNCTION public.guard_encounter_class_order() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.guard_encounter_class_order() TO service_role;
COMMIT;
