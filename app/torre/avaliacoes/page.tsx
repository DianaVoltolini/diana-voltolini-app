import type {Metadata} from "next";
import Link from "next/link";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import css from "../comercio-v2/commercial.module.css";
import styles from "./reviews.module.css";
import {saveTestimonialSettings,saveTestimonialPublication} from "./publication-actions";
import {disabledSettings,disabledPublication,mayPublish,publicLocations,PUBLIC_PRODUCT_CODES,PUBLIC_PRODUCT_LABELS,type PublicationFlags} from "@/lib/customer/testimonial-publication";

export const metadata:Metadata={title:"Avaliações e depoimentos | Torre",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
type Review={id:string;reviewer_name:string|null;rating:number;comment:string;allow_publication:boolean;allow_name_publication:boolean;created_at:string;label:string;href?:string;source:"order"|"analysis"|"public";productCode:string|null;contact_email?:string|null;newsletter_consented_at?:string|null};
const date=(value:string)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short"}).format(new Date(value));
function consentLabel(review:Review){
 if(!review.allow_publication)return "Privada · sem autorização";
 if(!review.allow_name_publication)return "Autorizada sem identificação";
 return review.reviewer_name?"Autorizada com o nome informado":"Autorização com identificação · nome não registrado";
}

export default async function TorreReviews({searchParams}:{searchParams:Promise<{filtro?:string;publicacao?:string}>}){
 await requireAdmin();
 const {filtro,publicacao}=await searchParams;
 const db=getSupabaseAdmin();
 const [orderResult,fiscalResult,publicResult,settingsResult]=await Promise.all([
  db.from("customer_order_feedback").select("id,order_id,reviewer_name,rating,comment,allow_publication,allow_name_publication,created_at").order("created_at",{ascending:false}).limit(200),
  db.from("fiscal_analysis_feedback").select("id,request_id,reviewer_name,rating,comment,allow_publication,allow_name_publication,created_at").order("created_at",{ascending:false}).limit(200),
  db.from("public_testimonial_feedback").select("id,reviewer_name,rating,comment,allow_publication,allow_name_publication,created_at,contact_email,newsletter_consented_at").order("created_at",{ascending:false}).limit(200),
  db.from("testimonial_settings").select("show_home,show_product_pages,show_invite").eq("id",1).maybeSingle()
 ]);
 const orderIds=(orderResult.data??[]).map(r=>r.order_id);
 const requestIds=(fiscalResult.data??[]).map(r=>r.request_id);
 const [orders,analyses,orderPublications,fiscalPublications,publicPublications]=await Promise.all([
  orderIds.length?db.from("orders").select("id,product_id").in("id",orderIds):Promise.resolve({data:[],error:null}),
  requestIds.length?db.from("fiscal_analysis_requests").select("id,protocol").in("id",requestIds):Promise.resolve({data:[],error:null}),
  orderResult.data?.length?db.from("testimonial_publications").select("order_feedback_id,on_home,on_product,internal_only").in("order_feedback_id",orderResult.data.map(r=>r.id)):Promise.resolve({data:[],error:null}),
  fiscalResult.data?.length?db.from("testimonial_publications").select("fiscal_feedback_id,on_home,on_product,internal_only").in("fiscal_feedback_id",fiscalResult.data.map(r=>r.id)):Promise.resolve({data:[],error:null}),
  publicResult.data?.length?db.from("testimonial_publications").select("public_feedback_id,on_home,on_product,internal_only,public_product_code").in("public_feedback_id",publicResult.data.map(r=>r.id)):Promise.resolve({data:[],error:null})
 ]);
 const productIds=[...new Set((orders.data??[]).map(o=>o.product_id))];
 const products=productIds.length?await db.from("products").select("id,name,code").in("id",productIds):{data:[],error:null};
 const productMap=new Map((products.data??[]).map(p=>[p.id,p]));
 const ordersMap=new Map((orders.data??[]).map(o=>[o.id,o.product_id]));
 const protocols=new Map((analyses.data??[]).map(a=>[a.id,a.protocol??a.id.slice(0,8)]));
 const reviews:Review[]=[
  ...(orderResult.data??[]).map(r=>{const product=productMap.get(ordersMap.get(r.order_id));return {...r,source:"order" as const,productCode:product?.code??null,label:product?.name??"Produto adquirido"};}),
  ...(fiscalResult.data??[]).map(r=>({...r,source:"analysis" as const,productCode:"analise-fiscal-individual",label:"Análise Fiscal Individual · "+(protocols.get(r.request_id)??r.request_id.slice(0,8)),href:"/torre/analises-fiscais/"+r.request_id})),
  ...(publicResult.data??[]).map(r=>({...r,source:"public" as const,productCode:null,label:"Depoimento enviado pelo site"}))
 ].sort((a,b)=>b.created_at.localeCompare(a.created_at));
 const settings=settingsResult.data??disabledSettings;
 const publications=new Map<string,PublicationFlags>();
 for(const row of orderPublications.data??[]) publications.set("order:"+row.order_feedback_id,row);
 for(const row of fiscalPublications.data??[]) publications.set("analysis:"+row.fiscal_feedback_id,row);
 for(const row of publicPublications.data??[]) publications.set("public:"+row.public_feedback_id,row);
 const publicationFor=(review:Review)=>publications.get(review.source+":"+review.id)??disabledPublication;
 const filtered=reviews.filter(r=>filtro==="autorizadas"?r.allow_publication:filtro==="privadas"?!r.allow_publication:filtro==="publicadas"?publicLocations(publicationFor(r),settings,r).length>0:filtro==="internas"?publicationFor(r).internal_only:filtro==="site"?r.source==="public":true);
 const hasError=orderResult.error||fiscalResult.error||publicResult.error||orders.error||analyses.error||products.error;
 const publicationError=settingsResult.error||!settingsResult.data||orderPublications.error||fiscalPublications.error||publicPublications.error;
 return <main className={css.page}>
  <header className={css.header}><div><h1 className={css.title}>Avaliações e depoimentos</h1>
   <p className={css.subtitle}>Opiniões recebidas na Área do Cliente e no formulário público do site. A divulgação depende de consentimento e revisão editorial.</p></div></header>
  {hasError&&<p className={css.error} role="alert">Algumas avaliações não puderam ser consultadas. Verifique a migração do banco de dados.</p>}
  {publicacao&&<p className={publicacao==="erro"||publicacao==="invalida"?css.error:styles.success} role="status">{publicacao==="configurada"?"Configurações do site salvas.":publicacao==="salva"?"Seleção de publicação salva.":publicacao==="invalida"?"Não foi possível publicar: confira a autorização e o produto.":"Não foi possível salvar. Tente novamente."}</p>}
  <section className={styles.card} aria-labelledby="publicacao-site">
   <div className={styles.configHead}><div><h2 id="publicacao-site">Divulgação no site principal</h2><p>Controle a exibição de depoimentos e o convite para avaliação. Uma seção sem depoimentos aprovados não aparece no site.</p></div><a className={css.link} href="https://dianavoltolini.com.br/#depoimentos" target="_blank" rel="noreferrer">Visitar site →</a></div>
   {publicationError?<p className={css.error} role="alert">Configuração indisponível. Verifique a migração de divulgação antes de habilitar.</p>:<form action={saveTestimonialSettings} className={styles.configForm}>
    <label><input type="checkbox" name="show_home" defaultChecked={settings.show_home}/> Exibir depoimentos selecionados na página inicial</label>
    <label><input type="checkbox" name="show_product_pages" defaultChecked={settings.show_product_pages}/> Exibir depoimentos nas páginas dos produtos</label>
    <label><input type="checkbox" name="show_invite" defaultChecked={settings.show_invite}/> Habilitar formulário público e convite “Deixe sua avaliação” no site</label>
    <button className={css.button} type="submit">Salvar configurações</button>
   </form>}
  </section>
  <nav className={styles.filters} aria-label="Filtrar avaliações">
   {[["","Todas"],["autorizadas","Divulgação autorizada"],["site","Recebidas pelo site"],["publicadas","No site"],["privadas","Privadas"],["internas","Internas/teste"]].map(([value,label])=><Link key={value} className={(filtro??"")===value?styles.active:css.secondary} href={value?"/torre/avaliacoes?filtro="+value:"/torre/avaliacoes"}>{label}</Link>)}
  </nav>
  <p className={css.note}>Exibindo {filtered.length} {filtered.length===1?"avaliação recente":"avaliações recentes"}.</p>
  <div className={styles.list}>
   {!filtered.length&&<p className={css.note}>Nenhuma avaliação encontrada.</p>}
   {filtered.map(review=>{const flags=publicationFor(review);const locations=publicLocations(flags,settings,review);const allowed=mayPublish(review);const hasProductPage=review.source==="public"||PUBLIC_PRODUCT_CODES.some(code=>code===review.productCode?.toLowerCase());return <article className={styles.card} key={review.source+":"+review.id}>
    <header className={styles.head}><div><h2>{review.label}</h2><p>{review.reviewer_name??"Nome não informado (avaliação anterior)"} · {date(review.created_at)}</p></div>
     <span className={styles.stars} aria-label={review.rating+" de 5 estrelas"}>{Array.from({length:5},(_,i)=><span aria-hidden="true" key={i}>{i<review.rating?"★":"☆"}</span>)}</span>
    </header>
    {review.source==="public"&&<p className={styles.external}><strong>Recebida pelo site · experiência declarada, compra não verificada</strong>{review.contact_email&&<span>E-mail (privado): {review.contact_email}</span>}{review.newsletter_consented_at&&<span>Solicitou inscrição na newsletter em {date(review.newsletter_consented_at)}.</span>}</p>}
    <p className={styles.comment}>{review.comment}</p>
    <footer className={styles.footer}><span className={review.allow_publication?styles.authorized:styles.private}>{consentLabel(review)}</span>{review.href&&<Link className={css.link} href={review.href}>Ver atendimento →</Link>}</footer>
    {!publicationError&&<form action={saveTestimonialPublication} className={styles.reviewPublication}>
     <input type="hidden" name="id" value={review.id}/><input type="hidden" name="source" value={review.source}/>
     <div className={styles.publicationStatus}><strong>Divulgação</strong><span className={locations.length?styles.authorized:styles.private}>{flags.internal_only?"Interna / teste":locations.length?"Habilitada: "+locations.join(" · "):flags.on_home||flags.on_product?"Selecionada · exibição suspensa":"Não publicada"}</span></div>
     {allowed&&<>{review.source==="public"&&<label className={styles.association}>Vincular a um produto (opcional)<select name="public_product_code" defaultValue={flags.public_product_code??""}><option value="">Sem produto específico</option>{PUBLIC_PRODUCT_CODES.map(code=><option value={code} key={code}>{PUBLIC_PRODUCT_LABELS[code]}</option>)}</select></label>}<label><input type="checkbox" name="on_home" defaultChecked={flags.on_home}/> Selecionar para página inicial</label>
      {hasProductPage&&<label><input type="checkbox" name="on_product" defaultChecked={flags.on_product}/> Selecionar para página do produto</label>}</>}
     {!allowed&&<p className={css.note}>Sem autorização válida para divulgação.</p>}
     <label><input type="checkbox" name="internal_only" defaultChecked={flags.internal_only}/> Apenas registro interno / avaliação de teste</label>
     {flags.internal_only&&<p className={css.note}>Desmarque o registro interno e selecione os locais apenas se for uma avaliação real elegível.</p>}
     <button type="submit" className={css.secondary}>Salvar seleção</button>
    </form>}
   </article>})}
  </div>
 </main>;
}
