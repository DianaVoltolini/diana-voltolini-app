-- Preparação: nenhuma alteração nos produtos existentes.
CREATE OR REPLACE FUNCTION public.set_commerce_checkout_atomic(
 p_catalog_id uuid, p_sale_id uuid, p_expected_enabled boolean, p_enable boolean
) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE c public.commerce_v2_products%ROWTYPE; s public.products%ROWTYPE;
BEGIN
 SELECT * INTO c FROM public.commerce_v2_products WHERE id=p_catalog_id FOR UPDATE;
 IF NOT FOUND OR c.sales_product_id IS DISTINCT FROM p_sale_id OR c.pricing_mode IS DISTINCT FROM 'catalog' THEN RETURN false; END IF;
 SELECT * INTO s FROM public.products WHERE id=p_sale_id AND lower(code)=lower(c.code) FOR UPDATE;
 IF NOT FOUND OR s.checkout_enabled IS DISTINCT FROM p_expected_enabled THEN RETURN false; END IF;
 IF p_enable THEN
   IF s.currency IS DISTINCT FROM 'BRL' OR s.bling_product_id IS NULL OR s.bling_product_id<=0 THEN RETURN false; END IF;
   IF (SELECT count(*) FROM public.commerce_v2_offers WHERE product_id=c.id)<>1 OR NOT EXISTS (
     SELECT 1 FROM public.commerce_v2_offers o WHERE o.product_id=c.id AND o.currency='BRL' AND o.regular_price_cents>0
     AND (o.promotional_price_cents IS NULL OR (o.promotional_price_cents>0 AND o.promotional_price_cents<o.regular_price_cents AND o.promo_starts_on IS NOT NULL AND o.promo_ends_on IS NOT NULL AND o.promo_starts_on<=o.promo_ends_on))
   ) THEN RETURN false; END IF;
   IF c.product_type='ebook' THEN
     IF NOT EXISTS (SELECT 1 FROM public.commerce_v2_product_materials WHERE product_id=c.id)
       OR EXISTS (SELECT 1 FROM public.commerce_v2_product_materials l LEFT JOIN public.commerce_v2_materials m ON m.id=l.material_id WHERE l.product_id=c.id AND (l.release_mode IS DISTINCT FROM 'after_payment' OR m.id IS NULL OR m.is_archived IS DISTINCT FROM false OR m.available_to_student IS DISTINCT FROM true))
     THEN RETURN false; END IF;
     UPDATE public.commerce_v2_products SET student_delivery_active=true WHERE id=c.id;
   END IF;
   UPDATE public.products SET active=true,checkout_enabled=true WHERE id=s.id;
 ELSE
   UPDATE public.products SET checkout_enabled=false WHERE id=s.id;
 END IF;
 RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.set_commerce_checkout_atomic(uuid,uuid,boolean,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_commerce_checkout_atomic(uuid,uuid,boolean,boolean) TO service_role;
