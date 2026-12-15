"use server";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {validEncounterSchedule} from "@/lib/encounters/access";
import {parseEncounterLink} from "@/lib/commerce-v2/encounter-link";
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
function money(raw:string){const s=raw.trim().replace(",",".");if(!/^\d{1,8}(?:\.\d{1,2})?$/.test(s))return null;const [a,b=""]=s.split(".");const v=Number(a)*100+Number(b.padEnd(2,"0"));return v>0&&v<=1000000000?v:null;}
export async function openNewEncounterClass(form:FormData){
 await requireAdmin();
 const id=String(form.get("product_id")??""),expected=String(form.get("previous_class")??"");
 const base="/torre/comercio-v2/produtos/novo?editar="+encodeURIComponent(id);
 const fail=()=>redirect(base+"&turmaErro=1#turmas");
 const schedule={event_date:String(form.get("event_date")??""),starts_at:String(form.get("starts_at")??""),ends_at:String(form.get("ends_at")??"")};
 const link=parseEncounterLink(String(form.get("meeting_url")??""));
 const regular=money(String(form.get("regular")??"")),promoText=String(form.get("promo")??"").trim(),promo=promoText?money(promoText):null;
 const daysText=String(form.get("access_days")??""),days=Number(daysText);
 const promoStart=String(form.get("promo_start")??"")||null,promoEnd=String(form.get("promo_end")??"")||null;
 const ids=[...new Set(form.getAll("material_id").map(String))];
 if(!uuid.test(id)||!uuid.test(expected)||!validEncounterSchedule(schedule)||!link||!regular||promoText&&!promo||!/^[0-9]{1,5}$/.test(daysText)||days>36500||ids.length>500||ids.some(x=>!uuid.test(x))||form.get("confirm")!=="yes")fail();
 const releases=ids.map(material_id=>({material_id,release_mode:String(form.get("mode_"+material_id)??""),release_date:String(form.get("date_"+material_id)??"")||null})).map(x=>({...x,release_date:x.release_mode==="after_payment"?null:x.release_date}));
 const {data,error}=await getSupabaseAdmin().rpc("open_next_encounter_class",{
  p_catalog_id:id,p_expected_class:expected,p_event_date:schedule.event_date,p_starts_at:schedule.starts_at,p_ends_at:schedule.ends_at,
  p_meeting_url:link!.href,p_regular:regular,p_promo:promo,p_promo_start:promoStart,p_promo_end:promoEnd,p_access_days:days,p_releases:releases
 });
 if(error||!data){console.error("Abrir turma",error?.code);fail();}
 revalidatePath("/torre/comercio-v2/produtos/novo");
 revalidatePath("/torre/encontro-online");
 revalidatePath("/painel","layout");
 redirect(base+"&turmaAberta=1#turmas");
}
