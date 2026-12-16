import "server-only";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {type EncounterClass,usesLegacyConfiguration} from "@/lib/encounters/classes";
import {validEncounterSchedule,type EncounterSchedule} from "@/lib/encounters/access";
import {parseEncounterLink} from "@/lib/commerce-v2/encounter-link";

type Release={material_id:string;release_mode:string;release_date:string|null};
type Price=Pick<EncounterClass,"regular_price_cents"|"promotional_price_cents"|"promo_starts_on"|"promo_ends_on">;
export type ClassTemplate={schedule:EncounterSchedule;meetingUrl:string;price:Price;days:number;releases:Release[]};

function validDate(value:string|null):value is string {
 if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const d=new Date(value+"T12:00:00Z");
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
function shiftedDate(value:string,delta:number){
 const d=new Date(Date.parse(value+"T12:00:00Z")+delta);
 if(!Number.isFinite(d.getTime()))throw new Error("Data de liberação inválida");
 const result=d.toISOString().slice(0,10);
 if(!validDate(result))throw new Error("Data de liberação inválida");
 return result;
}
export function classOpeningParameters(catalogId:string,currentId:string,template:ClassTemplate,schedule:EncounterSchedule){
 if(!validEncounterSchedule(schedule)||schedule.event_date<=template.schedule.event_date)throw new Error("Informe uma data posterior à turma atual");
 const delta=Date.parse(schedule.event_date+"T12:00:00Z")-Date.parse(template.schedule.event_date+"T12:00:00Z");
 return {
  p_catalog_id:catalogId,p_expected_class:currentId,p_event_date:schedule.event_date,p_starts_at:schedule.starts_at,p_ends_at:schedule.ends_at,
  p_meeting_url:template.meetingUrl,p_regular:template.price.regular_price_cents,p_promo:template.price.promotional_price_cents,
  p_promo_start:template.price.promo_starts_on,p_promo_end:template.price.promo_ends_on,p_access_days:template.days,
  p_releases:template.releases.map(m=>({...m,release_date:m.release_mode==="scheduled"&&m.release_date?shiftedDate(m.release_date,delta):null}))
 };
}

// A abertura recebe somente a nova programação; as condições comerciais e os
// materiais nunca são recebidos do navegador. A primeira turma lê o cadastro
// original; as seguintes reaproveitam a configuração efetivamente publicada.
export async function loadClassTemplate(catalogId:string,current:EncounterClass):Promise<ClassTemplate|null>{
 const db=getSupabaseAdmin();
 const legacy=usesLegacyConfiguration(current);
 const catalog=await db.from("commerce_v2_products").select("access_days,student_delivery_active")
  .eq("id",catalogId).eq("sales_product_id",current.product_id).eq("product_type","online_event").maybeSingle();
 if(catalog.error||!catalog.data)return null;
 const [schedule,meeting,price,links,allowed]=await Promise.all([
  legacy?db.from("encounter_schedules").select("event_date,starts_at,ends_at").eq("product_id",current.product_id).maybeSingle():Promise.resolve({data:current,error:null}),
  legacy?db.from("encounter_access_links").select("url").eq("product_id",current.product_id).maybeSingle():Promise.resolve({data:{url:current.meeting_url},error:null}),
  legacy?db.from("commerce_v2_offers").select("regular_price_cents,promotional_price_cents,promo_starts_on,promo_ends_on").eq("product_id",catalogId).maybeSingle():Promise.resolve({data:current,error:null}),
  legacy?db.from("commerce_v2_product_materials").select("material_id,release_mode,release_date").eq("product_id",catalogId).limit(501):db.from("encounter_class_materials").select("material_id,release_mode,release_date").eq("class_id",current.id).limit(501),
  legacy?db.from("commerce_v2_material_product_eligibility").select("material_id").eq("product_id",catalogId).limit(1001):Promise.resolve({data:[],error:null})
 ]);
 if(schedule.error||meeting.error||price.error||links.error||allowed.error||!schedule.data||!validEncounterSchedule(schedule.data)||!price.data||!links.data||!allowed.data||links.data.length>500||allowed.data.length>1000)return null;
 const link=parseEncounterLink(meeting.data?.url??"");
 // O RPC publicado exige URL Meet ou Google Calendar; não aceitar outro host.
 if(!link||new URL(link.href).hostname!=="meet.google.com")return null;
 const days=legacy?catalog.data.access_days??90:current.access_days;
 const p=price.data;
 if(!Number.isInteger(days)||days<0||days>36500||!Number.isInteger(p.regular_price_cents)||p.regular_price_cents<=0)return null;
 if(p.promotional_price_cents===null?(p.promo_starts_on!==null||p.promo_ends_on!==null):(!Number.isInteger(p.promotional_price_cents)||p.promotional_price_cents<=0||p.promotional_price_cents>=p.regular_price_cents||!validDate(p.promo_starts_on)||!validDate(p.promo_ends_on)||p.promo_starts_on>p.promo_ends_on))return null;
 const releases=links.data.filter(m=>!legacy||allowed.data.some(a=>a.material_id===m.material_id));
 if(!releases.length||releases.some(m=>m.release_mode==="scheduled"?!validDate(m.release_date):m.release_mode!=="after_payment"||m.release_date!==null))return null;
 for(let start=0;start<releases.length;start+=100){
  const ids=releases.slice(start,start+100).map(m=>m.material_id);
  const files=await db.from("commerce_v2_materials").select("id,is_archived,available_to_student,storage_path").in("id",ids);
  if(files.error||!files.data||!ids.every(id=>files.data.some(f=>f.id===id&&!f.is_archived&&f.available_to_student&&f.storage_path)))return null;
 }
 return {schedule:schedule.data,meetingUrl:link.href,price:p,days,releases};
}
