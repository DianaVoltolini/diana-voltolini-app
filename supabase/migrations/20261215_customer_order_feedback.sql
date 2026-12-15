-- O feedback fiscal permanece na tabela original (incluindo consentimentos históricos).
ALTER TABLE public.fiscal_analysis_feedback ADD COLUMN IF NOT EXISTS reviewer_name text
 CHECK (reviewer_name IS NULL OR char_length(btrim(reviewer_name)) BETWEEN 2 AND 120);

CREATE TABLE IF NOT EXISTS public.customer_order_feedback (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id),
 user_id uuid NOT NULL REFERENCES auth.users(id),
 scope_key text NOT NULL,
 reviewer_name text NOT NULL CHECK (char_length(btrim(reviewer_name)) BETWEEN 2 AND 120),
 rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
 comment text NOT NULL CHECK (char_length(btrim(comment)) BETWEEN 10 AND 2000),
 allow_publication boolean NOT NULL DEFAULT false,
 allow_name_publication boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (user_id, scope_key),
 CHECK (NOT allow_name_publication OR allow_publication)
);
CREATE INDEX IF NOT EXISTS customer_order_feedback_created_idx ON public.customer_order_feedback(created_at DESC);
ALTER TABLE public.customer_order_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.customer_order_feedback FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.customer_order_feedback TO service_role;

-- Validação independente da interface. A chave de avaliação é criada no banco,
-- não pode ser inventada para contornar a unicidade.
CREATE OR REPLACE FUNCTION public.customer_order_feedback_validate()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE target_product uuid; target_code text;
BEGIN
 SELECT o.product_id, lower(p.code) INTO target_product,target_code
 FROM public.orders o JOIN public.products p ON p.id=o.product_id
 WHERE o.id=NEW.order_id AND o.user_id=NEW.user_id AND o.status='paid' AND o.paid_at IS NOT NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Compra paga não pertence ao usuário'; END IF;
 IF target_code='analise-fiscal-individual' THEN
  RAISE EXCEPTION 'Avalie a contratação fiscal concluída';
 ELSIF target_code='diagnostico-expresso-ibs-cbs' THEN
  IF NOT EXISTS(SELECT 1 FROM public.diagnostics d WHERE d.order_id=NEW.order_id AND d.user_id=NEW.user_id AND d.status='completed') THEN
   RAISE EXCEPTION 'Diagnóstico ainda não concluído';
  END IF;
  NEW.scope_key:='order:'||NEW.order_id::text;
 ELSE
  NEW.scope_key:='product:'||target_product::text;
 END IF;
 RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_customer_order_feedback_validate ON public.customer_order_feedback;
CREATE TRIGGER trg_customer_order_feedback_validate BEFORE INSERT ON public.customer_order_feedback
 FOR EACH ROW EXECUTE FUNCTION public.customer_order_feedback_validate();
-- Privado: nenhuma avaliação é publicada automaticamente.
COMMENT ON TABLE public.customer_order_feedback IS 'Avaliações privadas de compras confirmadas; divulgação depende de consentimento e revisão editorial.';
REVOKE ALL ON FUNCTION public.customer_order_feedback_validate() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.customer_order_feedback_validate() TO service_role;
