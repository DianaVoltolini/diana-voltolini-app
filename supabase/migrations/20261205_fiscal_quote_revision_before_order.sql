-- Revisão atômica da Proposta, somente se NÃO houve pedido/cobrança.
-- Chamada exclusivamente pelo servidor da Torre após requireAdmin().
create or replace function public.revise_fiscal_analysis_quote_before_order(
 p_request_id uuid,p_quote_id uuid,p_scope text,p_notes text,p_amount_cents integer,
 p_delivery_business_days integer,p_actor_user_id uuid
) returns uuid
language plpgsql security definer set search_path=public,pg_temp
as $$
declare
 r public.fiscal_analysis_requests%rowtype;
 q public.fiscal_analysis_quotes%rowtype;
 next_id uuid;
 now_ts timestamptz:=clock_timestamp();
begin
 if p_scope is null or char_length(btrim(p_scope)) not between 10 and 10000
 or p_notes is not null and char_length(p_notes)>3000
 or p_amount_cents is null or p_amount_cents<1 or p_amount_cents>100000000
 or p_delivery_business_days is null or p_delivery_business_days not between 1 and 90
 then raise exception 'Dados inválidos para revisar Proposta';end if;
 -- Mesma ordem de bloqueio usada na reserva financeira: Proposta -> solicitação.
 -- Evita deadlocks quando cliente confirma checkout enquanto a Torre revisa.
 select * into q from public.fiscal_analysis_quotes
 where id=p_quote_id and request_id=p_request_id for update;
 if not found or q.status<>'sent' or q.order_id is not null
 or q.email_delivery_state<>'accepted'
 then raise exception 'Proposta já contratada ou indisponível para revisão';end if;
 select * into r from public.fiscal_analysis_requests where id=p_request_id for update;
 if not found or r.paid_at is not null or r.status not in ('quote_sent','quoting')
 then raise exception 'Solicitação não permite revisão';end if;
 if exists(select 1 from public.orders o
   where o.metadata->>'fiscal_analysis_quote_id'=q.id::text
      or o.checkout_key='fiscal-analysis-quote:'||q.id::text)
 then raise exception 'Pedido já registrado para esta Proposta';end if;
 if exists(select 1 from public.fiscal_analysis_quotes x
   where x.request_id=p_request_id and x.version>q.version)
 then raise exception 'Uma versão mais recente já existe';end if;
 update public.fiscal_analysis_quotes
 set status='revoked',updated_at=now_ts where id=q.id and status='sent' and order_id is null;
 if not found then raise exception 'Conflito ao revogar Proposta anterior';end if;
 insert into public.fiscal_analysis_quotes(
  request_id,version,status,scope,notes,amount_cents,currency,
  delivery_business_days,valid_until,created_at,updated_at)
 values(
  p_request_id,q.version+1,'draft',btrim(p_scope),nullif(btrim(coalesce(p_notes,'')),''),
  p_amount_cents,'BRL',p_delivery_business_days,now_ts+interval '72 hours',now_ts,now_ts)
 returning id into next_id;
 update public.fiscal_analysis_requests
 set status='quoting',updated_at=now_ts where id=p_request_id;
 insert into public.fiscal_analysis_events(request_id,actor_user_id,event_type,detail)
 values(p_request_id,p_actor_user_id,'quote_revision_created',
  jsonb_build_object('previous_quote_id',q.id,'new_quote_id',next_id,
   'previous_version',q.version,'new_version',q.version+1));
 return next_id;
end;$$;
revoke all on function public.revise_fiscal_analysis_quote_before_order(uuid,uuid,text,text,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.revise_fiscal_analysis_quote_before_order(uuid,uuid,text,text,integer,integer,uuid) to service_role;
