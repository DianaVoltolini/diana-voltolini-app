-- Agenda independente da inscrição, URL e datas de publicação dos materiais.
CREATE TABLE IF NOT EXISTS public.encounter_schedules (
  product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  event_date date NOT NULL,
  starts_at time(0) NOT NULL,
  ends_at time(0) NOT NULL,
  CHECK (ends_at > starts_at),
  CHECK (extract(second from starts_at) = 0 AND extract(second from ends_at) = 0)
);
ALTER TABLE public.encounter_schedules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.encounter_schedules FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.encounter_schedules TO service_role;

INSERT INTO public.encounter_schedules(product_id,event_date,starts_at,ends_at)
SELECT id, DATE '2027-01-21', TIME '19:30', TIME '21:00' FROM public.products
WHERE code = 'ENC-RT-2027-001'
ON CONFLICT (product_id) DO NOTHING;
