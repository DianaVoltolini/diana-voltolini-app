import "server-only";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {requireAdmin} from "@/lib/auth/require-admin";
import {encounterReminderKey,purchasedEncounterAccess,validEncounterSchedule,type EncounterSchedule} from "./access";
import {listEncounterClasses,usesLegacyConfiguration,type EncounterClass} from "./classes";
import {parseEncounterLink} from "../commerce-v2/encounter-link";

type Result<T>={data:T[]|null;error:{message:string}|null;count:number|null};
type Read<T>=T[]|null;
const PAGE_SIZE=200;
export async function readEncounterPages<T>(fetchPage:(from:number,to:number)=>PromiseLike<Result<T>>):Promise<Read<T>>{
 const rows:T[]=[];
 let expected:number|null=null;
 try{
  for(let offset=0;;){
   const {data,error,count}=await fetchPage(offset,offset+PAGE_SIZE-1);
   if(error||!data||count===null||!Number.isSafeInteger(count)||count<0||(expected!==null&&expected!==count))return null;
   expected=count;
   if(offset+data.length>expected)return null;
   rows.push(...data);
   if(rows.length===expected)return rows;
   if(!data.length)return null;
   offset+=data.length;
  }
 }catch{return null;}
}
async function forIds<T>(ids:string[],fetchPage:(ids:string[],from:number,to:number)=>PromiseLike<Result<T>>):Promise<Read<T>>{
 const rows:T[]=[];
 for(let offset=0;offset<ids.length;offset+=100){
  const page=await readEncounterPages((from,to)=>fetchPage(ids.slice(offset,offset+100),from,to));
  if(page===null)return null;
  rows.push(...page);
 }
 return rows;
}

export type EncounterCatalog={id:string;sales_product_id:string;access_days:number|null;student_delivery_active:boolean};
export type EncounterProduct={id:string;name:string;code:string;currency:string;active:boolean;checkout_enabled:boolean};
export type TowerEvent=EncounterProduct&{catalog:EncounterCatalog;schedule:EncounterSchedule|null; saleId?:string; turma?:EncounterClass};
export type EncounterOrder={id:string;product_id:string;user_id:string|null;customer_name:string|null;customer_email:string|null;amount_cents:number;currency:string;status:string;created_at:string;paid_at:string|null;access_days:number|null};
type Confirmation={order_id:string;user_id:string;attendee_name:string;attendance_status:string;terms_acknowledged_at:string|null;reminder_opt_in:boolean};
type Dispatch={order_id:string;reminder_key:string;status:string;sent_at:string|null;updated_at:string};
type Review={order_id:string;user_id:string;rating:number;created_at:string};
type MaterialLink={material_id:string;release_mode:string;release_date:string|null};
type MaterialFile={id:string;title:string;category:string;is_archived:boolean;available_to_student:boolean;storage_path:string|null};
type LegacyMaterial={id:string;title:string;active:boolean;published_at:string;storage_path:string};
export type MaterialRow={id:string;title:string;category:string;status:"ready"|"scheduled"|"attention";release:string|null;detail:string};
export function brasiliaDateTime(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
 const values=Object.fromEntries(parts.map(p=>[p.type,p.value]));
 return {date:values.year+"-"+values.month+"-"+values.day,time:values.hour+":"+values.minute};
}
export function reminderDate(schedule:EncounterSchedule){
 const date=new Date(schedule.event_date+"T12:00:00Z");
 date.setUTCDate(date.getUTCDate()-1);
 return date.toISOString().slice(0,10);
}
export function sortEvents(events:TowerEvent[],today:string){
 return [...events].sort((a,b)=>{
  const ad=a.schedule?.event_date,bd=b.schedule?.event_date;
  const group=(d:string|undefined)=>!d?2:d>=today?0:1;
  return group(ad)-group(bd)||(ad&&bd?(ad>=today?ad.localeCompare(bd):bd.localeCompare(ad)):0)||a.name.localeCompare(b.name,"pt-BR")||a.id.localeCompare(b.id);
 });
}
export function confirmedPaid(order:EncounterOrder,now=new Date()):boolean{
 return order.status==="paid"&&Boolean(order.paid_at)&&Number.isFinite(Date.parse(order.paid_at!))&&Date.parse(order.paid_at!)<=now.getTime();
}
export function summarizeEncounterOrders(orders:EncounterOrder[],now=new Date()){
 const paid=orders.filter(o=>confirmedPaid(o,now));
 return {paid:paid.length,pending:orders.filter(o=>o.status==="pending").length,cancelled:orders.filter(o=>o.status==="cancelled").length,
  paidAmount:paid.filter(o=>o.currency==="BRL").reduce((sum,o)=>sum+o.amount_cents,0),
  otherCurrencies:paid.some(o=>o.currency!=="BRL"),
  unlinked:paid.filter(o=>!o.user_id).length,
  inconsistent:orders.filter(o=>o.status==="paid"&&!confirmedPaid(o,now)).length};
}

export function participantState(order:EncounterOrder,event:TowerEvent,confirmations:Read<Confirmation>,dispatches:Read<Dispatch>,reviews:Read<Review>,now=new Date()){
 const paid=confirmedPaid(order,now);
 const confirmation=confirmations?.find(c=>c.order_id===order.id&&c.user_id===order.user_id&&paid);
 const acknowledged=Boolean(confirmation?.attendance_status==="confirmed"&&confirmation.terms_acknowledged_at);
 const optIn=acknowledged&&Boolean(confirmation?.reminder_opt_in);
 const schedule=event.schedule;
 const key=schedule?encounterReminderKey(event.code,schedule.event_date):null;
 const dispatch=dispatches?.find(d=>d.order_id===order.id&&d.reminder_key===key);
 const clock=brasiliaDateTime(now);
 const scheduledDate=schedule?reminderDate(schedule):null;
 let reminder="Não se aplica";
 if(paid){
  if(dispatches===null||confirmations===null)reminder="Indisponível";
  else if(dispatch?.status==="sent")reminder="Enviado";
  else if(dispatch?.status==="failed")reminder="Falha no envio";
  else if(dispatch?.status==="reserved")reminder="Envio sem conclusão";
  else if(!optIn)reminder="Não solicitado";
  else if(!scheduledDate)reminder="Sem agenda";
  else if(clock.date<scheduledDate)reminder="Programado";
  else if(clock.date===scheduledDate)reminder="Previsto para hoje";
  else reminder="Sem envio registrado";
 }
 const review=paid&&order.user_id?reviews?.find(r=>r.user_id===order.user_id):undefined;
 const ended=Boolean(schedule&&(clock.date>schedule.event_date||(clock.date===schedule.event_date&&clock.time>=schedule.ends_at.slice(0,5))));
 const canInvite=paid&&Boolean(order.user_id)&&ended&&reviews!==null&&!review&&Boolean(order.customer_email&&/^[^\s@,;?&#]+@[^\s@,;?&#]+\.[^\s@,;?&#]+$/.test(order.customer_email));
 return {paid,acknowledged,optIn,attendee:confirmation?.attendee_name??null,reminder,review,canInvite,
  // Histórico de envio não comprova recebimento; ciência não comprova presença.
  sentAt:dispatch?.sent_at??null,access:paid?purchasedEncounterAccess(order,schedule??undefined,now):null};
}
export function buildMaterialRows(deliveryActive:boolean,links:MaterialLink[],files:MaterialFile[],allowed:string[],legacy:LegacyMaterial[],today:string,now=new Date()):MaterialRow[]{
 const fileMap=new Map(files.map(f=>[f.id,f]));const permitted=new Set(allowed);
 const rows:MaterialRow[]=links.map(link=>{
  const f=fileMap.get(link.material_id);const scheduled=link.release_mode==="scheduled";
  const valid=deliveryActive&&f&&!f.is_archived&&f.available_to_student&&Boolean(f.storage_path)&&permitted.has(link.material_id)&&
   (link.release_mode==="after_payment"||scheduled&&Boolean(link.release_date));
  return {id:link.material_id,title:f?.title??"Material não localizado",category:f?.category??"outro",
   status:!valid?"attention":scheduled&&link.release_date!>today?"scheduled":"ready",
   release:scheduled?link.release_date:null,
   detail:!valid?"Verificar arquivo, vínculo ou autorização":scheduled?"Liberação programada":"Após pagamento"};
 });
 for(const m of legacy){
  const valid=m.active&&Boolean(m.storage_path)&&Number.isFinite(Date.parse(m.published_at));
  rows.push({id:"legacy:"+m.id,title:m.title,category:"Material complementar",status:!valid?"attention":Date.parse(m.published_at)>now.getTime()?"scheduled":"ready",
   release:valid?brasiliaDateTime(new Date(m.published_at)).date:null,detail:valid?"Publicação no módulo anterior":"Verificar publicação"});
 }
 return rows;
}

export async function loadTowerEvents(){
 await requireAdmin();
 const db=getSupabaseAdmin();
 const catalog=await readEncounterPages<EncounterCatalog>((from,to)=>db.from("commerce_v2_products").select("id,sales_product_id,access_days,student_delivery_active",{count:"exact"})
  .eq("product_type","online_event").not("sales_product_id","is",null).order("id").range(from,to));
 if(catalog===null)return null;
 const ids=[...new Set(catalog.map(c=>c.sales_product_id))];
 const [products,schedules]=await Promise.all([
  forIds<EncounterProduct>(ids,(ids,from,to)=>db.from("products").select("id,name,code,currency,active,checkout_enabled",{count:"exact"}).in("id",ids).order("id").range(from,to)),
  forIds<EncounterSchedule&{product_id:string}>(ids,(ids,from,to)=>db.from("encounter_schedules").select("product_id,event_date,starts_at,ends_at",{count:"exact"}).in("product_id",ids).order("product_id").range(from,to))
 ]);
 if(products===null)return null;
 const scheduleMap=new Map((schedules??[]).filter(validEncounterSchedule).map(s=>[s.product_id,s]));
 const catalogMap=new Map(catalog.map(c=>[c.sales_product_id,c]));
 let classes:EncounterClass[]|null;
 try{classes=await listEncounterClasses(ids);}catch{return null;}
 const events=products.flatMap(product=>{
   const rows=classes?.filter(t=>t.product_id===product.id)??[];
   const base={...product,catalog:catalogMap.get(product.id)!,schedule:scheduleMap.get(product.id)??null};
   return rows.length?rows.map(t=>({...base,id:t.class_number===1?product.id:t.id,saleId:product.id,turma:t,
     name:product.name+" · Turma "+String(t.class_number).padStart(2,"0"),
     schedule:usesLegacyConfiguration(t)?base.schedule:t,checkout_enabled:t.is_open&&product.checkout_enabled})): [base];
 });
 return {events:sortEvents(events,brasiliaDateTime().date),
  scheduleError:schedules===null,missingProducts:catalog.length-products.length};
}

export async function loadTowerEventDetails(event:TowerEvent){
 await requireAdmin();
 const db=getSupabaseAdmin();
 const legacyConfig=usesLegacyConfiguration(event.turma);
 const saleId=event.saleId??event.id;
 const [orders,links,eligibility,legacy,meeting]=await Promise.all([
  readEncounterPages<EncounterOrder>((from,to)=>{
    let q=db.from("orders").select("id,product_id,user_id,customer_name,customer_email,amount_cents,currency,status,created_at,paid_at,access_days",{count:"exact"}).eq("product_id",saleId);
    if(event.turma)q=event.turma.class_number===1?q.is("encounter_class_id",null):q.eq("encounter_class_id",event.turma.id);
    return q.order("id").range(from,to);
  }),
  readEncounterPages<MaterialLink>((from,to)=>legacyConfig?
    db.from("commerce_v2_product_materials").select("material_id,release_mode,release_date",{count:"exact"}).eq("product_id",event.catalog.id).order("material_id").range(from,to):
    db.from("encounter_class_materials").select("material_id,release_mode,release_date",{count:"exact"}).eq("class_id",event.turma!.id).order("material_id").range(from,to)),
  legacyConfig?readEncounterPages<{material_id:string}>((from,to)=>db.from("commerce_v2_material_product_eligibility").select("material_id",{count:"exact"}).eq("product_id",event.catalog.id).order("material_id").range(from,to)):Promise.resolve([]),
  !event.turma||event.turma.class_number===1?readEncounterPages<LegacyMaterial>((from,to)=>db.from("encounter_materials").select("id,title,active,published_at,storage_path",{count:"exact"}).eq("product_id",saleId).order("id").range(from,to)):Promise.resolve([]),
  legacyConfig?db.from("encounter_access_links").select("url").eq("product_id",saleId).maybeSingle():Promise.resolve({data:{url:event.turma?.meeting_url},error:null})
 ]);
 const orderIds=(orders??[]).map(o=>o.id);
 const [confirmations,dispatches,reviews,files]=await Promise.all([
  forIds<Confirmation>(orderIds,(ids,from,to)=>db.from("encounter_attendance_confirmations").select("order_id,user_id,attendee_name,attendance_status,terms_acknowledged_at,reminder_opt_in",{count:"exact"}).in("order_id",ids).order("order_id").range(from,to)),
  forIds<Dispatch>(orderIds,(ids,from,to)=>db.from("encounter_reminder_dispatches").select("order_id,reminder_key,status,sent_at,updated_at",{count:"exact"}).in("order_id",ids).order("order_id").order("reminder_key").range(from,to)),
  forIds<Review>(orderIds,(ids,from,to)=>db.from("customer_order_feedback").select("order_id,user_id,rating,created_at",{count:"exact"}).in("order_id",ids).order("order_id").range(from,to)),
  forIds<MaterialFile>((links??[]).map(l=>l.material_id),(ids,from,to)=>db.from("commerce_v2_materials").select("id,title,category,is_archived,available_to_student,storage_path",{count:"exact"}).in("id",ids).order("id").range(from,to))
 ]);
 const now=new Date();
 const matchingOrders=new Map((orders??[]).filter(o=>confirmedPaid(o,now)).map(o=>[o.id,o]));
 const validReviews=orders===null||reviews===null?null:reviews.filter(r=>matchingOrders.get(r.order_id)?.user_id===r.user_id&&Number.isInteger(r.rating)&&r.rating>=1&&r.rating<=5);
 return {orders:orders?.sort((a,b)=>b.created_at.localeCompare(a.created_at)||a.id.localeCompare(b.id))??null,
  confirmations:orders===null?null:confirmations,dispatches:orders===null?null:dispatches,reviews:validReviews,
  materials:links===null||eligibility===null||legacy===null||files===null?null:buildMaterialRows(legacyConfig?event.catalog.student_delivery_active:event.turma!.delivery_active,links,files,(legacyConfig?eligibility:links).map(e=>e.material_id),legacy,brasiliaDateTime(now).date,now),
  meeting:meeting.error?"unknown":parseEncounterLink(meeting.data?.url??"")?"configured":"missing"};
}
