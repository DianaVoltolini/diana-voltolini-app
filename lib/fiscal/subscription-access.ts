import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

type Access = {allowed:boolean; grace:boolean; paidUntil:string|null; cancellationRequested:boolean; subscriptionId:string|null};
export const fiscalDate=(d:Date)=>{const p=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);
 const m=Object.fromEntries(p.map(x=>[x.type,x.value]));return `${m.year}-${m.month}-${m.day}`;};
export const shiftFiscalDate=(iso:string,n:number)=>{const d=new Date(iso+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export async function getFiscalAccess(userId:string):Promise<Access>{
 const db=getSupabaseAdmin();
 const {data:subscriptions,error}=await db.from("fiscal_subscriptions")
  .select("id,status,paid_until,renewal_enabled,cancellation_requested_at")
  .eq("user_id",userId).not("paid_until","is",null).in("status",["active","canceled","past_due"])
  .order("created_at",{ascending:false}).limit(20);
 if(error)throw new Error("Falha ao verificar assinatura");
 const today=fiscalDate(new Date());
 let expired:Access|null=null;
 for(const sub of subscriptions??[]){
  if(!sub.paid_until)continue;
  const paidThrough=fiscalDate(new Date(sub.paid_until));
  const cancellationRequested=Boolean(sub.cancellation_requested_at)||sub.renewal_enabled===false||sub.status==="canceled";
  const grace=!cancellationRequested&&today>paidThrough&&today<=shiftFiscalDate(paidThrough,3);
  const allowed=today<=paidThrough||grace;
  const access={allowed,grace,paidUntil:sub.paid_until,cancellationRequested,subscriptionId:sub.id};
  if(allowed)return access;
  expired??=access;
 }
 return expired??{allowed:false,grace:false,paidUntil:null,cancellationRequested:false,subscriptionId:null};
}
