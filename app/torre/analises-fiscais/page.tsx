import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import css from "../comercio-v2/commercial.module.css";
import {fiscalAnalysisStage} from "@/lib/fiscal/analysis-operational-stage";
import styles from "./fiscal-operational.module.css";

export const metadata: Metadata = { title: "Análise Fiscal Individual | Torre" };
export const dynamic = "force-dynamic";

type RequestRow = {
 id: string; protocol: string | null; customer_name: string;
 customer_email: string; preferred_contact: string; status: string; created_at: string;paid_at:string|null;
};
const dateBR = (v:string) => new Intl.DateTimeFormat("pt-BR", {timeZone:"America/Sao_Paulo",dateStyle:"short"}).format(new Date(v));
export default async function AnalisesFiscaisTorre(){
 await requireAdmin();
 const db=getSupabaseAdmin();
 const [{data,error},{data:quotes,error:quotesError},{data:responses,error:responseError}]=await Promise.all([
  db.from("fiscal_analysis_requests")
    .select("id,protocol,customer_name,customer_email,preferred_contact,status,created_at,paid_at")
    .order("created_at",{ascending:false}).limit(200),
  db.from("fiscal_analysis_quotes").select("request_id,status,amount_cents,valid_until,version,order_id")
    .order("version",{ascending:false}).limit(500),
  db.from("fiscal_analysis_complementary").select("request_id")
 ]);
 const rows=(data??[]) as RequestRow[];
 const newestByRequest=new Map<string,{status:string;amount_cents:number;valid_until:string;order_id:string|null}>();
 for(const quote of quotes??[]){if(!newestByRequest.has(quote.request_id))newestByRequest.set(quote.request_id,quote);}
 const stageFor=(row:RequestRow)=>fiscalAnalysisStage({requestStatus:row.status,paidAt:row.paid_at,latestQuote:newestByRequest.get(row.id)??null,orderStatus:null,deliveryReady:false});
 const answered=new Set((responses??[]).map(r=>r.request_id));
 const pending=(r:RequestRow)=>Boolean(r.paid_at&&["paid","in_progress","awaiting_client"].includes(r.status)&&!answered.has(r.id));
 const count=(...stages:string[])=>rows.filter(row=>stages.includes(stageFor(row).key)).length;
 const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
 return <main className={css.page}>
  <header className={css.header}><div><p className={css.eyebrow}>TORRE DE CONTROLE · SERVIÇOS</p>
   <h1 className={css.title}>Análise Fiscal Individual</h1>
   <p className={css.subtitle}>Solicitações, propostas individuais, pagamentos e acompanhamento de atendimentos.</p></div>
   <div className={css.actions}><a href="https://dianavoltolini.com.br/solicitar-analise-fiscal" className={css.button} target="_blank" rel="noopener noreferrer">Formulário para o cliente</a><Link href="/torre/analises-fiscais/nova" className={css.secondary}>Cadastro interno</Link></div>
  </header>
  <section className={styles.summary} aria-label="Resumo das Análises Fiscais">
   <article><span>Solicitações</span><strong>{error?"—":rows.length}</strong></article>
   <article><span>Preparar Proposta</span><strong>{error?"—":count("received","draft")}</strong></article>
   <article><span>Propostas enviadas</span><strong>{error?"—":count("sent")}</strong></article>
   <article><span>Vencidas</span><strong>{error?"—":count("expired")}</strong></article>
   <article><span>Aguardando pagamento</span><strong>{error?"—":count("approved")}</strong></article>
   <article><span>Entrega / execução</span><strong>{error?"—":count("paid","delivery")}</strong></article>
  </section>
  <section className={css.section}><h2>Solicitações e propostas</h2>
   {quotesError&&<p className={css.error}>Não foi possível consultar os dados das propostas. Os valores podem estar incompletos.</p>}
   {error?<p className={css.error}>Não foi possível consultar solicitações. Verifique a migração do banco antes de ativar o módulo.</p>:
   rows.length===0?<p className={css.note}>Nenhuma solicitação registrada até o momento.</p>:
   <div className={css.tableScroll}><table className={css.table}>
     <thead><tr><th>Protocolo</th><th>Cliente</th><th>Status</th><th>Valor da proposta</th><th>Validade</th><th>Retorno preferido</th><th>Recebida em</th><th>Ações</th></tr></thead>
     <tbody>{rows.map(r=><tr key={r.id}>
       <td><strong>{r.protocol??r.id.slice(0,8)}</strong></td>
       <td><strong>{r.customer_name}</strong><small>{r.customer_email}</small></td>
       <td>{responseError&&r.paid_at?"Consultar atendimento":pending(r)?"Aguardando informações":stageFor(r).title}</td>
       <td>{newestByRequest.has(r.id)?money(newestByRequest.get(r.id)!.amount_cents):"—"}</td>
       <td>{newestByRequest.has(r.id)?(newestByRequest.get(r.id)!.status==="draft"?"3 dias após envio":dateBR(newestByRequest.get(r.id)!.valid_until)):"—"}</td>
       <td>{r.preferred_contact==="whatsapp"?"WhatsApp + e-mail":"E-mail"}</td>
       <td>{dateBR(r.created_at)}</td><td><Link href={`/torre/analises-fiscais/${r.id}`} className={css.link}>Abrir solicitação</Link></td>
      </tr>)}</tbody></table></div>}
  </section>
 </main>;
}
