import type {ReactNode} from "react";
import CustomerIcon, {type CustomerIconName} from "@/app/painel/customer-icon";
import styles from "./products.module.css";
export type MaterialSummary = {id:string;title:string;category:string;original_filename:string|null;is_archived:boolean;available_to_student:boolean};
export type MaterialSchedule = {release_mode:string;release_date:string|null};
const labels:Record<string,string>={slides:"Apresentação",ebook:"E-book digital",worksheet:"Planilha",checklist:"Checklist",support:"Material complementar",exercises:"Exercícios",script:"Roteiro",image:"Imagem",other:"Material"};
const icons:Record<string,CustomerIconName>={slides:"presentation",ebook:"book",worksheet:"sheet",checklist:"checklist"};
export function Pencil(){return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m16 5 3 3M4 20l4.2-.8L20 7.4 16.6 4 4.8 15.8 4 20Z"/></svg>}
export function releaseLabel(schedule?:MaterialSchedule){
 return schedule?.release_mode==="after_payment"?"Após confirmação do pagamento":
 schedule?.release_mode==="scheduled"&&schedule.release_date? "Liberação em "+schedule.release_date.split("-").reverse().join("/"):"Sem data de liberação definida";
}
export default function MaterialCard({material,schedule,children}:{material:MaterialSummary|undefined;schedule?:MaterialSchedule;children?:ReactNode}){
 const extension=material?.original_filename?.split(".").pop()?.toUpperCase();
 const format=extension==="XLSX"||extension==="XLS"?"Excel":extension;
 const invalid=!material||material.is_archived||!material.available_to_student||!material.original_filename;
 return <article className={styles.materialCard}>
   <span className={styles.materialIcon}><CustomerIcon name={icons[material?.category??""]??"document"}/></span>
   <div className={styles.materialBody}>
     <span className={styles.materialType}>{labels[material?.category??""]??material?.category??"Material"}{format?" · "+format:""}</span>
     <strong>{material?.title??"Material indisponível"}</strong>
     <small><CustomerIcon name={schedule?.release_mode==="after_payment"?"calendar":"lock"}/>{releaseLabel(schedule)}</small>
     {invalid&&<small className={styles.warning}>{!material?"Cadastro indisponível":material.is_archived?"Arquivado":!material.available_to_student?"Não disponível ao aluno":"Arquivo pendente"}</small>}
   </div>
   {children&&<div className={styles.materialAction}>{children}</div>}
 </article>;
}
