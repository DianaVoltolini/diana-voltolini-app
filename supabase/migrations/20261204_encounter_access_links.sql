CREATE TABLE IF NOT EXISTS public.encounter_access_links (
  product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  url text NOT NULL CHECK (char_length(url) BETWEEN 1 AND 500)
);

ALTER TABLE public.encounter_access_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.encounter_access_links FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.encounter_access_links TO service_role;
