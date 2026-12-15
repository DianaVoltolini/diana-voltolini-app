-- Divulgação editorial separada da avaliação original. Nenhuma divulgação inicial.
CREATE TABLE IF NOT EXISTS public.testimonial_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  show_home boolean NOT NULL DEFAULT false,
  show_product_pages boolean NOT NULL DEFAULT false,
  show_invite boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.testimonial_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Formulário público: não exige conta nem compra registrada. E-mail é interno.
CREATE TABLE IF NOT EXISTS public.public_testimonial_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reviewer_name text NOT NULL CHECK (char_length(btrim(reviewer_name)) BETWEEN 2 AND 120),
  contact_email text NOT NULL CHECK (char_length(contact_email) BETWEEN 5 AND 254 AND contact_email = lower(btrim(contact_email)) AND contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  experience_key text NOT NULL CHECK (experience_key IN (
    'analise-fiscal-individual','diagnostico-expresso-ibs-cbs','assinatura-fiscal-001',
    'ebook-ibscbs-001','ebook-ibscbs-002','enc-rt-2027-001','aula-gratuita','material-gratuito','atendimento-anterior','outro'
  )),
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK (char_length(btrim(comment)) BETWEEN 10 AND 2000),
  allow_publication boolean NOT NULL DEFAULT false,
  allow_name_publication boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT allow_name_publication OR allow_publication)
);
CREATE INDEX IF NOT EXISTS public_testimonial_feedback_created_idx ON public.public_testimonial_feedback(created_at DESC);
CREATE INDEX IF NOT EXISTS public_testimonial_feedback_email_idx ON public.public_testimonial_feedback(contact_email,created_at DESC);
ALTER TABLE public.public_testimonial_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.public_testimonial_feedback FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.public_testimonial_feedback TO service_role;

-- A gravação é atômica, limitando repetição por e-mail e volume global, mesmo em requisições simultâneas.
-- Sem acesso direto de usuários públicos ao banco. Nenhum depoimento é publicado pela função.
CREATE OR REPLACE FUNCTION public.submit_public_testimonial(
  p_name text, p_email text, p_experience text, p_rating integer, p_comment text,
  p_allow_publication boolean, p_allow_name_publication boolean
) RETURNS text
LANGUAGE plpgsql SECURITY INVOKER SET search_path=public,pg_temp AS $$
DECLARE normalized_email text := lower(btrim(p_email));
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('public_testimonial_submission',0));
  IF NOT EXISTS (SELECT 1 FROM public.testimonial_settings WHERE id=1 AND show_invite) THEN
    RETURN 'disabled';
  END IF;
  IF (SELECT count(*) FROM public.public_testimonial_feedback WHERE created_at >= now() - interval '1 hour') >= 60
    OR (SELECT count(*) FROM public.public_testimonial_feedback WHERE contact_email=normalized_email AND created_at >= now() - interval '24 hours') >= 3 THEN
    RETURN 'rate_limited';
  END IF;
  INSERT INTO public.public_testimonial_feedback
    (reviewer_name,contact_email,experience_key,rating,comment,allow_publication,allow_name_publication)
  VALUES (btrim(p_name),normalized_email,p_experience,p_rating,btrim(p_comment),p_allow_publication,p_allow_name_publication);
  RETURN 'submitted';
END;
$$;
REVOKE ALL ON FUNCTION public.submit_public_testimonial(text,text,text,integer,text,boolean,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_public_testimonial(text,text,text,integer,text,boolean,boolean) TO service_role;

CREATE TABLE IF NOT EXISTS public.testimonial_publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_feedback_id uuid UNIQUE REFERENCES public.customer_order_feedback(id) ON DELETE CASCADE,
  fiscal_feedback_id uuid UNIQUE REFERENCES public.fiscal_analysis_feedback(id) ON DELETE CASCADE,
  public_feedback_id uuid UNIQUE REFERENCES public.public_testimonial_feedback(id) ON DELETE CASCADE,
  on_home boolean NOT NULL DEFAULT false,
  on_product boolean NOT NULL DEFAULT false,
  internal_only boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(order_feedback_id, fiscal_feedback_id, public_feedback_id) = 1),
  CHECK (NOT internal_only OR (NOT on_home AND NOT on_product))
);

ALTER TABLE public.testimonial_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonial_publications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.testimonial_settings, public.testimonial_publications FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.testimonial_settings, public.testimonial_publications TO service_role;

-- Somente dados destinados à exibição; não inclui CPF, ID de cliente, pedido, protocolo ou e-mail.
-- A autorização original permanece obrigatória mesmo após uma eventual alteração de consentimento.
-- Não há acesso direto de anon/authenticated; o site consulta com credencial apenas no servidor.
CREATE OR REPLACE VIEW public.testimonial_public_feed
WITH (security_invoker = true) AS
WITH sources AS (
  SELECT t.id, t.on_home, t.on_product, t.internal_only, t.updated_at,
    f.rating, f.comment, f.allow_publication, f.allow_name_publication, f.reviewer_name,
    lower(p.code) AS product_code, p.name AS product_name, 'customer'::text AS origin
  FROM public.testimonial_publications t
  JOIN public.customer_order_feedback f ON f.id=t.order_feedback_id
  JOIN public.orders o ON o.id=f.order_id
  JOIN public.products p ON p.id=o.product_id
  UNION ALL
  SELECT t.id, t.on_home, t.on_product, t.internal_only, t.updated_at,
    f.rating, f.comment, f.allow_publication, f.allow_name_publication, f.reviewer_name,
    'analise-fiscal-individual'::text, 'Análise Fiscal Individual'::text, 'customer'::text
  FROM public.testimonial_publications t
  JOIN public.fiscal_analysis_feedback f ON f.id=t.fiscal_feedback_id
  UNION ALL
  SELECT t.id, t.on_home, t.on_product, t.internal_only, t.updated_at,
    f.rating, f.comment, f.allow_publication, f.allow_name_publication, f.reviewer_name,
    CASE WHEN f.experience_key IN (
      'analise-fiscal-individual','diagnostico-expresso-ibs-cbs','assinatura-fiscal-001',
      'ebook-ibscbs-001','ebook-ibscbs-002','enc-rt-2027-001'
    ) THEN f.experience_key ELSE NULL END,
    CASE f.experience_key
      WHEN 'analise-fiscal-individual' THEN 'Análise Fiscal Individual'
      WHEN 'diagnostico-expresso-ibs-cbs' THEN 'Diagnóstico Expresso IBS/CBS'
      WHEN 'assinatura-fiscal-001' THEN 'Fiscal na Prática'
      WHEN 'ebook-ibscbs-001' THEN 'IBS e CBS na Prática'
      WHEN 'ebook-ibscbs-002' THEN 'CBS e IBS nos serviços'
      WHEN 'enc-rt-2027-001' THEN 'Encontro Online'
      WHEN 'aula-gratuita' THEN 'Aula ou evento gratuito'
      WHEN 'material-gratuito' THEN 'Material gratuito'
      WHEN 'atendimento-anterior' THEN 'Atendimento anterior'
      ELSE 'Outra experiência'
    END, 'public'::text
  FROM public.testimonial_publications t
  JOIN public.public_testimonial_feedback f ON f.id=t.public_feedback_id
)
SELECT s.id, s.rating, s.comment,
  CASE WHEN s.allow_name_publication THEN NULLIF(btrim(s.reviewer_name),'') ELSE NULL END AS display_name,
  s.product_code, s.product_name, s.origin,
  s.on_home AND cfg.show_home AS on_home,
  s.on_product AND cfg.show_product_pages AND s.product_code IS NOT NULL AS on_product,
  s.updated_at
FROM sources s CROSS JOIN public.testimonial_settings cfg
WHERE cfg.id=1 AND s.allow_publication AND NOT s.internal_only
  AND (NOT s.allow_name_publication OR NULLIF(btrim(s.reviewer_name),'') IS NOT NULL)
  AND ((s.on_home AND cfg.show_home) OR (s.on_product AND cfg.show_product_pages AND s.product_code IS NOT NULL));

REVOKE ALL ON public.testimonial_public_feed FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.testimonial_public_feed TO service_role;
COMMENT ON VIEW public.testimonial_public_feed IS 'Projeção sanitizada dos depoimentos autorizados, selecionados e habilitados; uso exclusivo do servidor do site.';
