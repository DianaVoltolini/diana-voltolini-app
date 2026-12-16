"use client";
import {useFormStatus} from "react-dom";
import {openNewEncounterClass} from "./actions";
import css from "../../commercial.module.css";
import styles from "../products.module.css";

type Props={productId:string;id:string;nextNumber:number;eventDate:string;startsAt:string;endsAt:string};
function OpenButton({label}:{label:string}){
 const {pending}=useFormStatus();
 return <button type="submit" name="confirm" value="yes" disabled={pending}>{pending?"Abrindo turma…":label}</button>;
}
export default function NewClassForm(p:Props){
 const nextDay=new Date(p.eventDate+"T12:00:00Z");
 nextDay.setUTCDate(nextDay.getUTCDate()+1);
 const label="Abrir turma "+String(p.nextNumber).padStart(2,"0");
 return <details className={styles.deliveryEditor}>
  <summary>+ Abrir nova turma</summary>
  <form className={css.form} action={openNewEncounterClass}>
   <input type="hidden" name="product_id" value={p.productId}/><input type="hidden" name="previous_class" value={p.id}/>
   <div className={css.formRowBalanced}>
    <label>Data do encontro<input name="event_date" type="date" min={nextDay.toISOString().slice(0,10)} required/></label>
    <div className={css.formRowBalanced}>
     <label>Início<input name="starts_at" type="time" required defaultValue={p.startsAt.slice(0,5)}/></label>
     <label>Término<input name="ends_at" type="time" required defaultValue={p.endsAt.slice(0,5)}/></label>
    </div>
   </div>
   <p className={css.note}>Horário de Brasília. A nova turma mantém a configuração do curso. Ao abrir, somente as novas inscrições passam para ela.</p>
   <div><OpenButton label={label}/></div>
  </form>
 </details>;
}
