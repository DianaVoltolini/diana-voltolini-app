-- Preserve purchased access terms independently of later catalog edits.
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS access_days integer CHECK (access_days BETWEEN 0 AND 36500);
-- Existing digital purchases retain the historical 90-day contract.
UPDATE public.orders o SET access_days=90
FROM public.commerce_v2_products c
WHERE c.sales_product_id=o.product_id AND c.product_type IN ('ebook','online_event') AND o.access_days IS NULL;
CREATE OR REPLACE FUNCTION public.snapshot_order_access_days() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  SELECT CASE WHEN p.code='ASSINATURA-FISCAL-001' THEN NULL ELSE c.access_days END
    INTO NEW.access_days
    FROM public.products p
    LEFT JOIN public.commerce_v2_products c ON c.sales_product_id=p.id
    WHERE p.id=NEW.product_id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER snapshot_order_access_days BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.snapshot_order_access_days();
