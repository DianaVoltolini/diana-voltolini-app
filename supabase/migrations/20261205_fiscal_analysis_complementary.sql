-- Formulário inicial privado, uma resposta por contratação.
create table if not exists public.fiscal_analysis_complementary (
 request_id uuid primary key references public.fiscal_analysis_requests(id),
 user_id uuid not null,
 city text not null check (char_length(city) between 2 and 120),
 uf text not null check (uf in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')),
 tax_regime text not null check (tax_regime in ('Nanoempreendedor','MEI','Simples Nacional','Simples Nacional Híbrido','Regime Normal','Outro / Não sei informar')),
 details text not null check (char_length(details) between 1 and 10000),
 created_at timestamptz not null default now()
);
alter table public.fiscal_analysis_complementary enable row level security;
revoke all on public.fiscal_analysis_complementary from anon, authenticated;
grant select,insert on public.fiscal_analysis_complementary to service_role;
update storage.buckets set allowed_mime_types=array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/jpeg','image/png','application/xml','text/xml','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] where id='fiscal-analysis-private';
