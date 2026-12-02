import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {fiscalProposalExpiresLabel} from "@/lib/fiscal/proposal-validity";
import {quoteToken,quoteTokenHash} from "@/lib/fiscal/analysis-quote-links";
import css from "../../../../../comercio-v2/commercial.module.css";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Visualizar Proposta | Torre",robots:{index:false,follow:false}};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const money=(n:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n/100);
type Props={params:Promise<{id:string;quoteId:string}>};
export default async function AdminFiscalProposalPreview({params}:Props){
 await requireAdmin();
 const {id,quoteId}=await params;
 if(!uuid.test(id)||!uuid.test(quoteId))notFound();
 const db=getSupabaseAdmin();
 const [{data:q,error:qe},{data:r,error:re}]=await Promise.all([
  db.from("fiscal_analysis_quotes").select("id,request_id,version,status,scope,notes,amount_cents,delivery_business_days,valid_until,access_token_hash").eq("id",quoteId).eq("request_id",id).maybeSingle(),
  db.from("fiscal_analysis_requests").select("id,protocol,customer_name,customer_email").eq("id",id).maybeSingle()
 ]);
 if(qe||re||!q||!r)notFound();
 // Prevent a stale/rotated signing secret from producing a broken public link.
 let publicUrl:string|null=null;
 if(["sent","accepted"].includes(q.status)&&q.access_token_hash){
  try{
   const token=quoteToken(q.id,q.version);
   if(quoteTokenHash(token)===q.access_token_hash)publicUrl="https://dianavoltolini.com.br/proposta/analise-fiscal/"+token;
  }catch{}
 }
 return <main className={css.page} style={{maxWidth:1080}}>
  <header className={css.header}><div>
   <p className={css.eyebrow}>TORRE DE CONTROLE · ANÁLISES FISCAIS</p>
   <h1 className={css.title}>Proposta — versão {q.version}</h1>
   <p className={css.subtitle}>Visualização fiel dos campos salvos. Documento somente para consulta.</p>
  </div><Link className={css.secondary} href={"/torre/analises-fiscais/"+id}>Voltar à solicitação</Link></header>
  <section className={css.section} style={{display:"grid",gap:19}}>
   <div><strong>Protocolo:</strong> {r.protocol||r.id}</div>
   <div><strong>Cliente:</strong> {r.customer_name}</div>
   <div><strong>E-mail:</strong> {r.customer_email}</div>
   <div><strong>Situação:</strong> {q.status==="draft"?"Rascunho":q.status==="sent"?"Enviada":q.status==="accepted"?"Aceita":q.status}</div>
   <div><h2>Escopo da análise</h2><div style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",lineHeight:1.7}}>{q.scope}</div></div>
   <div className={css.grid}>
    <div><strong>Valor:</strong><p style={{fontSize:25,fontWeight:700}}>{money(q.amount_cents)}</p></div>
    <div><strong>Prazo de entrega:</strong><p>{q.delivery_business_days} dias úteis</p></div>
   </div>
   <div><strong>Validade:</strong> {q.status==="draft"?"72 horas a partir do envio":fiscalProposalExpiresLabel(q.valid_until)+" (Brasília)"}</div>
   <div><h2>Observações</h2><div style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",lineHeight:1.7}}>{q.notes||"Nenhuma observação registrada."}</div></div>
   <div className={css.actions}>
    <a className={css.secondary} href={"/torre/analises-fiscais/"+id+"/proposta/"+q.id} target="_blank" rel="noopener noreferrer">Abrir PDF</a>
    {publicUrl&&<a className={css.button} href={publicUrl} target="_blank" rel="noopener noreferrer">Abrir link enviado ao cliente</a>}
   </div>
   {!publicUrl&&q.status!=="draft"&&<p className={css.note}>O link público não pôde ser reconstruído com a configuração de assinatura atual. Consulte o link do e-mail original.</p>}
  </section>
 </main>;
}
