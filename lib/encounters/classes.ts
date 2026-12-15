import "server-only";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {getEncounterSchedules} from "./schedules";
import {validEncounterSchedule,type EncounterSchedule} from "./access";
export type EncounterClass=EncounterSchedule & {id:string;product_id:string;class_number:number;is_open:boolean;meeting_url:string|null;access_days:number;delivery_active:boolean;regular_price_cents:number;promotional_price_cents:number|null;promo_starts_on:string|null;promo_ends_on:string|null};
export const classFields="id,product_id,class_number,is_open,event_date,starts_at,ends_at,meeting_url,access_days,delivery_active,regular_price_cents,promotional_price_cents,promo_starts_on,promo_ends_on";
type OrderRef={id:string;product_id:string};
const missing=(error:{code:string}|null)=>error?.code==="42P01"||error?.code==="PGRST205"||error?.code==="42703"||error?.code==="PGRST204";
export async function listEncounterClasses(ids:string[]):Promise<EncounterClass[]|null>{
 if(!ids.length)return [];
 const db=getSupabaseAdmin();
 const rows:EncounterClass[]=[];
 for(let start=0;start<ids.length;start+=100){
  for(let page=0;;page+=200){
   const {data,error}=await db.from("encounter_classes").select(classFields).in("product_id",ids.slice(start,start+100)).order("product_id").order("class_number").range(page,page+199);
   if(error){if(missing(error)&&!rows.length)return null;throw error;}
   rows.push(...(data??[]) as EncounterClass[]);
   if((data??[]).length<200)break;
  }
 }
 return rows;
}
export function usesLegacyConfiguration(t:EncounterClass|undefined){return !t||t.class_number===1&&t.is_open;}
export async function getOrderClasses(orders:OrderRef[]):Promise<Map<string,EncounterClass>>{
 const mapped=new Map<string,EncounterClass>();
 if(!orders.length)return mapped;
 const classes=await listEncounterClasses([...new Set(orders.map(o=>o.product_id))]);
 if(classes===null)return mapped; // rollout anterior à migração
 const db=getSupabaseAdmin();
 const ids=orders.map(o=>o.id);
 const actual=new Map<string,{id:string;product_id:string;encounter_class_id:string|null}>();
 for(let start=0;start<ids.length;start+=100){
  const {data,error}=await db.from("orders").select("id,product_id,encounter_class_id").in("id",ids.slice(start,start+100));
  if(error)throw error;
  for(const o of data??[])actual.set(o.id,o);
 }
 for(const order of orders){
  const row=actual.get(order.id);
  if(!row||row.product_id!==order.product_id)throw new Error("Inscrição não localizada.");
  const t=row.encounter_class_id?classes.find(x=>x.id===row.encounter_class_id&&x.product_id===row.product_id):
   classes.find(x=>x.product_id===row.product_id&&x.class_number===1);
  if(row.encounter_class_id&&!t)throw new Error("Turma da inscrição indisponível.");
  if(t)mapped.set(order.id,t);
 }
 return mapped;
}
export async function getOrderEncounterSchedules(orders:OrderRef[],products:{id:string;code:string}[]){
 const classes=await getOrderClasses(orders);
 const legacy=await getEncounterSchedules(products);
 const schedules=new Map<string,EncounterSchedule>();
 for(const o of orders){
  const t=classes.get(o.id);
  const schedule=usesLegacyConfiguration(t)?legacy.get(o.product_id):t;
  if(schedule&&validEncounterSchedule(schedule))schedules.set(o.id,schedule);
 }
 return {schedules,classes};
}
export async function getOrderEncounterSchedule(order:OrderRef):Promise<EncounterSchedule|undefined>{
 const db=getSupabaseAdmin();
 const {data,error}=await db.from("products").select("id,code").eq("id",order.product_id).maybeSingle();
 if(error)throw error;
 if(!data)return undefined;
 return (await getOrderEncounterSchedules([order],[data])).schedules.get(order.id);
}
