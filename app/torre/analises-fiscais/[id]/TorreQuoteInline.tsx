"use client";
import {useState} from "react";
import {reviseFiscalAnalysisQuoteBeforeOrder} from "../actions";
import {fiscalProposalExpiresLabel} from "@/lib/fiscal/proposal-validity";
import {fiscalQuoteLabel} from "@/lib/fiscal/analysis-torre-labels";
import css from "../../comercio-v2/commercial.module.css";

export type TorreQuote={
 id:string;version:number;status:string;email_sent_at:string|null;amount_cents:number;
 scope:string;notes:string|null;delivery_business_days:number;valid_until:string;
 created_at:string;order_id:string|null;
};
const money=(value:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(value/100);
export default function TorreQuoteInline({quotes,requestId,requestStatus,requestPaid}:{
 quotes:TorreQuote[];requestId:string;requestStatus:string;requestPaid:boolean
}){
 const [selected,setSelected]=useState<string|null>(null);
 const [editing,setEditing]=useState(false);
 const [openedAt,setOpenedAt]=useState(0);
 const quote=quotes.find(q=>q.id===selected);
 const canRevise=Boolean(quote&&quote.status==="sent"&&!quote.order_id&&!requestPaid&&requestStatus==="quote_sent"&&new Date(quote.valid_until).getTime()>openedAt&&quotes[0]?.id===quote.id);
 const pdfHref=(id:string)=>"/torre/analises-fiscais/"+requestId+"/proposta/"+id;
 return <>
  <div className={css.tableScroll}><table className={css.table}>
   <thead><tr><th>Versão</th><th>Valor</th><th>Prazo</th><th>Validade</th><th>Situação</th><th>Documento</th></tr></thead>
   <tbody>{quotes.map(q=><tr key={q.id}>
    <td>v{q.version}</td><td>{money(q.amount_cents)}</td><td>{q.delivery_business_days} dias úteis</td>
    <td>{q.status==="draft"?"72 horas após o envio":fiscalProposalExpiresLabel(q.valid_until)}</td>
    <td>{fiscalQuoteLabel(q.status)}</td>
    <td><div className={css.actions}>
     <button type="button" className={css.secondary} aria-expanded={selected===q.id} onClick={()=>{setOpenedAt(Date.now());setSelected(selected===q.id?null:q.id);setEditing(false);}}>
      {selected===q.id?"Fechar Proposta":"Ver Proposta"}
     </button>
     <a className={css.link} href={pdfHref(q.id)} target="_blank" rel="noopener noreferrer">PDF</a>
    </div></td>
   </tr>)}</tbody>
  </table></div>
  {quote&&<div className={css.section} id="proposta-em-tela" style={{marginTop:20,background:"#fafbfd"}}>
   <div className={css.actions} style={{justifyContent:"space-between",marginBottom:16}}>
    <h3 style={{fontSize:20,fontWeight:800,margin:0}}>Proposta v{quote.version} · {fiscalQuoteLabel(quote.status)}</h3>
    {canRevise&&<button type="button" className={css.secondary} onClick={()=>setEditing(!editing)}>{editing?"Cancelar edição":"Editar Proposta"}</button>}
   </div>
   <div style={{display:"grid",gap:16}}>
    <div><strong>Escopo da análise</strong><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",lineHeight:1.7}}>{quote.scope}</p></div>
    <div><strong>Valor:</strong> {money(quote.amount_cents)} · <strong>Prazo:</strong> {quote.delivery_business_days} dias úteis</div>
    <div><strong>Validade:</strong> {quote.status==="draft"?"72 horas a partir do envio":fiscalProposalExpiresLabel(quote.valid_until)}</div>
    <div><strong>Observações</strong><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{quote.notes||"Nenhuma observação registrada."}</p></div>
   </div>
   {quote.order_id||requestPaid?<p className={css.note}>Edição bloqueada: esta Proposta já possui pedido ou cobrança vinculada. A versão contratada permanece preservada.</p>:null}
   {quote.status==="draft"&&<p className={css.note}>Para alterar o rascunho, utilize o formulário Preparar Proposta nesta página.</p>}
   {editing&&canRevise&&<form action={reviseFiscalAnalysisQuoteBeforeOrder} className={css.form} style={{marginTop:24,borderTop:"1px solid #d6e0e8",paddingTop:22}}>
    <h3 style={{margin:0}}>Revisar e preparar reenvio</h3>
    <p className={css.note}>Ao salvar, a versão enviada será substituída por uma nova versão em rascunho. O e-mail anterior deixará de permitir contratação. Revise a nova versão e clique em Enviar Proposta por e-mail.</p>
    <input type="hidden" name="request_id" value={requestId}/>
    <input type="hidden" name="quote_id" value={quote.id}/>
    <label>Escopo da análise<textarea name="scope" required minLength={10} maxLength={10000} rows={6} defaultValue={quote.scope}/></label>
    <div className={css.formRowTriple}>
     <label>Valor (R$)<input name="amount" required inputMode="decimal" defaultValue={String(quote.amount_cents/100).replace(".",",")}/></label>
     <label>Prazo (dias úteis)<input type="number" name="delivery_business_days" required min={1} max={90} defaultValue={quote.delivery_business_days}/></label>
     <p className={css.note}>Nova validade: 72 horas após o reenvio</p>
    </div>
    <label>Observações<textarea name="notes" rows={4} maxLength={3000} defaultValue={quote.notes??""}/></label>
    <div className={css.actions}><button type="submit" className={css.button}>Salvar revisão como nova versão</button></div>
   </form>}
   {!canRevise&&quote.status==="sent"&&!quote.order_id&&!requestPaid&&<p className={css.note}>A edição está indisponível para esta versão, seja por vencimento, mudança de situação ou existência de versão mais recente.</p>}
  </div>}
 </>;
}
