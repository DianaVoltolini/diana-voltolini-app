import type {Metadata} from "next";
import Link from "next/link";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import css from "../comercio-v2/commercial.module.css";
import styles from "./reviews.module.css";

export const metadata:Metadata={title:"Avaliações e depoimentos | Torre",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
type Review={id:string;reviewer_name:string|null;rating:number;comment:string;allow_publication:boolean;allow_name_publication:boolean;created_at:string;label:string;href?:string};
const date=(value:string)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short"}).format(new Date(value));
function consentLabel(review:Review){
 if(!review.allow_publication)return "Privada · sem autorização";
 if(!review.allow_name_publication)return "Autorizada sem identificação";
 return review.reviewer_name?"Autorizada com o nome informado":"Autorização com identificação · nome não registrado";
}

export default async function TorreReviews({searchParams}:{searchParams:Promise<{filtro?:string}>}){
 await requireAdmin();
 const {filtro}=await searchParams;
 const db=getSupabaseAdmin();
 const [orderResult,fiscalResult]=await Promise.all([
  db.from("customer_order_feedback").select("id,order_id,reviewer_name,rating,comment,allow_publication,allow_name_publication,created_at").order("created_at",{ascending:false}).limit(200),
  db.from("fiscal_analysis_feedback").select("id,request_id,reviewer_name,rating,comment,allow_publication,allow_name_publication,created_at").order("created_at",{ascending:false}).limit(200)
 ]);
 const orderIds=(orderResult.data??[]).map(r=>r.order_id);
 const requestIds=(fiscalResult.data??[]).map(r=>r.request_id);
 const [orders,analyses]=await Promise.all([
  orderIds.length?db.from("orders").select("id,product_id").in("id",orderIds):Promise.resolve({data:[],error:null}),
  requestIds.length?db.from("fiscal_analysis_requests").select("id,protocol").in("id",requestIds):Promise.resolve({data:[],error:null})
 ]);
 const productIds=[...new Set((orders.data??[]).map(o=>o.product_id))];
 const products=productIds.length?await db.from("products").select("id,name").in("id",productIds):{data:[],error:null};
 const names=new Map((products.data??[]).map(p=>[p.id,p.name]));
 const ordersMap=new Map((orders.data??[]).map(o=>[o.id,o.product_id]));
 const protocols=new Map((analyses.data??[]).map(a=>[a.id,a.protocol??a.id.slice(0,8)]));
 const reviews:Review[]=[
  ...(orderResult.data??[]).map(r=>({...r,label:names.get(ordersMap.get(r.order_id))??"Produto adquirido"})),
  ...(fiscalResult.data??[]).map(r=>({...r,label:"Análise Fiscal Individual · "+(protocols.get(r.request_id)??r.request_id.slice(0,8)),href:"/torre/analises-fiscais/"+r.request_id}))
 ].sort((a,b)=>b.created_at.localeCompare(a.created_at));
 const filtered=reviews.filter(r=>filtro==="autorizadas"?r.allow_publication:filtro==="privadas"?!r.allow_publication:true);
 const hasError=orderResult.error||fiscalResult.error||orders.error||analyses.error||products.error;
 return <main className={css.page}>
  <header className={css.header}><div><h1 className={css.title}>Avaliações e depoimentos</h1>
   <p className={css.subtitle}>Opiniões recebidas na Área do Cliente. A divulgação depende de consentimento e revisão editorial.</p></div></header>
  {hasError&&<p className={css.error} role="alert">Algumas avaliações não puderam ser consultadas. Verifique a migração do banco de dados.</p>}
  <nav className={styles.filters} aria-label="Filtrar avaliações">
   {[["","Todas"],["autorizadas","Divulgação autorizada"],["privadas","Privadas"]].map(([value,label])=><Link key={value} className={(filtro??"")===value?styles.active:css.secondary} href={value?"/torre/avaliacoes?filtro="+value:"/torre/avaliacoes"}>{label}</Link>)}
  </nav>
  <p className={css.note}>Exibindo {filtered.length} avaliações recentes.</p>
  <div className={styles.list}>
   {!filtered.length&&<p className={css.note}>Nenhuma avaliação encontrada.</p>}
   {filtered.map(review=><article className={styles.card} key={review.id}>
    <header className={styles.head}><div><h2>{review.label}</h2><p>{review.reviewer_name??"Nome não informado (avaliação anterior)"} · {date(review.created_at)}</p></div>
     <span className={styles.stars} aria-label={review.rating+" de 5 estrelas"}>{Array.from({length:5},(_,i)=><span aria-hidden="true" key={i}>{i<review.rating?"★":"☆"}</span>)}</span>
    </header>
    <p className={styles.comment}>{review.comment}</p>
    <footer className={styles.footer}><span className={review.allow_publication?styles.authorized:styles.private}>{consentLabel(review)}</span>{review.href&&<Link className={css.link} href={review.href}>Ver atendimento →</Link>}</footer>
   </article>)}
  </div>
 </main>;
}
