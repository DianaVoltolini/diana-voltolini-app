import "server-only";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {FIRST_ENCOUNTER_CODE,FIRST_ENCOUNTER_SCHEDULE,validEncounterSchedule,type EncounterSchedule} from "./access";

// Uma agenda por produto de venda. Enquanto a migração não estiver disponível,
// somente a turma histórica tem uma data conhecida — nunca usar a data do pagamento.
export async function getEncounterSchedules(products:{id:string;code:string}[]):Promise<Map<string,EncounterSchedule>>{
 const schedules=new Map<string,EncounterSchedule>();
 if(!products.length)return schedules;
 const db=getSupabaseAdmin();
 const {data,error}=await db.from("encounter_schedules")
  .select("product_id,event_date,starts_at,ends_at").in("product_id",products.map(p=>p.id));
 if(error&&error.code!=="42P01"&&error.code!=="PGRST205")throw error;
 for(const row of data??[]){
  if(validEncounterSchedule(row))schedules.set(row.product_id,row);
 }
 for(const product of products){
  if(product.code===FIRST_ENCOUNTER_CODE&&!schedules.has(product.id))schedules.set(product.id,FIRST_ENCOUNTER_SCHEDULE);
 }
 return schedules;
}
export async function getEncounterSchedule(productId:string):Promise<EncounterSchedule|undefined>{
 const db=getSupabaseAdmin();
 const {data,error}=await db.from("products").select("id,code").eq("id",productId).maybeSingle();
 if(error)throw error;
 return data?(await getEncounterSchedules([data])).get(productId):undefined;
}
