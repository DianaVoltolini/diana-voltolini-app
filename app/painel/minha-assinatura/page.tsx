import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { fiscalDate, getFiscalAccess, shiftFiscalDate } from "@/lib/fiscal/subscription-access";
import ProductPage from "../product-page";
import styles from "../assinatura/subscription-layout.module.css";

export const metadata: Metadata = { title: "Minha Assinatura | Diana Voltolini", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const benefits = [
  {
    title: "Fiscal na Prática",
    description: "Acompanhe as últimas entregas e pesquise análises, materiais e checklists.",
    href: "/painel/assinatura",
    action: "Ver conteúdos",
  },
  {
    title: "Central de Rejeições",
    description: "Pesquise uma rejeição da NF-e pelo código ou pela mensagem do ERP.",
    href: "/painel/assinatura/central-de-rejeicoes",
    action: "Consultar rejeições",
  },
];

export default async function SubscriptionOverview() {
  const client = await createClient();
  const { data, error } = await client.auth.getClaims();
  const uid = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
  if (error || !uid) redirect("/login?retorno=%2Fpainel%2Fminha-assinatura");

  const access = await getFiscalAccess(uid);
  const paidUntil = access.paidUntil ? fiscalDate(new Date(access.paidUntil)) : null;
  const today = fiscalDate(new Date());
  const renewalOpen = access.allowed && !access.cancellationRequested && paidUntil !== null &&
    today >= shiftFiscalDate(paidUntil, -10) && today <= shiftFiscalDate(paidUntil, -3);
  const needsReactivation = Boolean(access.subscriptionId) && !access.allowed && !access.cancellationRequested;
  const manageHref = "/painel/assinatura/gerenciar";
  const status = !access.subscriptionId ? "Nenhuma assinatura ativa" :
    !access.allowed ? access.cancellationRequested ? "Assinatura encerrada" : "Assinatura vencida" :
    access.grace ? "Acesso em carência" : access.cancellationRequested ? "Renovação desativada" : "Assinatura ativa";

  return <ProductPage title="Minha Assinatura" description="Acompanhe seu acesso e encontre as entregas do Fiscal na Prática.">
    <div className={styles.sections}>
      <div className={styles.accessBar}>
        <div>
          <strong>{status}</strong>
          {paidUntil && <span className={styles.overviewDate}>
            {access.allowed && !access.grace ? "Acesso até " : "Período pago até "}
            {paidUntil.split("-").reverse().join("/")}
          </span>}
        </div>
        {access.subscriptionId && <Link href={renewalOpen || needsReactivation ? manageHref + "#renovacao" : manageHref}>
          {needsReactivation ? "Ver opções de reativação" : renewalOpen ? "Ver opções de renovação" : "Gerenciar assinatura"}
        </Link>}
      </div>
      {access.allowed ? <section aria-labelledby="subscription-benefits">
        <h2 className={styles.statusTitle} id="subscription-benefits">Entregas da assinatura</h2>
        <div className={styles.overviewGrid}>
          {benefits.map(benefit => <article key={benefit.href} className={styles.overviewCard}>
            <h3>{benefit.title}</h3>
            <p>{benefit.description}</p>
            <Link href={benefit.href}>{benefit.action} →</Link>
          </article>)}
        </div>
      </section> : <section className={styles.overviewCard}>
        <h2>Fiscal na Prática</h2>
        <p>{access.subscriptionId ? "Consulte os conteúdos gratuitos disponíveis." : "Conheça os conteúdos e ferramentas da assinatura."}</p>
        <Link href="/painel/assinatura">{access.subscriptionId ? "Ver conteúdos gratuitos" : "Conhecer Fiscal na Prática"} →</Link>
      </section>}
    </div>
  </ProductPage>;
}
