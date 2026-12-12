// app/painel/layout.tsx

import type { ReactNode } from "react";
import Image from "next/image";
import { logout } from "./actions";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import CustomerSidebar, { CustomerMobileLink } from "./customer-sidebar";
import MaterialUpdatesBell from "./material-updates-bell";
import {getV2MaterialNoticesForUser} from "@/lib/commerce-v2/material-update-notices";
import { ensureClientAccess } from "@/lib/supabase/client-access";
import { purchasedAccess, purchasedServiceAccess } from "@/lib/ebooks/access";
import { getFiscalAccess } from "@/lib/fiscal/subscription-access";
import styles from "./customer-sidebar.module.css";

export const dynamic = "force-dynamic";

type PainelLayoutProps = {
  children: ReactNode;
};

export default async function PainelLayout({
  children,
}: PainelLayoutProps) {
  const supabase =
    await createClient();

  const {
    data: claimsData,
  } =
    await supabase.auth.getClaims();

  const userId =
    typeof claimsData?.claims?.sub ===
    "string"
      ? claimsData.claims.sub
      : null;

  if (!userId) {
    redirect("/login");
  }

  const {
    data: profile,
    error,
  } =
    await supabase
      .from("profiles")
      .select("role, status")
      .eq("id", userId)
      .maybeSingle();

  if (
    error ||
    !profile ||
    profile.status !== "active"
  ) {
    redirect("/login");
  }

  if (profile.role === "admin") {
    redirect("/torre");
  }

  // Vincula compras públicas ao usuário já autenticado, inclusive após logins posteriores.
  // A consulta usa somente o e-mail da sessão verificada do Supabase.
  const verifiedEmail = claimsData?.claims?.email;
  if (typeof verifiedEmail === "string" && verifiedEmail.length > 0) {
    await ensureClientAccess({ userId, email: verifiedEmail });
  }

  const admin = getSupabaseAdmin();
  const [diagnosticsResult, ordersResult, ebookProductResult, subscriptionAccess, subscriptionHistory, fiscalAnalysisResult] = await Promise.all([
    admin.from("diagnostics").select("id,order_id,status,completed_at").eq("user_id",userId),
    admin.from("orders").select("id,product_id,paid_at,created_at,access_days").eq("user_id",userId).eq("status","paid").limit(200),
    admin.from("commerce_v2_products").select("sales_product_id,product_type").in("product_type",["ebook","online_event"]).not("sales_product_id","is",null),
    getFiscalAccess(userId),
    admin.from("fiscal_subscriptions").select("id").eq("user_id",userId).limit(1),
    admin.from("fiscal_analysis_requests").select("id,status,completed_at").eq("user_id",userId).not("paid_at","is",null)
  ]);
  const paidOrders=ordersResult.data??[];
  const ordersById=new Map(paidOrders.map(o=>[o.id,o]));
  const hasDiagnostics=Boolean(diagnosticsResult.data?.some(d=>{
    const order=ordersById.get(d.order_id);
    return order&&purchasedServiceAccess(order,d).active;
  }));
  const analysisIds=(fiscalAnalysisResult.data??[]).map(a=>a.id);
  const quotesResult=analysisIds.length?await admin.from("fiscal_analysis_quotes").select("request_id,order_id").in("request_id",analysisIds).eq("status","accepted"): {data:[],error:null};
  const hasFiscalAnalysis=Boolean(fiscalAnalysisResult.data?.some(a=>(quotesResult.data??[]).some(q=>{
    const order=ordersById.get(q.order_id);
    return q.request_id===a.id&&order&&purchasedServiceAccess(order,a).active;
  })));
  const ownedProductIds=new Set((ordersResult.data??[]).filter(o=>purchasedAccess(o).active).map(o=>o.product_id));
  const hasEncounter=Boolean(ebookProductResult.data?.some(p=>p.product_type==="online_event"&&ownedProductIds.has(p.sales_product_id)));
  const hasEbook=Boolean(ebookProductResult.data?.some(p=>p.product_type==="ebook"&&ownedProductIds.has(p.sales_product_id)));
  const hasSubscription = subscriptionAccess.allowed;
  const hasFiscalHistory = Boolean(subscriptionHistory.data?.length);
  // Notificações derivadas dos materiais V2 realmente liberados ao comprador.
  // A consulta não revela materiais de produtos não pagos ou acesso expirado.
  const notices=await getV2MaterialNoticesForUser(userId).catch(error=>{
    console.error("[material-update-notices] Leitura indisponível",error);
    return [];
  });
  return <div className={styles.shell}>
    <header className={styles.topbar}>
      <a className={styles.brand} href="https://dianavoltolini.com.br" aria-label="Diana Voltolini — voltar ao site"><Image src="/brand/logo-light.png" alt="Diana Voltolini" width={1535} height={538} priority /></a>
      <div className={styles.noticeArea}><MaterialUpdatesBell notices={notices}/></div>
      <details className={styles.mobileTopMenu}><summary aria-label="Abrir menu de navegação"><span aria-hidden="true">☰</span></summary><nav aria-label="Menu do cliente"><CustomerMobileLink href="/painel" native>Visão Geral</CustomerMobileLink><CustomerMobileLink href="/painel/meus-dados" native>Meus Dados</CustomerMobileLink><CustomerMobileLink href="/painel/minhas-compras" native>Minhas Compras</CustomerMobileLink>{(hasDiagnostics||hasEbook||hasEncounter||hasSubscription||hasFiscalHistory||hasFiscalAnalysis)&&<div className={styles.mobilePurchaseLinks}>{hasDiagnostics&&<CustomerMobileLink href="/painel/diagnosticos" sub>Diagnósticos</CustomerMobileLink>}{hasFiscalAnalysis&&<CustomerMobileLink href="/painel/analises-fiscais" sub>Análises Fiscais</CustomerMobileLink>}{hasEbook&&<CustomerMobileLink href="/painel/ebooks" sub native>E-books</CustomerMobileLink>}{hasEncounter&&<CustomerMobileLink href="/painel/encontro-online" sub native>Encontro Online</CustomerMobileLink>}{(hasSubscription||hasFiscalHistory)&&<CustomerMobileLink href="/painel/minha-assinatura" sub>Minha Assinatura</CustomerMobileLink>}</div>}<CustomerMobileLink href="/painel/outros-produtos" native>Outros Produtos</CustomerMobileLink><form action={logout}><button type="submit">Sair da conta</button></form></nav></details>
      <div className={styles.headerActions}>
        <a className={styles.siteLink} href="https://dianavoltolini.com.br" target="_blank" rel="noopener noreferrer">Visitar site ↗</a>
        <form action={logout}><button className={styles.logout} type="submit">Sair</button></form>
      </div>
    </header>
    <div className={styles.body}>
      <CustomerSidebar diagnostics={hasDiagnostics} subscriber={hasSubscription} ebooks={hasEbook} encounters={hasEncounter} hasFiscalHistory={hasFiscalHistory} hasFiscalAnalysis={hasFiscalAnalysis}/>
      <div className={styles.content}>{children}</div>
    </div>
  </div>;
}