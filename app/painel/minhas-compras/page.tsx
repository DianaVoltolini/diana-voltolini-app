import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {getFiscalAccess} from "@/lib/fiscal/subscription-access";
import styles from "../outros-produtos/page.module.css";
export const metadata:Metadata={title:"Minhas Compras | Diana Voltolini",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
type PurchaseItem={name:string;desc:string;status:string;href:string;cta?:string};
export default async function Purchases(){const client=await createClient();const {data}=await client.auth.getClaims();const userId=typeof data?.claims?.sub==="string"?data.claims.sub:null;if(!userId)redirect("/login");
 const db=getSupabaseAdmin();
 const [{data:diagnostics},{data:orders},{data:products},{data:subscription},access,{data:analyses,error:analysesError}]=await Promise.all([db.from("diagnostics").select("id,code,status").eq("user_id",userId).order("created_at",{ascending:false}).limit(1),db.from("orders").select("product_id,paid_at").eq("user_id",userId).eq("status","paid").limit(200),db.from("products").select("id,code").in("code",["EBOOK-IBSCBS-001","ENC-RT-2027-001"]),db.from("fiscal_subscriptions").select("id,status").eq("user_id",userId).limit(1),getFiscalAccess(userId),db.from("fiscal_analysis_requests").select("id,protocol,status,paid_at").eq("user_id",userId).not("paid_at","is",null).order("paid_at",{ascending:false}).limit(100)]);
 const ebook=products?.find(p=>p.code==="EBOOK-IBSCBS-001");
 const purchased=(id:string|undefined)=>Boolean(id&&orders?.some(o=>o.product_id===id&&o.paid_at));
 const encounter=products?.find(p=>p.code==="ENC-RT-2027-001");
 const analysisLabel:Record<string,string>={paid:"Pagamento confirmado",in_progress:"Em análise",awaiting_client:"Aguardando informações",completed:"Concluída",cancelled:"Cancelada"};
 const analysisItems=(analyses??[]).map(item=>({
  name:"Análise Fiscal Individual — "+(item.protocol??item.id.slice(0,8)),
  desc:"Consulte o escopo contratado, acompanhe a execução e acesse a entrega.",
  status:analysisLabel[item.status]??"Em acompanhamento",
  href:"/painel/analises-fiscais/"+item.id,
  cta:item.status==="completed"?"Ver análise entregue":"Acompanhar análise"
 }));
 const dx=diagnostics?.[0];const items:PurchaseItem[]=[
 ...analysisItems,
 ...(dx?[{name:"Diagnóstico Expresso IBS/CBS",desc:"Consulte o andamento da análise, documentos e resultado.",status:dx.status==="completed"?"Concluído":"Em acompanhamento",href:"/painel/diagnosticos"}]:[]),
 ...(purchased(encounter?.id)?[{name:"Encontro Online — Reforma Tributária na Prática",desc:"Encontro em 21/01/2027, das 19h30 às 21h, pelo Google Meet. Consulte as informações e confirme sua presença.",status:"Inscrição confirmada",href:"/painel/encontro-online"}]:[]),
 ...(purchased(ebook?.id)?[{name:"IBS e CBS na Prática",desc:"Acesse ou baixe seu e-book digital.",status:"Disponível",href:"/painel/ebooks"}]:[]),
 ...(Boolean(subscription?.length)||access.allowed?[{name:"Fiscal na Prática",desc:"Consulte as entregas da assinatura e as informações de renovação.",status:access.allowed?"Assinatura ativa":"Acompanhar assinatura",href:"/painel/minha-assinatura",cta:"Abrir minha assinatura"}]:[])
 ];
 return <main className={styles.page} style={{background:"#f4f6f8"}}><div className={styles.container}><header className={styles.intro}><p>MINHAS COMPRAS</p><h1>Seus produtos e serviços</h1><span>Tudo o que você adquiriu, organizado para acessar e acompanhar.</span></header>{analysesError&&<p role="alert">Não foi possível consultar as Análises Fiscais neste momento.</p>}<section className={styles.grid}>{items.length?items.map(x=><article className={styles.card} key={x.name}><span>{x.status}</span><h2>{x.name}</h2><p>{x.desc}</p><Link className={styles.cta} href={x.href}>{x.cta??"Acessar produto"} →</Link></article>):<div className={styles.card}><h2>Você ainda não possui produtos liberados</h2><p>Explore as soluções disponíveis e escolha por onde começar.</p><Link className={styles.cta} href="/painel/outros-produtos">Ver outros produtos →</Link></div>}</section></div></main>;
}
