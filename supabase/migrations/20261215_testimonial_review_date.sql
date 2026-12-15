-- Acrescenta somente o horário do envio original ao feed autorizado. Compatível com o site anterior.
-- Nenhuma publicação, autorização ou registro existente é alterado.
CREATE OR REPLACE VIEW public.testimonial_public_feed
WITH (security_invoker = true) AS
WITH sources AS (
  SELECT t.id, t.on_home, t.on_product, t.internal_only, t.updated_at,
    f.rating, f.comment, f.allow_publication, f.allow_name_publication, f.reviewer_name, f.created_at AS reviewed_at,
    lower(p.code) AS product_code, p.name AS product_name, 'customer'::text AS origin
  FROM public.testimonial_publications t
  JOIN public.customer_order_feedback f ON f.id=t.order_feedback_id
  JOIN public.orders o ON o.id=f.order_id
  JOIN public.products p ON p.id=o.product_id
  UNION ALL
  SELECT t.id, t.on_home, t.on_product, t.internal_only, t.updated_at,
    f.rating, f.comment, f.allow_publication, f.allow_name_publication, f.reviewer_name, f.created_at AS reviewed_at,
    'analise-fiscal-individual'::text, 'Análise Fiscal Individual'::text, 'customer'::text
  FROM public.testimonial_publications t
  JOIN public.fiscal_analysis_feedback f ON f.id=t.fiscal_feedback_id
  UNION ALL
  SELECT t.id, t.on_home, t.on_product, t.internal_only, t.updated_at,
    f.rating, f.comment, f.allow_publication, f.allow_name_publication, f.reviewer_name, f.created_at AS reviewed_at,
    t.public_product_code,
    CASE t.public_product_code
      WHEN 'analise-fiscal-individual' THEN 'Análise Fiscal Individual'
      WHEN 'diagnostico-expresso-ibs-cbs' THEN 'Diagnóstico Expresso IBS/CBS'
      WHEN 'assinatura-fiscal-001' THEN 'Fiscal na Prática'
      WHEN 'ebook-ibscbs-001' THEN 'IBS e CBS na Prática'
      WHEN 'ebook-ibscbs-002' THEN 'CBS e IBS nos serviços'
      WHEN 'enc-rt-2027-001' THEN 'Encontro Online'
      ELSE 'Experiência com nosso trabalho'
    END, 'public'::text
  FROM public.testimonial_publications t
  JOIN public.public_testimonial_feedback f ON f.id=t.public_feedback_id
)
SELECT s.id, s.rating, s.comment,
  CASE WHEN s.allow_name_publication THEN NULLIF(btrim(s.reviewer_name),'') ELSE NULL END AS display_name,
  s.product_code, s.product_name, s.origin,
  s.on_home AND cfg.show_home AS on_home,
  s.on_product AND cfg.show_product_pages AND s.product_code IS NOT NULL AS on_product,
  s.updated_at, s.reviewed_at
FROM sources s CROSS JOIN public.testimonial_settings cfg
WHERE cfg.id=1 AND s.allow_publication AND NOT s.internal_only
  AND (NOT s.allow_name_publication OR NULLIF(btrim(s.reviewer_name),'') IS NOT NULL)
  AND ((s.on_home AND cfg.show_home) OR (s.on_product AND cfg.show_product_pages AND s.product_code IS NOT NULL));

REVOKE ALL ON public.testimonial_public_feed FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.testimonial_public_feed TO service_role;
COMMENT ON VIEW public.testimonial_public_feed IS 'Projeção sanitizada dos depoimentos autorizados, selecionados e habilitados; uso exclusivo do servidor do site.';
