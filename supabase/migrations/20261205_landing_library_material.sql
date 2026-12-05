ALTER TABLE public.marketing_landings
  ADD COLUMN IF NOT EXISTS material_id uuid
  REFERENCES public.commerce_v2_materials(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS marketing_landings_material_id_idx
  ON public.marketing_landings(material_id) WHERE material_id IS NOT NULL;
