import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { fiscalDate, getFiscalAccess, shiftFiscalDate } from "@/lib/fiscal/subscription-access";
import { purchasedAccess, ebookAccessDateLabel, bestPurchasedOrder } from "@/lib/ebooks/access";
import { EBOOK_PRODUCT_CODE, getEbookPurchaseAccess } from "@/lib/ebooks/purchase-access";
import { getStudentMaterialsForOrder } from "@/lib/commerce-v2/student-delivery";
import styles from "./dashboard.module.css";

export const metadata: Metadata = { title: "Minha Área | Diana Voltolini" };
export const dynamic = "force-dynamic";

type PurchaseCard = {
  title: string;
  status: string;
  tone?: "attention" | "neutral";
  detail?: string;
  date?: string;
  href: string;
  action: string;
  download?: boolean;
  id?: string;
};

async function getPurchasedEbookCards(userId: string): Promise<PurchaseCard[]> {
  const db = getSupabaseAdmin();
  const {data:links,error:linksError}=await db.from("commerce_v2_products").select("sales_product_id").eq("product_type","ebook").not("sales_product_id","is",null);
  if(linksError)throw linksError;
  const ids=(links??[]).map(row=>row.sales_product_id);
  if(!ids.length)return [];
  const { data: products, error: productsError } = await db.from("products")
    .select("id,code,name,active").in("id",ids);
  if (productsError) throw productsError;
  if (!products?.length) return [];

  const { data: orders, error: ordersError } = await db.from("orders")
    .select("id,product_id,paid_at,created_at,access_days").eq("user_id", userId)
    .in("product_id", products.map(product => product.id)).eq("status", "paid")
    .not("paid_at", "is", null).order("paid_at", { ascending: false }).limit(200);
  if (ordersError) throw ordersError;

  const latestOrders = new Map<string, NonNullable<typeof orders>[number]>();
  for (const order of orders ?? []) {
    const previous=latestOrders.get(order.product_id);
    const best=bestPurchasedOrder(previous?[previous,order]:[order]);
    if(best)latestOrders.set(order.product_id,best);
  }
  const productsById = new Map(products.map(product => [product.id, product]));
  const cards = await Promise.all(Array.from(latestOrders.values(), async (order): Promise<PurchaseCard | null> => {
    const product = productsById.get(order.product_id)!;
    const {active,until:expiresAt}=purchasedAccess(order);
    if (!active) return null;
    const isIbsCbs = product.code === EBOOK_PRODUCT_CODE;
    const materials = await getStudentMaterialsForOrder(order);
    const ebook = materials.find(material => material.category === "ebook" && material.isReleased);
    const downloadHref = ebook
      ? `/api/commerce-v2/materials/${ebook.id}/download?pedido=${order.id}`
      : isIbsCbs && product.active ? "/api/ebooks/ibs-cbs-na-pratica/download" : null;

    return {
      id: product.id,
      title: isIbsCbs ? "IBS e CBS na Prática" : product.name,
      status: downloadHref ? "Disponível" : "Aguardando liberação",
      tone: downloadHref ? undefined : "neutral",
      date: expiresAt ? "Acesso até " + ebookAccessDateLabel(expiresAt) : "Acesso sem expiração",
      href: downloadHref ?? `/painel/ebooks#${isIbsCbs ? "ibs-cbs-na-pratica" : "ebook-" + product.id}`,
      action: downloadHref ? "Baixar e-book" : "Ver detalhes do e-book",
      download: Boolean(downloadHref),
    };
  }));
  return cards.filter(card => card !== null);
}

export default async function PainelPage() {
  const auth = await createClient();
  const { data, error } = await auth.auth.getClaims();
  const uid = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
  if (error || !uid) redirect("/login");

  const db = getSupabaseAdmin();
  const [{ data: profile }, { data: diagnostics }, { data: analyses }, ebook, fiscal] = await Promise.all([
    db.from("profiles").select("full_name").eq("id", uid).maybeSingle(),
    db.from("diagnostics").select("id,code,status").eq("user_id", uid).order("created_at", { ascending: false }).limit(30),
    db.from("fiscal_analysis_requests").select("id,protocol,status").eq("user_id", uid)
      .not("paid_at", "is", null).order("created_at", { ascending: false }).limit(30),
    getEbookPurchaseAccess(uid),
    getFiscalAccess(uid),
  ]);

  // A verificação da compra existente vincula pedidos recém-pagos antes desta consulta.
  const ebookCards = await getPurchasedEbookCards(uid);
  const name = profile?.full_name?.trim().split(/\s+/)[0] || "Cliente";
  const pendingDiagnostics = diagnostics?.filter(item =>
    ["awaiting_questionnaire", "awaiting_documents", "client_action_required"].includes(item.status)
  ) ?? [];
  const pendingAnalyses = analyses?.filter(item => item.status === "awaiting_client") ?? [];
  const diagnostic = pendingDiagnostics[0] ?? diagnostics?.[0];
  const analysis = pendingAnalyses[0] ?? analyses?.[0];
  const paidUntil = fiscal.paidUntil ? fiscalDate(new Date(fiscal.paidUntil)) : null;
  const today = fiscalDate(new Date());
  const renewalOpen = fiscal.allowed && !fiscal.cancellationRequested && paidUntil !== null &&
    today >= shiftFiscalDate(paidUntil, -10) && today <= shiftFiscalDate(paidUntil, -3);

  const cards: PurchaseCard[] = [];

  if (fiscal.subscriptionId && fiscal.allowed) {
    cards.push({
      title: "Fiscal na Prática",
      status: fiscal.grace ? "Em carência" : fiscal.cancellationRequested ? "Renovação desativada" : "Assinatura ativa",
      tone: fiscal.grace || renewalOpen ? "attention" : fiscal.cancellationRequested ? "neutral" : undefined,
      date: paidUntil ? "Período pago até " + paidUntil.split("-").reverse().join("/") : undefined,
      href: "/painel/assinatura",
      action: "Acessar Fiscal na Prática",
    });
  }

  if (diagnostic) {
    cards.push({
      title: "Diagnóstico Expresso IBS/CBS",
      status: pendingDiagnostics.length ? "Aguardando sua ação" : diagnostic.status === "completed" ? "Concluído" : "Em acompanhamento",
      tone: pendingDiagnostics.length ? "attention" : undefined,
      date: "Protocolo " + diagnostic.code,
      href: "/painel/diagnosticos/" + diagnostic.id + (diagnostic.status === "completed" ? "/resultado" : ""),
      action: diagnostic.status === "completed" ? "Ver resultado" : "Acompanhar diagnóstico",
    });
  }

  if (analysis) {
    cards.push({
      title: "Análise Fiscal Individual",
      status: pendingAnalyses.length ? "Aguardando suas informações" : analysis.status === "completed" ? "Concluída" :
        analysis.status === "cancelled" ? "Cancelada" : analysis.status === "in_progress" ? "Em análise" : "Pagamento confirmado",
      tone: pendingAnalyses.length ? "attention" : analysis.status === "cancelled" ? "neutral" : undefined,
      date: analysis.protocol ?? undefined,
      href: "/painel/analises-fiscais/" + analysis.id,
      action: analysis.status === "completed" ? "Ver resposta da análise" : "Abrir atendimento",
    });
  }

  if (ebook.hasEncounterOrder) {
    cards.push({
      title: "Reforma Tributária na Prática",
      status: "Inscrição confirmada",
      detail: "Encontro ao vivo pelo Google Meet",
      date: "21/01/2027 · 19h30 às 21h (horário de Brasília)",
      href: "/painel/encontro-online",
      action: "Ver detalhes do encontro",
    });
  }

  cards.push(...ebookCards);

  if (fiscal.subscriptionId && !fiscal.allowed) {
    cards.push({
      title: "Fiscal na Prática",
      status: fiscal.cancellationRequested ? "Assinatura encerrada" : "Assinatura vencida",
      tone: fiscal.cancellationRequested ? "neutral" : "attention",
      detail: fiscal.cancellationRequested ? undefined : "Reative para voltar a acessar os conteúdos.",
      date: paidUntil ? "Período pago até " + paidUntil.split("-").reverse().join("/") : undefined,
      href: "/painel/minha-assinatura#renovacao",
      action: fiscal.cancellationRequested ? "Ver assinatura" : "Reativar assinatura",
    });
  }

  const isService = (card: PurchaseCard) => card.href.startsWith("/painel/diagnosticos/") || card.href.startsWith("/painel/analises-fiscais/");
  const groups = [{title:"Minha assinatura",items:cards.filter(c=>c.title==="Fiscal na Prática")},{title:"Meus materiais e encontros",items:cards.filter(c=>c.title!=="Fiscal na Prática"&&!isService(c))},{title:"Meus atendimentos",items:cards.filter(isService)}];
  return <main className={styles.page}>
    <div className={styles.container}>
      <header className={styles.welcome}><span className={styles.kicker}>SEU ESPAÇO DE CONHECIMENTO</span><h1>Olá, {name}.</h1><p>Acesse seus produtos, serviços e conteúdos exclusivos.</p></header>
      <section className={styles.section} id="meus-acessos" aria-labelledby="minhas-compras">
        <div className={styles.sectionTop}><h2 id="minhas-compras">Seus acessos</h2><Link className={styles.sectionLink} href="/painel/minhas-compras">Histórico de compras →</Link></div>
        {pendingDiagnostics.length > 0 && diagnostic && <div className={styles.attention}>
          <strong>Diagnóstico aguardando sua ação</strong>
          <Link href={"/painel/diagnosticos/" + diagnostic.id}>Ver próximos passos →</Link>
        </div>}
        {pendingAnalyses.length > 0 && analysis && <div className={styles.attention}>
          <strong>Análise Fiscal Individual aguardando suas informações</strong>
          <Link href={"/painel/analises-fiscais/" + analysis.id}>Responder no atendimento →</Link>
        </div>}
        {renewalOpen && <div className={styles.attention}>
          <strong>Fiscal na Prática próximo do vencimento</strong>
          <Link href="/painel/minha-assinatura#renovacao">Ver opções de renovação →</Link>
        </div>}
        {groups.filter(group=>group.items.length).map(group=><section key={group.title} className={styles.accessGroup}><h3 className={styles.groupTitle}>{group.title}</h3><div className={styles.cards}>
          {group.items.map(card => <article key={card.id ?? card.title} className={card.href === "/painel/assinatura" ? styles.card + " " + styles.subscriptionCard : styles.card}>
            <div className={styles.cardTop}><span className={styles.categoryMark} aria-hidden="true">{isService(card)?"§":card.href==="/painel/encontro-online"?"21 JAN":card.title==="Fiscal na Prática"?"FP":"PDF"}</span>
              <span className={card.tone ? styles[card.tone + "Chip"] : styles.chip}>{card.status}</span>
            </div>
            <h3>{card.title}</h3>
            {card.detail && <p>{card.detail}</p>}
            <div className={styles.cardMeta}>{card.date}</div>
            {card.download
              ? <a href={card.href}>{card.action} <span aria-hidden="true">↓</span></a>
              : <Link href={card.href}>{card.action} <span aria-hidden="true">→</span></Link>}
          </article>)}
          </div></section>)}
          {!cards.length && <div className={styles.empty}>
            <h3>Você ainda não tem compras disponíveis</h3>
            <p>Se você acabou de comprar, acompanhe a confirmação do pagamento.</p>
            <Link href="/painel/minhas-compras">Acompanhar minhas compras →</Link>
          </div>}
      </section>
      <section className={styles.section} aria-label="Acesso rápido"><h2 className={styles.groupTitle}>Acesso rápido</h2><div className={styles.quick}><Link className={styles.quickCard} href="/painel/meus-dados"><span className={styles.quickIcon}>01</span><div><strong>Meus dados</strong><small>Cadastro e extrato</small></div><b>→</b></Link><Link className={styles.quickCard} href="/painel/minhas-compras"><span className={styles.quickIcon}>02</span><div><strong>Histórico de compras</strong><small>Consulte suas contratações</small></div><b>→</b></Link></div></section>
      {!fiscal.allowed && <footer className={styles.resources}>
        <Link href="/painel/outros-produtos">Conhecer outros produtos</Link>
        <a href="https://dianavoltolini.com.br/blog" target="_blank" rel="noopener noreferrer">Acessar o Blog Fiscal ↗</a>
      </footer>}
    </div>
  </main>;
}
