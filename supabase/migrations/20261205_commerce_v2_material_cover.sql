ALTER TABLE public.commerce_v2_materials
  ADD COLUMN IF NOT EXISTS cover_path text;

CREATE INDEX IF NOT EXISTS commerce_v2_materials_cover_path_idx
  ON public.commerce_v2_materials(id) WHERE cover_path IS NOT NULL;
