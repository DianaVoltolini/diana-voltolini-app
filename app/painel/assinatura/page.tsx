import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getFiscalAccess } from "@/lib/fiscal/subscription-access";
import CancelSubscriptionConfirm from "./cancel-confirmation";
import RenewalRequest from "./renewal-request";
import ProductPage from "../product-page";
import ProductOffer from "../product-offer";
import FiscalLibrary from "./fiscal-library";
import styles from "./subscription-layout.module.css";
import libraryStyles from "./library.module.css";
export const metadata:Metadata={title:"Fiscal na Prática | Minha assinatura",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
async function verifyFiscalPayment(formData: FormData) {
 "use server";
 const orderId=String(formData.get("orderId")??"");
 const destination="/painel/assinatura";
 const client=await createClient();
 const {data:identity,error}=await client.auth.getUser();
 const userId=identity.user?.id;
 if(error||!userId)redirect("/login?retorno=%2Fpainel%2Fassinatura");
 if(!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(orderId))
  redirect(destination+"?consulta=erro#cobrancas");
 const access=await getFiscalAccess(userId);
 if(!access.subscriptionId)redirect(destination+"?consulta=erro#cobrancas");
 const db=getSupabaseAdmin();
 const [{data:invoice},{data:order},{data:session}]=await Promise.all([
  db.from("fiscal_subscription_invoices").select("id").eq("order_id",orderId).eq("subscription_id",access.subscriptionId).maybeSingle(),
  db.from("orders").select("id").eq("id",orderId).eq("user_id",userId).maybeSingle(),
  client.auth.getSession(),
 ]);
 const jwt=session.session?.access_token;
 if(!invoice||!order||!jwt)redirect(destination+"?consulta=erro#cobrancas");

 let result="erro";
 try {
  const response=await fetch("https://dianavoltolini.com.br/api/cron/payments/sync",{
   method:"PUT", cache:"no-store", signal:AbortSignal.timeout(25_000),
   headers:{Authorization:"Bearer "+jwt,"Content-Type":"application/json"},
   body:JSON.stringify({orderId}),
  });
  const payload=await response.json() as {status?:string};
  if(response.ok&&payload.status==="paid"){
   const [updated,{data:confirmedInvoice}]=await Promise.all([
    getFiscalAccess(userId),
    db.from("fiscal_subscription_invoices").select("status").eq("id",invoice.id).maybeSingle(),
   ]);
   result=confirmedInvoice?.status==="paid"&&updated.allowed&&!updated.grace?"ativo":"conferencia";
  }else if(response.ok&&payload.status==="pending"){
   result="pendente";
  }else if(response.status===429){
   result="aguarde";
  }
 }catch{
  // A consulta pode ser retomada sem criar outra cobrança.
 }
 redirect(destination+"?consulta="+result+"#cobrancas");
}

export default async function SubscriptionPage({searchParams}:{searchParams:Promise<{entrega?:string;consulta?:string}>}){
 const client=await createClient();
 const {data,error}=await client.auth.getClaims();
 const uid=typeof data?.claims?.sub==="string"?data.claims.sub:null;
 if(error||!uid)redirect("/login?retorno=%2Fpainel%2Fassinatura");
 const db=getSupabaseAdmin();
 const [access,{data:articles,error:articlesError}]=await Promise.all([
 getFiscalAccess(uid),
 db.from("fiscal_articles").select("id,slug,title,summary,category,published_at,visibility,delivery_type").eq("status","published").order("published_at",{ascending:false}).limit(100)
 ]);
 const {data:planProduct,error:planError}=await db.from("products")
  .select("price_cents,currency,active").eq("code","ASSINATURA-FISCAL-001").maybeSingle();
 const priceLabel=!planError&&planProduct?.active===true&&planProduct.currency==="BRL"&&
  Number.isSafeInteger(planProduct.price_cents)&&planProduct.price_cents>0
  ? new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})
    .format(planProduct.price_cents/100)+"/mês"
  : "Consulte o valor no checkout";
 const active=access.allowed;
 const {entrega,consulta}=await searchParams;
 const selected=entrega??"todos";
 const feedback=consulta==="ativo"&&active&&!access.grace?"Ativo. Pagamento confirmado.":consulta==="pendente"?"Pagamento ainda não confirmado pela instituição bancária. Aguarde até o próximo dia útil.":consulta==="conferencia"?"Pagamento confirmado. O acesso ainda está em conferência.":consulta==="aguarde"?"Aguarde um instante antes de consultar novamente.":consulta?"Não foi possível verificar o pagamento agora.":null;
 const {data:nextInvoices}=access.subscriptionId?await db.from("fiscal_subscription_invoices")
  .select("id,due_date,status,amount_cents,order_id")
  .eq("subscription_id",access.subscriptionId).eq("status","pending")
  .order("due_date",{ascending:true}).limit(1):{data:null};
 const nextInvoice=nextInvoices?.[0]??null;
 const {data:pendingOrder}=nextInvoice?.order_id?await db.from("orders").select("metadata,provider_order_id").eq("id",nextInvoice.order_id).eq("user_id",uid).maybeSingle():{data:null};
 const {data:pendingPayment}=pendingOrder&&nextInvoice?.order_id
  ?await db.from("payments").select("payment_url,status").eq("order_id",nextInvoice.order_id).eq("provider","bling").in("status",["pending","processing"]).order("created_at",{ascending:false}).limit(1).maybeSingle()
  :{data:null};
 // A janela de renovação usa datas civis de São Paulo, nunca horas.
 const dateInSaoPaulo=(value:Date)=>{const p=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(value);const m=Object.fromEntries(p.map(x=>[x.type,x.value]));return `${m.year}-${m.month}-${m.day}`;};
 const dateMinusDays=(iso:string,days:number)=>{const d=new Date(iso+"T12:00:00Z");d.setUTCDate(d.getUTCDate()-days);return d.toISOString().slice(0,10);};
 const displayCivilDate=(iso:string)=>iso.split("-").reverse().join("/");
 const todaySaoPaulo=dateInSaoPaulo(new Date());
 const renewalStartIso=access.paidUntil?dateMinusDays(dateInSaoPaulo(new Date(access.paidUntil)),10):null;
 const reminderDate=renewalStartIso?dateMinusDays(renewalStartIso,-7):null;
 const renewalStartDate=renewalStartIso?displayCivilDate(renewalStartIso):null;
 const renewalEndIso=access.paidUntil
  ?dateMinusDays(dateInSaoPaulo(new Date(access.paidUntil)),-3):null;
 const isRenewalPeriod=renewalStartIso!==null&&renewalEndIso!==null&&
  todaySaoPaulo>=renewalStartIso&&todaySaoPaulo<=renewalEndIso;
 // Não exibir a solicitação enquanto a emissão e conciliação não estiverem homologadas.
 const renewalRequestEnabled=process.env.FISCAL_RENEWAL_PANEL_ENABLED==="1";
 const formatDate=(value:string)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo"}).format(new Date(value.length===10?value+"T12:00:00Z":value));
 const nextDate=nextInvoice?.due_date?formatDate(nextInvoice.due_date):access.paidUntil?formatDate(access.paidUntil):null;
 const reactivation=Boolean(access.subscriptionId)&&!active;
 const managementDate=reactivation&&access.paidUntil?formatDate(access.paidUntil):nextDate;
 const showRenewalNotice=!access.cancellationRequested&&!!access.paidUntil&&isRenewalPeriod;
 const renewalActionReady=renewalRequestEnabled&&process.env.FISCAL_RENEWAL_RESERVATION_ENABLED==="1"&&
  process.env.FISCAL_RENEWAL_PANEL_ISSUANCE_ENABLED==="1"&&
  process.env.FISCAL_RENEWAL_PANEL_FINANCIAL_ENABLED==="1";
 const expiredInvoice=reactivation&&!!nextInvoice?.due_date&&nextInvoice.due_date<todaySaoPaulo;
 const paymentUrl=!expiredInvoice&&pendingPayment?.payment_url?.startsWith("https://")
  ?pendingPayment.payment_url:null;
 // O histórico consulta apenas mensalidades da assinatura e pedidos desta conta.
 const {data:historyInvoices,error:historyError}=access.subscriptionId
  ?await db.from("fiscal_subscription_invoices").select("id,order_id,due_date,amount_cents")
    .eq("subscription_id",access.subscriptionId).not("order_id","is",null)
    .order("due_date",{ascending:false}).limit(30)
  :{data:null,error:null};
 const historyOrderIds=(historyInvoices??[]).map(invoice=>invoice.order_id);
 const {data:ownedOrders,error:ownedOrdersError}=historyOrderIds.length
  ?await db.from("orders").select("id").eq("user_id",uid).in("id",historyOrderIds)
  :{data:null,error:null};
 const ownedOrderIds=(ownedOrders??[]).map(order=>order.id);
 const {data:historyPayments,error:historyPaymentsError}=ownedOrderIds.length
  ?await db.from("payments").select("order_id,status,payment_method,payment_url,due_date,amount_cents")
    .in("order_id",ownedOrderIds).eq("provider","bling").not("provider_payment_id","is",null)
    .order("created_at",{ascending:true})
  :{data:null,error:null};
 const paymentsByOrder=new Map((historyPayments??[]).map(payment=>[payment.order_id,payment]));
 const billingHistory=(historyInvoices??[]).flatMap(invoice=>{
  const payment=paymentsByOrder.get(invoice.order_id);
  return payment?[{...payment,id:invoice.id,due_date:payment.due_date??invoice.due_date}]:[];
 });
 const orderState=typeof pendingOrder?.metadata?.checkout_state==="string"?pendingOrder.metadata.checkout_state:null;
 const paymentMethod=pendingOrder?.metadata?.payment_method;
 const hasBlingOrder=Boolean(pendingOrder?.provider_order_id);
 const canRequest=!expiredInvoice&&(showRenewalNotice||reactivation)&&!access.cancellationRequested&&renewalActionReady&&
  (!nextInvoice||(!pendingPayment?.payment_url&&!!nextInvoice.id));
 return <ProductPage title="Fiscal na Prática" description="Análises fiscais, materiais e orientações para aplicar na rotina de faturamento.">

 <section className={styles.sections}>
 {!access.subscriptionId?<ProductOffer eyebrow="FISCAL NA PRÁTICA · ASSINATURA MENSAL" headline="Informação fiscal que vira ação" lead="Acompanhe as mudanças que impactam notas fiscais, impostos e processos da empresa, com orientações aplicadas à rotina do faturamento." price={priceLabel} checkout="https://dianavoltolini.com.br/checkout/assinatura-fiscal" cta="Assinar Fiscal na Prática" features={["Uma análise prática aprofundada por semana","Alertas sobre mudanças fiscais relevantes","Checklists, roteiros e exemplos","Biblioteca exclusiva para assinantes","IBS, CBS, NF-e, ICMS e DIFAL","Material educativo aplicado ao faturamento"]}/>:<div className={styles.subscriptionCard}>
 <div className={styles.subscriptionGrid}>
 <div>
 <p style={{margin:"0 0 6px",color:"#65758a",fontSize:12,fontWeight:750}}>SEU ACESSO</p>
 <p className={styles.statusTitle}>{reactivation?"Sua assinatura venceu":access.cancellationRequested?"Renovação desativada":access.grace?"Pagamento pendente": "Assinatura ativa"}</p>
 <p style={{margin:"8px 0 0",fontSize:13,color:"#65758a"}}>{reactivation?"Reative sua assinatura para voltar a acessar os conteúdos.":access.cancellationRequested&&access.paidUntil?"Acesso disponível até "+formatDate(access.paidUntil):access.grace?"Regularize o pagamento para manter o acesso após a carência.":access.paidUntil?"Acesso disponível até "+formatDate(access.paidUntil):"Consulte suas entregas."}</p>
 </div>
 {(showRenewalNotice||reactivation)&&<div id="renovacao" className={styles.billingNotice}>
  <p>{paymentUrl?<>Sua cobrança está disponível. {nextDate&&<>Vencimento em <strong>{nextDate}</strong>.</>}</>:expiredInvoice&&pendingPayment?.payment_url?<>O vencimento da cobrança passou. <Link href="#cobrancas">Ver histórico</Link>.</>:expiredInvoice?"A solicitação anterior precisa de conferência.":nextInvoice?hasBlingOrder?"Seu pedido está em processamento.":"Solicitação registrada. A cobrança ainda não foi emitida.":reactivation?"Escolha a forma de pagamento para reativar.":access.grace?"Sua assinatura está na carência":`Sua assinatura vence em ${access.paidUntil?formatDate(access.paidUntil):nextDate}.`}</p>
  {showRenewalNotice&&!nextInvoice&&reminderDate&&todaySaoPaulo>=reminderDate&&
   <p>Renove para continuar acessando os conteúdos.</p>}
  {canRequest&&<RenewalRequest existingInvoiceId={nextInvoice?.id??null}
   existingOrderState={orderState}
   issuanceEnabled financialEnabled
   actionLabel={reactivation?"Reativar assinatura":"Quero renovar"}/>}
  {(!renewalActionReady||access.cancellationRequested)&&!pendingPayment?.payment_url&&
   <p>{reactivation?"A reativação pelo painel está indisponível no momento. Entre em contato com o suporte.":"A solicitação de renovação ainda está em preparação."}</p>}

  {paymentUrl&&
   <a className={styles.billingAction} href={paymentUrl} target="_blank" rel="noopener noreferrer">{paymentMethod==="pix"?"Abrir PIX":paymentMethod==="boleto"?"Abrir boleto":"Ver cobrança"}</a>}
 </div>}
 <details className={styles.manageDetails}><summary>Gerenciar assinatura <span aria-hidden="true">⌄</span></summary><div className={styles.renewalPanel}>
 <p style={{margin:"0 0 6px",fontSize:12,color:"#65758a",fontWeight:750}}>{reactivation?"Assinatura vencida em":access.cancellationRequested?"Fim do período pago":nextInvoice?"Próxima cobrança":"Próxima renovação prevista"}</p>
 <strong style={{fontSize:21,color:"#102033"}}>{managementDate??"A confirmar"}</strong>
 <p style={{fontSize:12,color:"#748497",margin:"5px 0 0"}}>{nextInvoice&&paymentUrl?"Cobrança disponível · "+new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(nextInvoice.amount_cents/100):nextInvoice?"Solicitação de pagamento registrada.":access.cancellationRequested?"Não serão geradas novas renovações":reactivation?"Nenhuma cobrança de reativação gerada.":"Previsão conforme o período pago; cobrança ainda não gerada."}</p>
 {!reactivation&&!access.cancellationRequested&&!nextInvoice&&renewalStartDate&&<p style={{fontSize:12,color:"#65758a",margin:"12px 0 0"}}>{!renewalRequestEnabled?"A solicitação de renovação ainda está em preparação.":renewalStartIso&&todaySaoPaulo<renewalStartIso?"A renovação poderá ser solicitada a partir de "+renewalStartDate+".":null}</p>}
 {active&&!access.cancellationRequested&&access.paidUntil&&access.subscriptionId&&<div className={styles.cancelArea}><CancelSubscriptionConfirm paidUntil={access.paidUntil} subscriptionId={access.subscriptionId}/></div>}
 </div></details>
 </div>
 </div>}
 {access.subscriptionId&&<section id="cobrancas" className={styles.subscriptionCard} aria-labelledby="cobrancas-titulo">
  <h2 id="cobrancas-titulo" className={styles.statusTitle}>Histórico de cobranças</h2>
  {feedback&&<p role="status">{feedback}</p>}
  {historyError||ownedOrdersError||historyPaymentsError?<p>Não foi possível carregar o histórico agora.</p>:billingHistory.length===0?<p>Nenhuma cobrança emitida nesta assinatura.</p>:<div className={styles.billingHistory}>
   {billingHistory.map(payment=>{
    const open=["pending","processing","partially_paid"].includes(payment.status);
    const pastDue=Boolean(payment.due_date&&payment.due_date<todaySaoPaulo);
    const status=payment.status==="paid"?"Paga":["canceled","cancelled"].includes(payment.status)?"Cancelada":payment.status==="expired"||(open&&pastDue)?"Vencida":open?"Pendente":payment.status==="refunded"?"Reembolsada":"Em conferência";
    const method=payment.payment_method==="pix"?"PIX":payment.payment_method==="boleto"?"Boleto":"Cobrança";
    const documentUrl=payment.payment_url?.startsWith("https://")?payment.payment_url:null;
    return <div key={payment.id} className={styles.billingHistoryRow}>
     <div><strong>{method} · {new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(payment.amount_cents/100)}</strong>
     <p>{payment.due_date?"Vencimento em "+formatDate(payment.due_date)+" · ":""}{status}</p></div>
     {open&&<form action={verifyFiscalPayment}>
      <input type="hidden" name="orderId" value={payment.order_id}/>
      <button type="submit" className={styles.billingAction}>Já paguei</button>
     </form>}
     {documentUrl&&open&&<a className={styles.billingAction} href={documentUrl} target="_blank" rel="noopener noreferrer">Ver cobrança</a>}
    </div>;
   })}
  </div>}
 </section>}
 {active&&<article className={libraryStyles.feature}>
  <div><h2>Central de Rejeições</h2><p>Pesquise uma rejeição da NF-e pelo código ou pela mensagem do ERP.</p></div>
  <Link className={libraryStyles.featureLink} href="/painel/assinatura/central-de-rejeicoes">Consultar rejeições →</Link>
 </article>}
 {articlesError?<p role="alert">Não foi possível carregar seus conteúdos.</p>:<FiscalLibrary initialDelivery={selected} articles={(articles??[]).filter(a=>active||a.visibility==="public")}/>}
 </section>
 </ProductPage>;
}
