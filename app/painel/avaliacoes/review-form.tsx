"use client";
import {useState,useId} from "react";
import {useFormStatus} from "react-dom";
import {ratingLabels,type ReviewTarget} from "@/lib/customer/review-form";
import styles from "./reviews.module.css";

function SendButton(){
 const {pending}=useFormStatus();
 return <button className={styles.primary} type="submit" disabled={pending}>{pending?"Enviando…":"Enviar avaliação"}</button>;
}

export function ReviewStars({rating}:{rating:number}){
 return <span className={styles.readOnlyStars} aria-label={rating+" de 5 estrelas"}>{Array.from({length:5},(_,index)=><span key={index} aria-hidden="true" className={index<rating?styles.filled:styles.unfilled}>{index<rating?"★":"☆"}</span>)}</span>;
}

export default function CustomerReviewForm({targets,action,requestId,selectedKey}:{targets?:ReviewTarget[];action:(form:FormData)=>void|Promise<void>;requestId?:string;selectedKey?:string}){
 const [rating,setRating]=useState(0);
 const [hover,setHover]=useState(0);
 const group=useId();
 const initialTarget=targets?.find(t=>t.key===selectedKey)?.key??(targets?.length===1?targets[0].key:"");
 return <form className={styles.form} action={action}>
  {requestId?<input type="hidden" name="request_id" value={requestId}/>:<label className={styles.field}>O que você deseja avaliar?
   <select name="target" required defaultValue={initialTarget}>
    <option value="" disabled>Selecione o produto ou serviço</option>
    {targets?.map(t=><option key={t.key} value={t.key}>{t.label}</option>)}
   </select>
  </label>}
  <fieldset className={styles.ratingField}>
   <legend>Como foi sua experiência?</legend>
   <div className={styles.ratingRow}>
    <div className={styles.stars} onMouseLeave={()=>setHover(0)}>
     {[1,2,3,4,5].map(value=><label key={value} className={styles.starLabel} onMouseEnter={()=>setHover(value)}>
      <input className={styles.srOnly} id={group+value} type="radio" name="rating" value={value} checked={rating===value} onChange={()=>setRating(value)} required aria-label={value+" de 5 — "+ratingLabels[value]}/>
      <span aria-hidden="true" className={(hover||rating)>=value?styles.filled:styles.unfilled}>{(hover||rating)>=value?"★":"☆"}</span>
     </label>)}
    </div>
    <span className={styles.ratingText} aria-live="polite">{rating?ratingLabels[rating]:"Selecione de 1 a 5 estrelas"}</span>
   </div>
  </fieldset>
  <label className={styles.field}>Seu nome
   <input name="reviewer_name" autoComplete="name" placeholder="Digite seu nome" required minLength={2} maxLength={120}/>
  </label>
  <label className={styles.field}>Conte como foi sua experiência
   <textarea name="comment" rows={3} required minLength={10} maxLength={2000} placeholder="O que foi útil e o que podemos melhorar?"/>
  </label>
  <fieldset className={styles.consent}>
   <legend>Autorização para divulgação</legend>
   <label><input type="radio" name="consent" value="private" defaultChecked/> Não autorizo divulgação.</label>
   <label><input type="radio" name="consent" value="anonymous"/> Autorizo divulgar meu comentário sem meu nome.</label>
   <label><input type="radio" name="consent" value="named"/> Autorizo divulgar meu comentário com o nome informado.</label>
   <p>A publicação como depoimento depende de revisão.</p>
  </fieldset>
  <div><SendButton/></div>
 </form>;
}
