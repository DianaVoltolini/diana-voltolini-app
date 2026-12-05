create table if not exists public.fiscal_analysis_reports (
 request_id uuid primary key references public.fiscal_analysis_requests(id),
 title text not null check (char_length(title) between 1 and 200),
 body text not null check (char_length(body) between 10 and 100000),
 updated_at timestamptz not null default now(),
 published_at timestamptz
);
alter table public.fiscal_analysis_reports enable row level security;
revoke all on public.fiscal_analysis_reports from public, anon, authenticated;
grant select,insert,update on public.fiscal_analysis_reports to service_role;

create or replace function public.save_fiscal_analysis_report(p_request_id uuid,p_title text,p_body text,p_publish boolean,p_expected_updated_at timestamptz default null)
returns boolean language plpgsql security invoker set search_path = public as $$
declare r public.fiscal_analysis_requests%rowtype; report public.fiscal_analysis_reports%rowtype;
begin
 select * into r from public.fiscal_analysis_requests where id=p_request_id for update;
 if not found or r.paid_at is null or r.status not in ('paid','in_progress','awaiting_client') then return false; end if;
 if not exists(select 1 from public.fiscal_analysis_complementary where request_id=p_request_id) then return false; end if;
 select * into report from public.fiscal_analysis_reports where request_id=p_request_id for update;
 if p_publish then
  if not found or report.published_at is not null or report.updated_at is distinct from p_expected_updated_at then return false; end if;
  update public.fiscal_analysis_reports set published_at=now() where request_id=p_request_id;
  update public.fiscal_analysis_requests set status='completed',completed_at=now(),updated_at=now() where id=p_request_id;
 else
  if found and (report.published_at is not null or report.updated_at is distinct from p_expected_updated_at) then return false; end if;
  if not found and p_expected_updated_at is not null then return false; end if;
  insert into public.fiscal_analysis_reports(request_id,title,body) values(p_request_id,p_title,p_body)
  on conflict(request_id) do update set title=excluded.title,body=excluded.body,updated_at=clock_timestamp();
 end if;
 return true;
end $$;
revoke all on function public.save_fiscal_analysis_report(uuid,text,text,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.save_fiscal_analysis_report(uuid,text,text,boolean,timestamptz) to service_role;
