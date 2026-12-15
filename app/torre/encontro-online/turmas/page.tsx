import type {Metadata} from "next";
import Link from "next/link";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {getEncounterSchedules} from "@/lib/encounters/schedules";
import {encounterHours} from "@/lib/encounters/access";
import {brasiliaCivilDay} from "@/lib/commerce-v2/student-delivery";
import {saveEncounterAccessLink,saveEncounterSchedule} from "../../comercio-v2/produtos/actions";
import {Pencil} from "../../comercio-v2/produtos/material-card";
import css from "../../comercio-v2/commercial.module.css";
import styles from "../../comercio-v2/produtos/products.module.css";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Turmas de Encontro Online | Torre"};
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
const errors:Record<string,string>={
 agenda_encontro:"Informe data e horários válidos (término após o início).",
 salvar_agenda_encontro:"Não foi possível salvar a agenda. Confira o cadastro.",
 link_encontro:"Informe um link válido do Google Meet ou Google Agenda.",
 salvar_link_encontro:"Não foi possível salvar o link do encontro."
};
export default async function Turmas({searchParams}:{searchParams:Promise<{agendaSalva?:string;linkSalvo?:string;erro?:string}>}){
 await requireAdmin();
 const q=await searchParams,db=getSupabaseAdmin();
 const products=await db.from("commerce_v2_products").select("id,code,name,sales_product_id,access_days,student_delivery_active").eq("product_type","online_event").order("created_at",{ascending:false}).limit(500);
 const catalog=products.data??[];
 const ids=catalog.map(p=>p.id);
 const salesIds=catalog.flatMap(p=>p.sales_product_id?[p.sales_product_id]:[]);
 const [sales,offers,links,schedules]=await Promise.all([
   salesIds.length?db.from("products").select("id,code,active,checkout_enabled").in("id",salesIds):Promise.resolve({data:[],error:null}),
   ids.length?db.from("commerce_v2_offers").select("product_id,regular_price_cents,promotional_price_cents,promo_starts_on,promo_ends_on").in("product_id",ids):Promise.resolve({data:[],error:null}),
   salesIds.length?db.from("encounter_access_links").select("product_id,url").in("product_id",salesIds):Promise.resolve({data:[],error:null}),
   getEncounterSchedules(catalog.flatMap(p=>p.sales_product_id?[{id:p.sales_product_id,code:p.code}]:[])).catch(()=>null)
 ]);
 const saleById=new Map((sales.data??[]).map(s=>[s.id,s]));
 const linkById=new Map((links.data??[]).map(l=>[l.product_id,l.url]));
 const today=brasiliaCivilDay();
 return <main className={css.page}>
  <header className={css.header}><div><p className={css.eyebrow}>TORRE · ENCONTRO ONLINE</p><h1 className={css.title}>Turmas de encontros</h1><p className={css.subtitle}>Cadastre cada edição com código próprio, agenda, preço e materiais.</p></div>
    <div className={css.actions}><Link className={css.secondary} href="/torre/encontro-online">Voltar aos encontros</Link><Link href="/torre/comercio-v2/produtos/novo?turma=1" className={css.button}>+ Cadastrar turma</Link></div>
  </header>
  <p className={css.banner}>A agenda e os materiais são independentes por turma. Para uma nova edição, crie um novo cadastro e código; não altere os dados de uma turma anterior para reaproveitá-la. A página pública ainda precisa ser integrada à seleção de novas turmas.</p>
  {q.agendaSalva==="1"&&<p className={css.message} role="status">Agenda atualizada.</p>}
  {q.linkSalvo==="1"&&<p className={css.message} role="status">Link atualizado.</p>}
  {q.erro&&<p className={css.error} role="alert">{errors[q.erro]??"Não foi possível salvar."}</p>}
  {(products.error||sales.error||offers.error||links.error||!schedules)?<p className={css.error} role="alert">Não foi possível consultar todas as informações das turmas.</p>:
   <div className={styles.catalog}>{catalog.map(p=>{
     const sale=p.sales_product_id?saleById.get(p.sales_product_id):undefined;
     const schedule=p.sales_product_id?schedules.get(p.sales_product_id):undefined;
     const price=(offers.data??[]).filter(o=>o.product_id===p.id);
     const date=schedule?new Date(schedule.event_date+"T12:00:00Z"):null;
     const edit="/torre/comercio-v2/produtos/novo?editar="+encodeURIComponent(p.id);
     return <article className={styles.product} key={p.id} id={"turma-"+p.id}>
      <div className={styles.productHeader}>
       <div className={styles.turmaInfo}>
        {schedule&&date&&<div className={styles.calendar} aria-label={schedule.event_date}><span>{new Intl.DateTimeFormat("pt-BR",{month:"long",timeZone:"America/Sao_Paulo"}).format(date)}</span><strong>{schedule.event_date.slice(8)}</strong><span>{schedule.event_date.slice(0,4)}</span></div>}
        <div><span className={styles.meta}>{p.code} · {!sale?"Rascunho":schedule&&schedule.event_date<today?"Data passada":sale.active&&sale.checkout_enabled?"Checkout habilitado":"Vendas desabilitadas"}</span><h3>{p.name}</h3><p className={css.note}>{schedule?encounterHours(schedule)+" · Horário de Brasília":"Agenda pendente"}</p><p className={css.note}>{price.length===1?money(price[0].regular_price_cents)+(price[0].promotional_price_cents!=null?" · Promoção "+money(price[0].promotional_price_cents)+" ("+price[0].promo_starts_on?.split("-").reverse().join("/")+" a "+price[0].promo_ends_on?.split("-").reverse().join("/")+")":""):"Preço não definido ou múltiplas ofertas"} · {p.access_days===0?"Sem expiração":p.access_days==null?"Prazo pendente":p.access_days+" dias de acesso"}</p></div>
       </div>
       <Link className={css.actionIcon} href={edit} title="Editar produto e preço" aria-label={"Editar "+p.name}><Pencil/></Link>
      </div>
      {sale?<details>
        <summary>Editar agenda e link de participação</summary>
        <p className={css.note}>Altere apenas para corrigir ou remarcar esta turma. A data controla o prazo de acesso e os lembretes dos inscritos.</p>
        <form className={css.form} action={saveEncounterSchedule}>
          <input type="hidden" name="product_id" value={sale.id}/>
          <div className={styles.editorIdentity}>
           <label>Data do encontro<input name="event_date" type="date" required defaultValue={schedule?.event_date??""}/></label>
           <label>Início (Brasília)<input name="starts_at" type="time" required defaultValue={schedule?.starts_at.slice(0,5)??""}/></label>
           <label>Término (Brasília)<input name="ends_at" type="time" required defaultValue={schedule?.ends_at.slice(0,5)??""}/></label>
          </div>
          <div><button type="submit">Salvar agenda</button></div>
        </form>
        <form className={css.form} action={saveEncounterAccessLink}>
          <input type="hidden" name="product_id" value={sale.id}/>
          <label>Link do Google Meet ou Google Agenda<input name="encounter_url" type="url" maxLength={500} defaultValue={linkById.get(sale.id)??""}/></label>
          <div><button type="submit">Salvar link</button></div>
          <p className={css.note}>Deixe vazio para retirar o acesso.</p>
        </form>
      </details>:<p className={css.note}>Vincule o ID Bling no cadastro para programar a agenda, sem habilitar pagamentos.</p>}
      <div className={styles.productLinks}><Link className={css.secondary} href={edit}>Editar produto e preço</Link><Link className={css.secondary} href={"/torre/comercio-v2/produtos/materiais?produto="+p.id}>Materiais e liberações</Link>{sale&&<Link className={css.secondary} href={"/torre/encontro-online?turma="+sale.id}>Ver inscrições</Link>}</div>
     </article>;
   })}{!catalog.length&&<p>Nenhuma turma cadastrada.</p>}</div>}
 </main>;
}
