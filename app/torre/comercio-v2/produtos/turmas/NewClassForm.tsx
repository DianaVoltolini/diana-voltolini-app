"use client";
import {useState} from "react";
import {openNewEncounterClass} from "./actions";
import css from "../../commercial.module.css";
type Material={material_id:string;title:string;release_mode:string;release_date:string|null};
type Props={productId:string;id:string;eventDate:string;startsAt:string;endsAt:string;meetingUrl:string;regular:number;promo:number|null;days:number;materials:Material[]};
const money=(n:number|null)=>n==null?"":(n/100).toFixed(2).replace(".",",");
function shifted(material:Material,from:string,to:string){
 if(!material.release_date||!from||!to)return "";
 const shift=Date.parse(to+"T12:00:00Z")-Date.parse(from+"T12:00:00Z");
 return new Date(Date.parse(material.release_date+"T12:00:00Z")+shift).toISOString().slice(0,10);
}
export default function NewClassForm(p:Props){
 const [date,setDate]=useState("");
 const [overrides,setOverrides]=useState<Record<string,string>>({});
 const [modes,setModes]=useState<Record<string,string>>({});
 return <details>
  <summary className={css.button}>+ Abrir nova turma</summary>
  <form className={css.form} action={openNewEncounterClass}>
   <input type="hidden" name="product_id" value={p.productId}/><input type="hidden" name="previous_class" value={p.id}/>
   <p className={css.note}>O produto e os materiais são reaproveitados. Confira apenas a nova programação. A abertura encerra novas inscrições da turma anterior, sem alterar nenhum pedido já criado.</p>
   <div className={css.formRowTriple}>
   <label>Data do encontro<input name="event_date" type="date" required value={date} onChange={e=>{setDate(e.target.value);setOverrides({});}}/></label>
   <label>Início (Brasília)<input name="starts_at" type="time" required defaultValue={p.startsAt.slice(0,5)}/></label>
   <label>Término (Brasília)<input name="ends_at" type="time" required defaultValue={p.endsAt.slice(0,5)}/></label>
   </div>
   <label>Link Google Meet ou Agenda<input name="meeting_url" type="url" required defaultValue={p.meetingUrl}/></label>
   <div className={css.formRowBalanced}>
    <label>Valor normal (R$)<input name="regular" inputMode="decimal" required defaultValue={money(p.regular)}/></label>
    <label>Valor promocional (opcional)<input name="promo" inputMode="decimal" defaultValue={money(p.promo)} /></label>
    <label>Início da nova promoção<input name="promo_start" type="date"/></label>
    <label>Fim da nova promoção<input name="promo_end" type="date"/></label>
   </div>
   <label>Prazo de acesso (dias após o encontro)<input name="access_days" type="number" min="0" max="36500" required defaultValue={p.days}/></label>
   <h3>Materiais da nova turma</h3>
   <p className={css.note}>Datas sugeridas mantêm a mesma distância até o dia do encontro. Você pode ajustá-las antes de abrir.</p>
   {p.materials.map(m=>{
    const mode=modes[m.material_id]??m.release_mode;
    return <fieldset className={css.materialChoices} key={m.material_id}>
    <legend>{m.title}</legend>
    <input type="hidden" name="material_id" value={m.material_id}/>
    <label>Liberação<select name={"mode_"+m.material_id} value={mode} onChange={e=>setModes({...modes,[m.material_id]:e.target.value})}><option value="after_payment">Após pagamento</option><option value="scheduled">Data programada</option></select></label>
    {mode==="scheduled"&&<label>Data de liberação<input name={"date_"+m.material_id} type="date" required value={overrides[m.material_id]??shifted(m,p.eventDate,date)} onChange={e=>setOverrides({...overrides,[m.material_id]:e.target.value})}/></label>}
   </fieldset>})}
   <label style={{display:"flex",alignItems:"center"}}><input style={{width:18}} type="checkbox" name="confirm" value="yes" required/> Confirmo a abertura desta turma e o encerramento de novas inscrições da turma anterior.</label>
   <button type="submit">Abrir nova turma e encerrar inscrições anteriores</button>
  </form>
 </details>;
}
