import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {listEncounterClasses} from "@/lib/encounters/classes";
import {getEncounterSchedule} from "@/lib/encounters/schedules";
import {encounterHours} from "@/lib/encounters/access";
import Link from "next/link";
import css from "../../commercial.module.css";
import styles from "../products.module.css";
import NewClassForm from "./NewClassForm";
import {loadClassTemplate} from "./class-template";
export default async function EncounterClasses({catalogId,salesId,opened,error}:{catalogId:string;salesId:string;opened:boolean;error:boolean}){
 const db=getSupabaseAdmin();
 const classes=await listEncounterClasses([salesId]);
 const current=classes?.find(t=>t.is_open);
 if(!current)return <section className={css.section} id="turmas"><h2>Turmas do encontro</h2><p className={css.note}>Nenhuma turma aberta. Confira a configuração do curso.</p></section>;
 const [ready,template,legacySchedule]=await Promise.all([
  db.from("encounter_class_checkout_ready").select("product_id").eq("product_id",salesId).maybeSingle(),
  loadClassTemplate(catalogId,current),
  current.class_number===1?getEncounterSchedule(salesId):Promise.resolve(undefined)
 ]);
 return <section className={`${css.section} ${styles.catalogSection}`} id="turmas"><h2>Turmas do encontro</h2>
 {opened&&<p className={css.message} role="status">Nova turma aberta. Inscrições anteriores preservadas.</p>}
 {error&&<p className={css.error} role="alert">Não foi possível abrir a turma. Confira se a data é posterior à turma atual e se o cadastro do curso está completo.</p>}
 {ready.data&&template?<NewClassForm productId={catalogId} id={current.id} nextNumber={current.class_number+1} eventDate={template.schedule.event_date} startsAt={template.schedule.starts_at} endsAt={template.schedule.ends_at}/>:<p className={css.note}>{!ready.data?"A abertura de turmas depende da confirmação do checkout no site público.":"Confira a agenda, preços, link e materiais no cadastro do curso."}</p>}
 <p className={styles.resultsCount}>{classes?.length??0} {(classes?.length??0)===1?"turma cadastrada":"turmas cadastradas"}</p>
 <div className={styles.catalogList}>
  <div className={styles.catalogColumns} aria-hidden="true"><span>Turma e data</span><span>Horário</span><span>Inscrições</span><span/></div>
  <ul className={styles.catalogRows}>{[...(classes??[])].reverse().map(t=>{
   const schedule=t.class_number===1&&t.is_open?legacySchedule??t:t;
   return <li key={t.id}><Link className={styles.catalogRow} href={"/torre/encontro-online?turma="+encodeURIComponent(t.class_number===1?salesId:t.id)} aria-label={"Abrir detalhes da turma "+t.class_number}>
    <span className={styles.catalogIdentity}><strong>Turma {String(t.class_number).padStart(2,"0")}</strong><small>{schedule.event_date.split("-").reverse().join("/")}</small></span>
    <span className={styles.catalogType}>{encounterHours(schedule)}</span>
    <span className={styles.catalogState} data-state={t.is_open?"enabled":"disabled"}>{t.is_open?"Abertas":"Encerradas"}</span>
    <span className={styles.catalogArrow} aria-hidden="true">›</span>
   </Link></li>;
  })}</ul>
 </div>
 </section>;
}
