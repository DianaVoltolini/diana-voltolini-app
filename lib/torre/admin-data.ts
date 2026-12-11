// lib/torre/admin-data.ts
import "server-only";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export type AdminOrder = { id:string; product_id:string; user_id:string|null; company_id:string|null; status:string; amount_cents:number; currency:string; created_at:string; paid_at:string|null; cancelled_at:string|null };
export type AdminProduct = { id:string; code:string; name:string; product_type:string; active:boolean; checkout_enabled:boolean };
type Page<T> = { data:T[]|null; error:{message:string}|null };
const PAGE_SIZE=200;
async function allPages<T>(fetchPage:(from:number,to:number)=>PromiseLike<Page<T>>):Promise<T[]> {
  const rows:T[]=[];
  for(let from=0;;from+=PAGE_SIZE){
    const {data,error}=await fetchPage(from,from+PAGE_SIZE-1);
    if(error) throw new Error(error.message);
    const page=data??[];
    rows.push(...page);
    if(page.length<PAGE_SIZE) return rows;
  }
}
export async function loadAdminProducts():Promise<AdminProduct[]> {
  await requireAdmin();
  const db=getSupabaseAdmin();
  return allPages<AdminProduct>((from,to)=>db.from("products").select("id,code,name,product_type,active,checkout_enabled").order("id").range(from,to));
}
export async function loadAdminOrders():Promise<AdminOrder[]> {
  await requireAdmin();
  const db=getSupabaseAdmin();
  return allPages<AdminOrder>((from,to)=>db.from("orders").select("id,product_id,user_id,company_id,status,amount_cents,currency,created_at,paid_at,cancelled_at").order("id").range(from,to));
}
export function summarizeOrders(orders:readonly AdminOrder[],currency="BRL"){
  const selected=orders.filter(o=>o.currency===currency);
  const paid=selected.filter(o=>o.status==="paid");
  const pending=selected.filter(o=>o.status==="pending");
  return {orders:selected.length,paid:paid.length,pending:pending.length,paidCents:paid.reduce((sum,o)=>sum+o.amount_cents,0),pendingCents:pending.reduce((sum,o)=>sum+o.amount_cents,0),other:selected.length-paid.length-pending.length};
}

export async function loadAdminCatalog(){
  await requireAdmin();
  const db=getSupabaseAdmin();
  return allPages((from,to)=>db.from("commerce_v2_products").select("id,code,name,product_type,status,sales_product_id,access_days").order("id").range(from,to));
}

export async function loadAdminPayments(){
  await requireAdmin();
  const db=getSupabaseAdmin();
  return allPages((from,to)=>db.from("payments").select("id,order_id,provider,provider_payment_id,payment_method,status,amount_cents,due_date,paid_at,created_at").order("id").range(from,to));
}

export async function loadAdminProfiles(){
  await requireAdmin();
  const db=getSupabaseAdmin();
  return allPages((from,to)=>db.from("profiles").select("id,full_name,email,phone,role,status,created_at").order("id").range(from,to));
}

export async function loadAdminCompanies(){
  await requireAdmin();
  const db=getSupabaseAdmin();
  return allPages((from,to)=>db.from("companies").select("id,owner_user_id,legal_name,trade_name,cnpj,city,state,phone,email").order("id").range(from,to));
}

export async function loadAdminSubscriptions(){
  await requireAdmin();
  const db=getSupabaseAdmin();
  return allPages((from,to)=>db.from("fiscal_subscriptions").select("id,user_id,status,paid_until,renewal_enabled,created_at").order("id").range(from,to));
}

export async function loadAdminSubscriptionInvoices(){
  await requireAdmin();
  const db=getSupabaseAdmin();
  return allPages((from,to)=>db.from("fiscal_subscription_invoices").select("id,subscription_id,order_id,status,amount_cents,due_date,paid_at,created_at").order("id").range(from,to));
}

export async function loadAdminDiagnostics(){
  await requireAdmin();
  const db=getSupabaseAdmin();
  return allPages((from,to)=>db.from("diagnostics").select("id,order_id,user_id,company_id,status,client_deadline_at,created_at,updated_at").order("id").range(from,to));
}

export async function loadAdminAnalysisRequests(){
  await requireAdmin();
  const db=getSupabaseAdmin();
  return allPages((from,to)=>db.from("fiscal_analysis_requests").select("id,protocol,user_id,customer_name,customer_email,status,paid_at,completed_at,created_at,updated_at").order("id").range(from,to));
}

export async function loadAdminDeliveryVersions(){
  await requireAdmin();
  const db=getSupabaseAdmin();
  return allPages((from,to)=>db.from("product_delivery_versions").select("id,product_id,version,material_name,published_at").order("id").range(from,to));
}
