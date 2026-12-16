import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {listEncounterClasses} from "@/lib/encounters/classes";
import {getEncounterSchedule} from "@/lib/encounters/schedules";
import {saveEncounterSchedule,saveEncounterAccessLink} from "./actions";
import Link from "next/link";
import css from "../commercial.module.css";

export default async function EncounterConfiguration({salesId,agendaSaved,linkSaved}:{salesId:string;agendaSaved:boolean;linkSaved:boolean}){
 let classes;
 try{classes=await listEncounterClasses([salesId]);}
 catch{return <section className={css.section} id="links-encontros"><h2>Agenda e link</h2><p role="alert" className={css.error}>Não foi possível consultar a configuração do encontro.</p></section>}
 if(classes?.some(t=>t.class_number>1)){
  return <section className={css.section} id="links-encontros"><h2>Agenda e link</h2><p className={css.note}>A programação das novas turmas é definida no cadastro de turmas. A programação das inscrições anteriores é preservada.</p><Link className={css.secondary} href="#turmas">Ver turmas do encontro</Link></section>;
 }
 const db=getSupabaseAdmin();
 const [scheduleResult,linkResult]=await Promise.allSettled([
  getEncounterSchedule(salesId),
  db.from("encounter_access_links").select("url").eq("product_id",salesId).maybeSingle()
 ]);
 const schedule=scheduleResult.status==="fulfilled"?scheduleResult.value:undefined;
 const link=linkResult.status==="fulfilled"?linkResult.value:null;
 return <section className={css.section} id="links-encontros">
  <h2>Agenda e link do encontro</h2>
  {agendaSaved&&<p role="status" className={css.message}>Agenda atualizada.</p>}
  {linkSaved&&<p role="status" className={css.message}>Link do encontro atualizado.</p>}
  {scheduleResult.status==="rejected"?<p role="alert" className={css.error}>Não foi possível consultar a agenda.</p>:
  <form action={saveEncounterSchedule} className={css.form}>
   <input type="hidden" name="product_id" value={salesId}/>
   <div className={css.formRowTriple}>
    <label>Data do encontro<input name="event_date" type="date" required defaultValue={schedule?.event_date??""}/></label>
    <label>Início (Brasília)<input name="starts_at" type="time" required defaultValue={schedule?.starts_at.slice(0,5)??""}/></label>
    <label>Término (Brasília)<input name="ends_at" type="time" required defaultValue={schedule?.ends_at.slice(0,5)??""}/></label>
   </div>
   <div className={css.actions}><button type="submit" className={css.button}>Salvar agenda</button></div>
  </form>}
  {(!link||link.error)?<p role="alert" className={css.error}>Não foi possível consultar o link do encontro.</p>:
  <form action={saveEncounterAccessLink} className={css.form} style={{marginTop:20}}>
    <input type="hidden" name="product_id" value={salesId}/>
    <label>Link de participação (Google Meet ou Google Agenda)<input name="encounter_url" type="url" maxLength={500} defaultValue={link.data?.url??""}/></label>
    <p className={css.note}>Para remover o link de participação, deixe o campo vazio e salve.</p>
    <div className={css.actions}><button type="submit" className={css.button}>Salvar link da aula</button></div>
  </form>}
 </section>;
}
