import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {listEncounterClasses,usesLegacyConfiguration} from "@/lib/encounters/classes";
import {getEncounterSchedule} from "@/lib/encounters/schedules";
import {encounterHours} from "@/lib/encounters/access";
import Link from "next/link";
import css from "../../commercial.module.css";
import NewClassForm from "./NewClassForm";
export default async function EncounterClasses({catalogId,salesId,opened,error}:{catalogId:string;salesId:string;opened:boolean;error:boolean}){
 const db=getSupabaseAdmin();
 const classes=await listEncounterClasses([salesId]);
 const current=classes?.find(t=>t.is_open);
 if(!current)return <section className={css.section} id="turmas"><h2>Turmas do encontro</h2><p className={css.note}>A gestão de turmas ficará disponível após a migração do cadastro atual.</p></section>;
 const legacy=usesLegacyConfiguration(current);
 const [ready,schedule,meeting,price,links,allowed]=await Promise.all([
  db.from("encounter_class_checkout_ready").select("product_id").eq("product_id",salesId).maybeSingle(),
  legacy?getEncounterSchedule(salesId):Promise.resolve(current),
  legacy?db.from("encounter_access_links").select("url").eq("product_id",salesId).maybeSingle():Promise.resolve({data:{url:current.meeting_url},error:null}),
  legacy?db.from("commerce_v2_offers").select("regular_price_cents,promotional_price_cents").eq("product_id",catalogId).maybeSingle():Promise.resolve({data:current,error:null}),
  legacy?db.from("commerce_v2_product_materials").select("material_id,release_mode,release_date").eq("product_id",catalogId):db.from("encounter_class_materials").select("material_id,release_mode,release_date").eq("class_id",current.id),
  legacy?db.from("commerce_v2_material_product_eligibility").select("material_id").eq("product_id",catalogId):Promise.resolve({data:[],error:null})
 ]);
 const ids=(links.data??[]).filter(m=>!legacy||allowed.data?.some(a=>a.material_id===m.material_id));
 const files=ids.length?await db.from("commerce_v2_materials").select("id,title,is_archived,available_to_student,storage_path").in("id",ids.map(m=>m.material_id)):{data:[],error:null};
 const materials=ids.map(m=>({...m,title:files.data?.find(f=>f.id===m.material_id)?.title??"Material indisponível"}));
 const complete=Boolean(schedule&&price.data&&ids.length&&ids.every(m=>files.data?.some(f=>f.id===m.material_id&&f.available_to_student&&!f.is_archived&&f.storage_path)))&&!links.error&&!files.error&&!allowed.error&&!meeting.error&&!price.error;
 return <section className={css.section} id="turmas"><h2>Turmas do encontro</h2>
 {opened&&<p className={css.message} role="status">Nova turma aberta. Inscrições anteriores preservadas.</p>}
 {error&&<p className={css.error} role="alert">A nova turma não foi aberta. Confira a programação, os materiais e o status do checkout.</p>}
 {(classes??[]).map(t=><p key={t.id}><strong>Turma {String(t.class_number).padStart(2,"0")}</strong> · {(t.class_number===1&&t.is_open?schedule?.event_date:t.event_date)?.split("-").reverse().join("/")} · {encounterHours(t.class_number===1&&t.is_open&&schedule?schedule:t)} · {t.is_open?"Inscrições abertas":"Inscrições encerradas"} · <Link className={css.link} href={"/torre/encontro-online?turma="+(t.class_number===1?salesId:t.id)}>Ver inscrições</Link></p>)}
 {ready.data&&complete&&schedule&&price.data?<NewClassForm productId={catalogId} id={current.id} eventDate={schedule.event_date} startsAt={schedule.starts_at} endsAt={schedule.ends_at} meetingUrl={meeting.data?.url??""} regular={price.data.regular_price_cents} promo={price.data.promotional_price_cents} days={current.access_days} materials={materials}/>:<p className={css.note}>{!ready.data?"A abertura de turmas será liberada após a atualização e consulta da página pública de encontros.":"Confira o preço, a agenda e os arquivos da turma atual."}</p>}
 <p className={css.note}>Código e ID Bling permanecem os mesmos para todas as turmas.</p></section>;
}
