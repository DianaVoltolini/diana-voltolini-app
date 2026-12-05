import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { getFiscalAccess } from "@/lib/fiscal/subscription-access";
import ProductPage from "../product-page";
import ProductOffer from "../product-offer";
import LegacyBillingLink from "./legacy-billing-link";
import FiscalLibrary from "./fiscal-library";
import styles from "./subscription-layout.module.css";
import libraryStyles from "./library.module.css";
export const metadata:Metadata={title:"Fiscal na Prática | Minha assinatura",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
export default async function SubscriptionPage({searchParams}:{searchParams:Promise<{entrega?:string;consulta?:string;cancelamento?:string}>}){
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
 const {entrega,consulta,cancelamento}=await searchParams;
 if(consulta==="ativo")redirect("/painel/assinatura/gerenciar?consulta=ativo#cobrancas");
 if(cancelamento==="solicitado")redirect("/painel/assinatura/gerenciar?cancelamento=solicitado");
 const selected=entrega??"todos";
 const paidUntil=access.paidUntil?new Intl.DateTimeFormat("pt-BR", {timeZone:"America/Sao_Paulo"}).format(new Date(access.paidUntil)):null;
 return <ProductPage title="Fiscal na Prática" description="Análises fiscais, materiais e orientações para aplicar na rotina de faturamento.">
 <LegacyBillingLink/>
 <section className={styles.sections}>
  {!access.subscriptionId?<ProductOffer eyebrow="FISCAL NA PRÁTICA · ASSINATURA MENSAL" headline="Informação fiscal que vira ação" lead="Acompanhe as mudanças que impactam notas fiscais, impostos e processos da empresa, com orientações aplicadas à rotina do faturamento." price={priceLabel} checkout="https://dianavoltolini.com.br/checkout/assinatura-fiscal" cta="Assinar Fiscal na Prática" features={["Uma análise prática aprofundada por semana","Alertas sobre mudanças fiscais relevantes","Checklists, roteiros e exemplos","Biblioteca exclusiva para assinantes","IBS, CBS, NF-e, ICMS e DIFAL","Material educativo aplicado ao faturamento"]}/>:<div className={styles.accessBar}>
   <span>{!active?"Assinatura vencida":access.grace?"Acesso em carência":paidUntil?"Acesso até "+paidUntil:"Assinatura ativa"}</span>
   <Link href="/painel/assinatura/gerenciar">{active?"Gerenciar assinatura":"Ver opções de reativação"}</Link>
  </div>}
 {active&&<article className={libraryStyles.feature}>
  <div><h2>Central de Rejeições</h2><p>Pesquise uma rejeição da NF-e pelo código ou pela mensagem do ERP.</p></div>
  <Link className={libraryStyles.featureLink} href="/painel/assinatura/central-de-rejeicoes">Consultar rejeições →</Link>
 </article>}
 {articlesError?<p role="alert">Não foi possível carregar seus conteúdos.</p>:<FiscalLibrary initialDelivery={selected} articles={(articles??[]).filter(a=>active||a.visibility==="public")}/>}
 </section>
 </ProductPage>;
}
