-- Vincula exclusivamente os cadastros existentes; não cria produtos ou pedidos.
DO $$
DECLARE catalog_id uuid; sale_id uuid; current_link uuid;
BEGIN
 SELECT id,sales_product_id INTO STRICT catalog_id,current_link
 FROM public.commerce_v2_products
 WHERE code='ANALISE-FISCAL-INDIVIDUAL' AND product_type='service' AND pricing_mode='individual'
 FOR UPDATE;
 SELECT id INTO STRICT sale_id FROM public.products WHERE code='ANALISE-FISCAL-INDIVIDUAL' FOR UPDATE;
 IF current_link IS NOT NULL AND current_link<>sale_id THEN
   RAISE EXCEPTION 'Vínculo comercial divergente';
 END IF;
 IF EXISTS (SELECT 1 FROM public.commerce_v2_products WHERE sales_product_id=sale_id AND id<>catalog_id) THEN
   RAISE EXCEPTION 'Produto financeiro já vinculado a outro cadastro';
 END IF;
 UPDATE public.commerce_v2_products SET sales_product_id=sale_id
 WHERE id=catalog_id AND sales_product_id IS NULL;
END $$;
