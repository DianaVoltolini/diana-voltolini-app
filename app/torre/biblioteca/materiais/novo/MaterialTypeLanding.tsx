"use client";
import {useState} from "react";
import styles from "../materials.module.css";
type TypeOption={code:string;name:string;is_active:boolean};
export type LandingOption={id:string;title:string;slug:string;status:string;material_id:string|null;file_path:string|null};
export default function MaterialTypeLanding({types,initialCategory,landings,materialId,unavailable}:{types:TypeOption[];initialCategory:string;landings:LandingOption[];materialId:string;unavailable:boolean}){
 const [category,setCategory]=useState(initialCategory);
 return <>
  <label>Tipo do material
   <select name="category" value={category} onChange={e=>setCategory(e.target.value)} required>
    {types.map(t=><option key={t.code} value={t.code}>{t.name}{t.is_active?"":" (inativo)"}</option>)}
   </select>
  </label>
  {category==="material_gratuito"&&<fieldset className={styles.choiceList} style={{gridColumn:"1 / -1",order:1}}>
   <legend style={{fontWeight:750}}>Em quais Landing Pages este material será entregue?</legend>
   <p className={styles.note}>Opcional. Escolha as páginas que entregarão este PDF. O vínculo também aparecerá em Minhas Landpages. Não altera a publicação nem o e-mail.</p>
   {unavailable?<p role="alert" className={styles.note}>Não foi possível consultar as landing pages. Os vínculos existentes serão preservados.</p>:<>
    <input type="hidden" name="manage_landings" value="yes"/>
    {landings.filter(l=>materialId&&l.material_id===materialId).map(l=><input key={l.id} type="hidden" name="original_landing_ids" value={l.id}/>)}
    {landings.map(l=>{
      const linked=Boolean(materialId&&l.material_id===materialId);
      const locked=linked&&l.status==="published";
      const occupied=Boolean(l.material_id&&!linked);
      return <label key={l.id} className={styles.choiceRow}>
       {locked&&<input type="hidden" name="landing_ids" value={l.id}/>}
       <input type="checkbox" name="landing_ids" value={l.id} defaultChecked={linked} disabled={locked||occupied}/>
       <span>{l.title} — /l/{l.slug}{locked?" (publicada; para desvincular, edite a landing)":occupied?" (outro material vinculado)":l.file_path&&!linked?" (substitui PDF atual)":""}</span>
      </label>;
    })}
    {!landings.length&&<p className={styles.note}>Nenhuma landing cadastrada.</p>}
   </>}
  </fieldset>}
 </>;
}
