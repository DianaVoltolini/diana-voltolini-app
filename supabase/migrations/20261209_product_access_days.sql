-- Prazo comercial; NULL indica que ainda não há política configurada.
-- Zero indica acesso sem expiração, quando o consumidor da política for homologado.
ALTER TABLE public.commerce_v2_products ADD COLUMN IF NOT EXISTS access_days integer;
ALTER TABLE public.commerce_v2_products ADD CONSTRAINT commerce_v2_access_days_valid CHECK (access_days BETWEEN 0 AND 36500);
UPDATE public.commerce_v2_products SET access_days=90 WHERE product_type IN ('ebook','online_event') AND access_days IS NULL;
UPDATE public.commerce_v2_products SET access_days=30 WHERE code='ASSINATURA-FISCAL-001' AND access_days IS NULL;
COMMENT ON COLUMN public.commerce_v2_products.access_days IS 'Prazo comercial em dias; zero sem expiração; NULL não configurado. Assinatura usa rotina própria.';
