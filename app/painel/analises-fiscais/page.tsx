import type {Metadata} from "next";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import Link from "next/link";
import {claimPaidFiscalAnalyses} from "./claim-action";
import css from "../../torre/comercio-v2/commercial.module.css";

export const metadata:Metadata={title:"Minhas Análises Fiscais | Diana Voltolini",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";

type RequestRow={id:string;protocol:string|null;status:string;created_at:string;question:string};
type PendingRow={id:string;amount_cents:number;provider_order_id:string|null;payment_provider:string|null;customer_email:string;user_id:string|null;metadata:unknown;created_at:string};
type QuoteRow={id:string;request_id:string;order_id:string|null;status:string;version:number;amount_cents:number};
type RequestMeta={id:string;protocol:string|null;customer_email:string};
type PaymentRow={order_id:string;provider:string;payment_url:string|null;status:string;payment_method:string|null;amount_cents:number};

const statusText:Record<string,string>={paid:"Pagamento confirmado",in_progress:"Em análise",awaiting_client:"Informações necessárias",completed:"Concluída",cancelled:"Cancelada"};
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
const date=(value:string)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short"}).format(new Date(value));
const mail=(value:string)=>value.trim().toLowerCase();
const checkoutProductCode="ANALISE-FISCAL-INDIVIDUAL";
const uuid=/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i;
function jsonMeta(data:unknown):Record<string,unknown>{
 return data&&typeof data==="object"&&!Array.isArray(data)?data as Record<string,unknown>:{};
}
function securePaymentUrl(raw:string|null):string|null{
 if(!raw)return null;
 try{const url=new URL(raw);return url.protocol==="https:"?url.href:null;}catch{return null;}
}

/**
 * Mostrar pagamentos pendentes somente ao titular autenticado cujo endereço
 * de email tenha sido confirmado. O pedido ainda não ativa atendimento.
 * Valida pedido -> Proposta -> solicitação -> cobrança antes de mostrar link.
 */
async function loadPendingAnalyses(uid:string,email:string){
 const db=getSupabaseAdmin();
 const {data:all,error:ordersError}=await db.from("orders")
  .select("id,amount_cents,provider_order_id,payment_provider,customer_email,user_id,metadata,created_at")
  .eq("customer_email",email).eq("status","pending").eq("payment_provider","bling")
  .order("created_at",{ascending:false}).limit(100);
 if(ordersError)return {items:[],error:true};
 const candidates=(all??[] as PendingRow[]).filter(row=>{
  const meta=jsonMeta(row.metadata);
  return row.user_id===null||row.user_id===uid;
 }).filter(row=>{
  const meta=jsonMeta(row.metadata);
  return typeof meta.fiscal_analysis_quote_id==="string"&&
   typeof meta.fiscal_analysis_quote_version==="number"&&
   meta.product_code===checkoutProductCode;
 });
 if(!candidates.length)return {items:[],error:false};
 const quoteIds=[...new Set(candidates.map(row=>jsonMeta(row.metadata).fiscal_analysis_quote_id as string))];
 const {data:quotes,error:quoteError}=await db.from("fiscal_analysis_quotes")
  .select("id,request_id,order_id,status,version,amount_cents").in("id",quoteIds);
 if(quoteError)return {items:[],error:true};
 const matched=(quotes??[] as QuoteRow[]).filter(q=>["accepted","sent"].includes(q.status));
 if(!matched.length)return {items:[],error:false};
 const {data:requests,error:requestError}=await db.from("fiscal_analysis_requests")
  .select("id,protocol,customer_email").in("id",matched.map(q=>q.request_id));
 if(requestError)return {items:[],error:true};
 const {data:payments,error:paymentError}=await db.from("payments")
  .select("order_id,provider,payment_url,status,payment_method,amount_cents")
  .in("order_id",candidates.map(x=>x.id)).eq("provider","bling")
  .in("status",["pending","processing"]);
 if(paymentError)return {items:[],error:true};
 const requestById=new Map((requests??[] as RequestMeta[]).map(r=>[r.id,r]));
 const quoteByOrder=new Map(matched.filter(q=>q.order_id).map(q=>[q.order_id!,q]));
 const paymentsByOrder=new Map<string,PaymentRow>();
 for(const p of (payments??[] as PaymentRow[])){
  if(!paymentsByOrder.has(p.order_id))paymentsByOrder.set(p.order_id,p);
 }
 const items=candidates.flatMap(order=>{
  const quote=quoteByOrder.get(order.id);
  if(!quote)return [];
  const request=requestById.get(quote.request_id);
  const payment=paymentsByOrder.get(order.id);
  const meta=jsonMeta(order.metadata);
  if(!request||mail(request.customer_email)!==email||
   mail(order.customer_email)!==email||
   meta.fiscal_analysis_quote_id!==quote.id||
   meta.fiscal_analysis_quote_version!==quote.version||
   quote.amount_cents!==order.amount_cents)return [];
  if(payment&&payment.amount_cents!==order.amount_cents)return [];
  return [{
   id:order.id,protocol:request.protocol,amount_cents:order.amount_cents,
   provider_order_id:order.provider_order_id,paymentMethod:payment?.payment_method??null,
   paymentUrl:securePaymentUrl(payment?.payment_url??null),
   hasPayment:Boolean(payment),created_at:order.created_at
  }];
 });
 return {items,error:false};
}

export default async function FiscalAnalysisCustomerPage({searchParams}:{searchParams:Promise<{acesso?:string}>}){
 const {acesso}=await searchParams;
 const auth=await createClient();
 const {data:{user},error}=await auth.auth.getUser();
 if(error||!user)redirect("/login");
 const db=getSupabaseAdmin();
 const email=user.email_confirmed_at&&user.email?mail(user.email):null;
 const [{data:rows,error:queryError},pending]=await Promise.all([
  db.from("fiscal_analysis_requests")
   .select("id,protocol,status,created_at,question").eq("user_id",user.id)
   .not("paid_at","is",null).order("created_at",{ascending:false}).limit(100),
  email?loadPendingAnalyses(user.id,email):Promise.resolve({items:[],error:false})
 ]);
 return <main className={css.page}>
  <header className={css.header}><div><p className={css.eyebrow}>ÁREA DO CLIENTE · SERVIÇOS</p>
  <h1 className={css.title}>Minhas Análises Fiscais</h1>
  <p className={css.subtitle}>Consulte suas contratações, acompanhe o pagamento e, após a confirmação, acesse mensagens e entregas.</p>
  </div></header>
  {acesso==="vinculado"&&<p className={css.message} role="status">Pagamento confirmado e atendimento vinculado à sua conta.</p>}
  {acesso==="confirmacao"&&<p className={css.error} role="alert">Confirme seu e-mail de acesso antes de vincular um pagamento.</p>}
  {acesso==="consulta"&&<p className={css.error} role="alert">Não foi possível conferir os pagamentos. Tente novamente.</p>}
  {acesso==="nenhum"&&<p className={css.note} role="status">Nenhum pagamento novo foi encontrado para o e-mail confirmado desta conta. Se acabou de pagar, aguarde a confirmação financeira.</p>}
  <section className={css.section}><h2>Minhas contratações aguardando pagamento</h2>
   {!email?<p className={css.note}>Confirme o e-mail desta conta para consultar os pedidos realizados com o mesmo endereço.</p>:
   pending.error?<p className={css.error}>Não foi possível consultar suas cobranças no momento.</p>:
   !pending.items.length?<p className={css.note}>Nenhuma contratação com pagamento pendente foi localizada para o e-mail desta conta.</p>:
   <div className={css.grid}>{pending.items.map(item=><article className={css.card} key={item.id}>
    <p className={css.status}>Aguardando pagamento</p>
    <h3>{item.protocol??"Análise Fiscal Individual"}</h3>
    <p><strong>Valor:</strong> {money(item.amount_cents)}</p>
    {item.provider_order_id&&<p><strong>Pedido Bling:</strong> {item.provider_order_id}</p>}
    <p><strong>Forma:</strong> {item.paymentMethod==="pix"?"PIX":item.paymentMethod==="boleto"?"Boleto":"Aguardando emissão"}</p>
    <small className={css.note}>Contratação em {date(item.created_at)}</small>
    {item.paymentUrl?
     <p><a className={css.button} href={item.paymentUrl} target="_blank" rel="noopener noreferrer">Abrir {item.paymentMethod==="boleto"?"boleto":"cobrança PIX"} existente</a></p>:
     <p className={css.note}>A cobrança está em processamento. Consulte o e-mail de confirmação do pedido ou entre em contato. Não gere outra cobrança.</p>}
    <p className={css.note}>Este link consulta a cobrança já gerada. Não cria outro pedido ou pagamento.</p>
   </article>)}</div>}
  </section>
  <section className={css.section}><h2>Vincular uma contratação paga</h2>
   <p className={css.note}>Após a confirmação do pagamento no Bling, use o mesmo e-mail da contratação e clique para liberar o atendimento nesta conta. Nenhuma cobrança é gerada aqui.</p>
   <form action={claimPaidFiscalAnalyses}>
    <button className={css.button} type="submit">Verificar pagamento confirmado</button>
   </form>
  </section>
  <section className={css.section}><h2>Meus atendimentos</h2>
  {queryError?<p className={css.error}>Não foi possível carregar seus atendimentos.</p>:
  !rows?.length?<p className={css.note}>Você ainda não possui análises fiscais individuais com pagamento confirmado.</p>:
  <div className={css.grid}>{(rows as RequestRow[]).map(r=><article className={css.card} key={r.id}>
   <p className={css.status}>{statusText[r.status]??r.status}</p>
   <h3><Link href={"/painel/analises-fiscais/"+r.id} className={css.link}>{r.protocol??"Análise fiscal"}</Link></h3>
   <p>{r.question.slice(0,200)}{r.question.length>200?"…":""}</p>
   <small className={css.note}>Solicitada em {date(r.created_at)}</small><p><Link className={css.link} href={"/painel/analises-fiscais/"+r.id}>Abrir atendimento</Link></p>
  </article>)}</div>}
  </section><Link className={css.secondary} href="/painel">Voltar à visão geral</Link>
 </main>;
}
