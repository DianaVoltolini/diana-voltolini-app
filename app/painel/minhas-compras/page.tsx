import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {getFiscalAccess} from "@/lib/fiscal/subscription-access";
import {purchasedAccess,ebookAccessDateLabel} from "@/lib/ebooks/access";
import {purchasedEncounterAccess,encounterDetailHref} from "@/lib/encounters/access";
import {getOrderEncounterSchedules} from "@/lib/encounters/classes";
import styles from "./purchases.module.css";
export const metadata:Metadata={title:"Minhas Compras | Diana Voltolini",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
type PurchaseItem={name:string;desc:string;status:string;href:string|null;cta?:string;reference?:string;category?:string};
export default async function Purchases(){const client=await createClient();const {data}=await client.auth.getClaims();const userId=typeof data?.claims?.sub==="string"?data.claims.sub:null;if(!userId)redirect("/login");
 const db=getSupabaseAdmin();
 const {data:ebookLinks,error:linksError}=await db.from("commerce_v2_products").select("sales_product_id,product_type").in("product_type",["ebook","online_event"]).not("sales_product_id","is",null);
 if(linksError)throw linksError;
 const ebookIds=(ebookLinks??[]).filter(row=>row.product_type==="ebook").map(row=>row.sales_product_id);
 const encounterIds=(ebookLinks??[]).filter(row=>row.product_type==="online_event").map(row=>row.sales_product_id);
 const digitalIds=[...ebookIds,...encounterIds];
 const [{data:diagnostics},{data:orders},{data:products},{data:subscription},access,{data:analyses,error:analysesError}]=await Promise.all([db.from("diagnostics").select("id,code,status").eq("user_id",userId).order("created_at",{ascending:false}).limit(1),db.from("orders").select("id,product_id,paid_at,created_at,access_days").eq("user_id",userId).eq("status","paid").order("paid_at",{ascending:false}).limit(200),digitalIds.length?db.from("products").select("id,code,name").in("id",digitalIds):Promise.resolve({data:[],error:null}),db.from("fiscal_subscriptions").select("id,status").eq("user_id",userId).limit(1),getFiscalAccess(userId),db.from("fiscal_analysis_requests").select("id,protocol,status,paid_at").eq("user_id",userId).not("paid_at","is",null).order("paid_at",{ascending:false}).limit(100)]);

 const purchased=(id:string|undefined)=>Boolean(id&&orders?.some(o=>o.product_id===id&&o.paid_at));
 const ebookItems:PurchaseItem[]=(products??[]).filter(p=>ebookIds.includes(p.id)&&purchased(p.id)).flatMap(p=>(orders??[]).filter(o=>o.product_id===p.id&&o.paid_at).map(o=>{
  const {active,until}=purchasedAccess(o);
  return {name:p.name,reference:o.id.slice(0,8),desc:active?(until?"Acesso até "+ebookAccessDateLabel(until)+".":"Acesso sem expiração."):"O período de acesso ao material foi encerrado.",status:active?"Disponível":"Acesso encerrado",href:active?"/painel/ebooks#"+(p.code==="EBOOK-IBSCBS-001"?"ibs-cbs-na-pratica":"ebook-"+p.id):null,cta:"Acessar e-book"};
 }));
 const encounters=new Map((products??[]).filter(p=>encounterIds.includes(p.id)).map(p=>[p.id,p]));
 const {schedules}=await getOrderEncounterSchedules((orders??[]).filter(o=>encounters.has(o.product_id)),[...encounters.values()]);
 const analysisLabel:Record<string,string>={paid:"Pagamento confirmado",in_progress:"Em análise",awaiting_client:"Aguardando informações",completed:"Concluída",cancelled:"Cancelada"};
 const analysisItems=(analyses??[]).map(item=>({
  name:"Análise Fiscal Individual",
  reference:item.protocol??item.id.slice(0,8),
  category:"SERVIÇO",
  desc:"Consulte o escopo contratado, acompanhe a execução e acesse a entrega.",
  status:analysisLabel[item.status]??"Em acompanhamento",
  href:"/painel/analises-fiscais/"+item.id,
  cta:item.status==="completed"?"Ver análise entregue":"Acompanhar análise"
 }));
 const dx=diagnostics?.[0];const items:PurchaseItem[]=[
 ...analysisItems,
 ...(dx?[{name:"Diagnóstico Expresso IBS/CBS",desc:"Consulte o andamento da análise, documentos e resultado.",status:dx.status==="completed"?"Concluído":"Em acompanhamento",href:"/painel/diagnosticos"}]:[]),
 ...(orders??[]).filter(o=>encounters.has(o.product_id)&&o.paid_at).map(o=>{const schedule=schedules.get(o.id);const {active,until}=purchasedEncounterAccess(o,schedule);return {name:encounters.get(o.product_id)!.name,reference:o.id.slice(0,8),desc:!schedule?"A programação do encontro será confirmada.":active?(until?"Acesso até "+ebookAccessDateLabel(until)+".":"Acesso sem expiração."):"O período de acesso ao encontro foi encerrado.",status:!schedule?"Data a confirmar":active?"Inscrição confirmada":"Acesso encerrado",href:encounterDetailHref(o.id),cta:"Ver encontro"};}),
 ...ebookItems,
 ...(Boolean(subscription?.length)||access.allowed?[{name:"Fiscal na Prática",desc:"Consulte as entregas da assinatura e as informações de renovação.",status:access.allowed?"Assinatura ativa":"Acompanhar assinatura",href:"/painel/minha-assinatura",cta:"Abrir minha assinatura"}]:[])
 ];
 return <main className={styles.page}><div className={styles.container}>
  <header><p className={styles.eyebrow}>MINHAS COMPRAS</p>
   <h1 className={styles.title}>Seus produtos e serviços</h1>
   <p className={styles.subtitle}>Acesse seus materiais e acompanhe as contratações em um só lugar.</p>
  </header>
  {analysesError&&<p className={styles.error} role="alert">Não foi possível consultar as Análises Fiscais neste momento.</p>}
  <section className={styles.grid} aria-label="Produtos e serviços adquiridos">
   {items.length?items.map(x=><article className={styles.card} key={x.reference??x.href??x.name}>
    <div className={styles.top}>
     <span className={styles.tag}>{x.category??"PRODUTO ADQUIRIDO"}</span>
     <span className={styles.status}>{x.status}</span>
    </div>
    <h2>{x.name}</h2>
    {x.reference&&<p className={styles.reference}>{x.reference}</p>}
    <p className={styles.desc}>{x.desc}</p>
    <div className={styles.footer}><span/>
     {x.href&&<Link href={x.href}>{x.cta??"Acessar produto"} →</Link>}
    </div>
   </article>):
   <div className={styles.empty}><h2>Você ainda não possui produtos liberados</h2>
    <p>Conheça as soluções disponíveis para sua rotina fiscal.</p>
    <Link href="/painel/outros-produtos">Ver outros produtos →</Link>
   </div>}
  </section>
 </div></main>;
}
