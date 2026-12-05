-- Avaliação voluntária após conclusão da Análise Fiscal Individual.
-- O consentimento para divulgação é específico e nunca autoriza publicação automática.
create table if not exists public.fiscal_analysis_feedback (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique references public.fiscal_analysis_requests(id) on delete cascade,
 user_id uuid not null references auth.users(id),
 rating integer not null check (rating between 1 and 5),
 comment text not null check (char_length(btrim(comment)) between 10 and 2000),
 allow_publication boolean not null default false,
 allow_name_publication boolean not null default false,
 created_at timestamptz not null default now(),
 constraint fiscal_analysis_feedback_name_requires_consent check (not allow_name_publication or allow_publication)
);
create index if not exists fiscal_analysis_feedback_created_at_idx on public.fiscal_analysis_feedback(created_at desc);
alter table public.fiscal_analysis_feedback enable row level security;
-- Acesso exclusivamente por actions autenticadas e servidor, usando a chave privada.
revoke all on public.fiscal_analysis_feedback from public, anon, authenticated;
grant select,insert on public.fiscal_analysis_feedback to service_role;
comment on table public.fiscal_analysis_feedback is 'Avaliações privadas; publicação exige aprovação editorial e consentimento específico.';

-- Defesa extra: proíbe registrar avaliação antes da conclusão ou por outra conta.
create or replace function public.fiscal_analysis_feedback_validate() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if not exists(select 1 from public.fiscal_analysis_requests r where r.id=new.request_id
   and r.user_id=new.user_id and r.status='completed' and r.paid_at is not null)
 then raise exception 'Atendimento não concluído ou não pertence ao usuário';end if;
 return new;
end;$$;
drop trigger if exists trg_fiscal_analysis_feedback_validate on public.fiscal_analysis_feedback;
create trigger trg_fiscal_analysis_feedback_validate before insert or update on public.fiscal_analysis_feedback
for each row execute function public.fiscal_analysis_feedback_validate();
