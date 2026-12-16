\set ON_ERROR_STOP on
-- Isolated database fixture. Never execute against a deployed application database.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE TABLE public.products(id uuid PRIMARY KEY,active boolean,checkout_enabled boolean,bling_product_id bigint);
CREATE TABLE public.commerce_v2_products(id uuid PRIMARY KEY,sales_product_id uuid,product_type text,access_days integer,student_delivery_active boolean);
CREATE TABLE public.commerce_v2_offers(id uuid PRIMARY KEY,product_id uuid,regular_price_cents integer,promotional_price_cents integer,promo_starts_on date,promo_ends_on date,currency text);
CREATE TABLE public.encounter_schedules(product_id uuid PRIMARY KEY,event_date date,starts_at time,ends_at time);
CREATE TABLE public.encounter_access_links(product_id uuid PRIMARY KEY,url text);
CREATE TABLE public.commerce_v2_materials(id uuid PRIMARY KEY,is_archived boolean,available_to_student boolean,storage_path text);
CREATE TABLE public.commerce_v2_product_materials(product_id uuid,material_id uuid,release_mode text,release_date date,created_at timestamptz DEFAULT now());
CREATE TABLE public.commerce_v2_material_product_eligibility(product_id uuid,material_id uuid);
CREATE TABLE public.orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),product_id uuid REFERENCES public.products(id),customer_document text,metadata jsonb DEFAULT '{"payment_method":"pix"}',status text,amount_cents integer,currency text DEFAULT 'BRL',access_days integer);
CREATE UNIQUE INDEX orders_one_pending_per_product_document_method_idx ON public.orders
 (product_id,customer_document,(metadata->>'payment_method')) WHERE status='pending'
 AND customer_document IS NOT NULL AND metadata->>'payment_method' IN ('pix','boleto') AND metadata->>'fiscal_analysis_quote_id' IS NULL;
-- Representative existing duplicate guard: scope is the product before migration.
CREATE FUNCTION public.guard_first_purchase_duplicate_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.orders existing
   where existing.product_id=NEW.product_id and existing.id IS DISTINCT FROM NEW.id
   AND existing.customer_document=NEW.customer_document AND existing.status IN ('pending','paid'))
 THEN RAISE EXCEPTION 'Duplicate purchase'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_first_purchase_duplicate_order BEFORE INSERT ON public.orders FOR EACH ROW EXECUTE FUNCTION public.guard_first_purchase_duplicate_order();
INSERT INTO public.products VALUES('10000000-0000-0000-0000-000000000001',true,true,1234);
INSERT INTO public.commerce_v2_products VALUES('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','online_event',90,true);
INSERT INTO public.commerce_v2_offers VALUES(gen_random_uuid(),'20000000-0000-0000-0000-000000000001',29700,NULL,NULL,NULL,'BRL');
INSERT INTO public.encounter_schedules VALUES('10000000-0000-0000-0000-000000000001',current_date+10,'19:30','21:00');
INSERT INTO public.encounter_access_links VALUES('10000000-0000-0000-0000-000000000001','https://meet.google.com/aaa-bbbb-ccc');
INSERT INTO public.commerce_v2_materials VALUES('30000000-0000-0000-0000-000000000001',false,true,'test.pdf');
INSERT INTO public.commerce_v2_product_materials VALUES('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','scheduled',current_date+8,now());
INSERT INTO public.commerce_v2_material_product_eligibility VALUES('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001');
INSERT INTO public.orders(id,product_id,customer_document,status,amount_cents,access_days) VALUES
 ('40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','111','paid',9700,90),
 ('40000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','222','pending',9700,90);

\ir ../../supabase/migrations/20261215_encounter_classes.sql

DO $$
DECLARE p uuid:='10000000-0000-0000-0000-000000000001'; c uuid:='20000000-0000-0000-0000-000000000001'; m uuid:='30000000-0000-0000-0000-000000000001'; first uuid; second uuid; failed boolean;
BEGIN
 SELECT id INTO first FROM public.encounter_classes WHERE product_id=p AND class_number=1 AND is_open;
 IF first IS NULL THEN RAISE EXCEPTION 'First class was not seeded'; END IF;
 IF EXISTS(SELECT 1 FROM public.orders WHERE encounter_class_id IS NOT NULL OR amount_cents<>9700 OR access_days<>90) THEN RAISE EXCEPTION 'Historical orders were modified'; END IF;
 IF has_table_privilege('anon','public.encounter_classes','SELECT') OR has_function_privilege('authenticated','public.open_next_encounter_class(uuid,uuid,date,time,time,text,integer,integer,date,date,integer,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Public access must be revoked'; END IF;
 -- A deployment without a compatible checkout must refuse to switch.
 failed:=false;
 BEGIN
  PERFORM public.open_next_encounter_class(c,first,current_date+30,'13:00','15:00','https://meet.google.com/ddd-eeee-fff',19700,NULL,NULL,NULL,60,jsonb_build_array(jsonb_build_object('material_id',m,'release_mode','scheduled','release_date',current_date+28)));
 EXCEPTION WHEN raise_exception THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'Switch allowed before checkout validation'; END IF;
 INSERT INTO public.encounter_class_checkout_ready(product_id) VALUES(p);
 second:=public.open_next_encounter_class(c,first,current_date+30,'13:00','15:00','https://meet.google.com/ddd-eeee-fff',19700,NULL,NULL,NULL,60,jsonb_build_array(jsonb_build_object('material_id',m,'release_mode','scheduled','release_date',current_date+28)));
 IF second IS NULL OR second=first OR (SELECT count(*) FROM public.encounter_classes WHERE product_id=p AND is_open)<>1 OR NOT EXISTS(SELECT 1 FROM public.encounter_classes WHERE id=second AND is_open AND class_number=2) THEN RAISE EXCEPTION 'Switch was not atomic'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.encounter_classes WHERE id=first AND NOT is_open AND event_date=current_date+10 AND meeting_url='https://meet.google.com/aaa-bbbb-ccc' AND regular_price_cents=29700) THEN RAISE EXCEPTION 'First class snapshot incorrect'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.encounter_class_materials WHERE class_id=first AND material_id=m AND release_date=current_date+8) OR NOT EXISTS(SELECT 1 FROM public.encounter_class_materials WHERE class_id=second AND material_id=m AND release_date=current_date+28) THEN RAISE EXCEPTION 'Materials were mixed'; END IF;
 -- Same customer may buy the second class even if the first is paid or pending.
 INSERT INTO public.orders(product_id,customer_document,status,amount_cents,access_days,encounter_class_id) VALUES(p,'111','pending',19700,90,second),(p,'222','pending',19700,90,second);
 IF (SELECT count(*) FROM public.orders WHERE encounter_class_id=second AND access_days=60)<>2 THEN RAISE EXCEPTION 'New enrollment access period not frozen'; END IF;
 failed:=false;BEGIN INSERT INTO public.orders(product_id,customer_document,status,amount_cents,encounter_class_id) VALUES(p,'333','pending',19700,NULL);
 EXCEPTION WHEN raise_exception THEN failed:=true;END;
 IF NOT failed THEN RAISE EXCEPTION 'Stale first-class checkout accepted'; END IF;
 failed:=false;BEGIN INSERT INTO public.orders(product_id,customer_document,status,amount_cents,encounter_class_id) VALUES(p,'111','pending',19700,second);
 EXCEPTION WHEN raise_exception OR unique_violation THEN failed:=true;END;
 IF NOT failed THEN RAISE EXCEPTION 'New class duplicate accepted'; END IF;
 failed:=false;BEGIN INSERT INTO public.orders(product_id,customer_document,status,amount_cents,encounter_class_id) VALUES(p,'333','pending',9700,second);
 EXCEPTION WHEN raise_exception THEN failed:=true;END;
 IF NOT failed THEN RAISE EXCEPTION 'Outdated price accepted'; END IF;
 -- Existing payment reconciliation keeps the first class, even after the switch.
 UPDATE public.orders SET status='paid' WHERE id='40000000-0000-0000-0000-000000000002';
 IF NOT EXISTS(SELECT 1 FROM public.orders WHERE id='40000000-0000-0000-0000-000000000002' AND status='paid' AND encounter_class_id IS NULL AND amount_cents=9700 AND access_days=90) THEN RAISE EXCEPTION 'Old pending order was not preserved'; END IF;
 failed:=false;BEGIN UPDATE public.orders SET encounter_class_id=second WHERE id='40000000-0000-0000-0000-000000000001';
 EXCEPTION WHEN raise_exception THEN failed:=true;END;
 IF NOT failed THEN RAISE EXCEPTION 'Existing order transferred to second class'; END IF;
END $$;
