import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { fiscalDate, getFiscalAccess, shiftFiscalDate } from "@/lib/fiscal/subscription-access";
import { purchasedAccess, ebookAccessDateLabel, bestPurchasedOrder } from "@/lib/ebooks/access";
import { EBOOK_PRODUCT_CODE, getEbookPurchaseAccess } from "@/lib/ebooks/purchase-access";
import {purchasedEncounterAccess,encounterDetailHref,encounterHours} from "@/lib/encounters/access";
import {getOrderEncounterSchedules} from "@/lib/encounters/classes";
import { getStudentMaterialsForOrder } from "@/lib/commerce-v2/student-delivery";
import styles from "./dashboard.module.css";
import CustomerReviewSection from "./avaliacoes/review-section";
import CustomerIcon, {type CustomerIconName} from "./customer-icon";

export const metadata: Metadata = { title: "Minha Área | Diana Voltolini" };
export const dynamic = "force-dynamic";

const categoryPresentation = {
  subscription: {label: "Minha assinatura", icon: "star"},
  encounter: {label: "Encontro online", icon: "calendar"},
  ebook: {label: "E-book digital", icon: "book"},
  analysis: {label: "Atendimento individual", icon: "document"},
  diagnostic: {label: "Diagnóstico fiscal", icon: "diagnostic"},
} satisfies Record<string, {label: string; icon: CustomerIconName}>;

type PurchaseCard = {
  category: keyof typeof categoryPresentation;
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
      category: "ebook",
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

export default async function PainelPage({searchParams}:{searchParams:Promise<{avaliacao?:string;avaliar?:string}>}) {
  const {avaliacao,avaliar}=await searchParams;
  const auth = await createClient();
  const { data, error } = await auth.auth.getClaims();
  const uid = typeof data?.claims?.sub === "string" ? data.claims.sub : null;
  if (error || !uid) redirect("/login");

  const db = getSupabaseAdmin();
  const [{ data: profile }, { data: diagnostics }, { data: analyses }, , fiscal] = await Promise.all([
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
      category: "subscription",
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
      category: "diagnostic",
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
      category: "analysis",
      title: "Análise Fiscal Individual",
      status: pendingAnalyses.length ? "Aguardando suas informações" : analysis.status === "completed" ? "Concluída" :
        analysis.status === "cancelled" ? "Cancelada" : analysis.status === "in_progress" ? "Em análise" : "Pagamento confirmado",
      tone: pendingAnalyses.length ? "attention" : analysis.status === "cancelled" ? "neutral" : undefined,
      date: analysis.protocol ?? undefined,
      href: "/painel/analises-fiscais/" + analysis.id,
      action: analysis.status === "completed" ? "Ver resposta da análise" : "Abrir atendimento",
    });
  }

  const {data:eventLinks,error:eventLinksError}=await db.from("commerce_v2_products")
    .select("sales_product_id").eq("product_type","online_event").not("sales_product_id","is",null);
  if(eventLinksError)throw eventLinksError;
  const eventIds=(eventLinks??[]).map(row=>row.sales_product_id);
  if(eventIds.length){
    const [{data:events,error:eventError},{data:eventOrders,error:eventOrdersError}]=await Promise.all([
      db.from("products").select("id,code,name").in("id",eventIds),
      db.from("orders").select("id,product_id,paid_at,created_at,access_days").eq("user_id",uid).eq("status","paid")
        .not("paid_at","is",null).in("product_id",eventIds).limit(100),
    ]);
    if(eventError||eventOrdersError)throw eventError??eventOrdersError;
    const {schedules}=await getOrderEncounterSchedules(eventOrders??[],events??[]);
    for(const order of eventOrders??[]){
      const event=events?.find(p=>p.id===order.product_id);
      const schedule=schedules.get(order.id);
      if(!event||schedule&&!purchasedEncounterAccess(order,schedule).active)continue;
      cards.push({id:order.id,category: "encounter",title:event.name,
        status:schedule?"Inscrição confirmada":"Data a confirmar",
        detail:"Encontro ao vivo",
        date:schedule?schedule.event_date.split("-").reverse().join("/")+" · "+encounterHours(schedule)+" (horário de Brasília)":undefined,
        href:encounterDetailHref(order.id),action:"Ver detalhes do encontro"});
    }
  }

  cards.push(...ebookCards);

  if (fiscal.subscriptionId && !fiscal.allowed) {
    cards.push({
      category: "subscription",
      title: "Fiscal na Prática",
      status: fiscal.cancellationRequested ? "Assinatura encerrada" : "Assinatura vencida",
      tone: fiscal.cancellationRequested ? "neutral" : "attention",
      detail: fiscal.cancellationRequested ? undefined : "Reative para voltar a acessar os conteúdos.",
      date: paidUntil ? "Período pago até " + paidUntil.split("-").reverse().join("/") : undefined,
      href: "/painel/minha-assinatura#renovacao",
      action: fiscal.cancellationRequested ? "Ver assinatura" : "Reativar assinatura",
    });
  }

  // Ordering is presentation only: keep all purchased cards and their existing actions.
  const categoryOrder = Object.keys(categoryPresentation);
  const orderedCards = [...cards].sort((a,b) => categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category));
  return <main className={styles.page}>
    <div className={styles.container}>
      <header className={styles.welcome}>
        <div><span className={styles.kicker}>SEU ESPAÇO DE CONHECIMENTO</span><h1>Olá, {name}.</h1><p>Acesse seus produtos, serviços e conteúdos exclusivos.</p></div>
        <span className={styles.accountTag}><CustomerIcon name="shield"/>Área exclusiva do cliente</span>
      </header>
      <section className={styles.section} id="meus-acessos" aria-labelledby="minhas-compras">
        <div className={styles.sectionTop}><h2 id="minhas-compras">Seus acessos</h2><Link className={styles.sectionLink} href="/painel/minhas-compras">Histórico de compras <CustomerIcon name="arrow"/></Link></div>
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
        {orderedCards.length > 0 && <div className={styles.cards}>
          {orderedCards.map(card => <article key={card.id ?? card.title} className={card.href === "/painel/assinatura" ? styles.card + " " + styles.subscriptionCard : styles.card}>
            <div className={styles.cardTop}>
              <span className={styles.category}><span className={styles.categoryMark}><CustomerIcon name={categoryPresentation[card.category].icon}/></span>{categoryPresentation[card.category].label}</span>
              <span className={card.tone ? styles[card.tone + "Chip"] : styles.chip}>{card.status}</span>
            </div>
            <h3>{card.title}</h3>
            {card.detail && <p>{card.detail}</p>}
            {card.date && <p className={styles.cardMeta}>{card.date}</p>}
            <div className={styles.cardActions}>
              {card.download
                ? <a href={card.href}>{card.action} <CustomerIcon name="download"/></a>
                : <Link href={card.href}>{card.action} <CustomerIcon name="arrow"/></Link>}
            </div>
          </article>)}
        </div>}
          {!cards.length && <div className={styles.empty}>
            <h3>Você ainda não tem compras disponíveis</h3>
            <p>Se você acabou de comprar, acompanhe a confirmação do pagamento.</p>
            <Link href="/painel/minhas-compras">Acompanhar minhas compras →</Link>
          </div>}
      </section>
      <CustomerReviewSection uid={uid} outcome={avaliacao} selectedKey={avaliar}/>
      <section className={styles.section} aria-labelledby="acesso-rapido">
        <div className={styles.sectionTop}><h2 id="acesso-rapido">Acesso rápido</h2></div>
        <div className={styles.quick}>
          <Link className={styles.quickCard} href="/painel/meus-dados"><span className={styles.categoryMark}><CustomerIcon name="user"/></span><div><strong>Meus dados</strong><small>Cadastro e extrato</small></div><CustomerIcon name="arrow"/></Link>
          <Link className={styles.quickCard} href="/painel/minhas-compras"><span className={styles.categoryMark}><CustomerIcon name="bag"/></span><div><strong>Histórico de compras</strong><small>Consulte suas contratações</small></div><CustomerIcon name="arrow"/></Link>
        </div>
      </section>
      {!fiscal.allowed && <footer className={styles.resources}>
        <Link href="/painel/outros-produtos">Conhecer outros produtos</Link>
        <a href="https://dianavoltolini.com.br/blog" target="_blank" rel="noopener noreferrer">Acessar o Blog Fiscal ↗</a>
      </footer>}
    </div>
  </main>;
}
