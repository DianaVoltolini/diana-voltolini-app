// app/torre/comercio-v2/produtos/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import MaterialCard,{Pencil,type MaterialSummary} from "./material-card";
import styles from "./products.module.css";
import {getEncounterSchedules} from "@/lib/encounters/schedules";
import {saveEncounterAccessLink,saveEncounterSchedule} from "./actions";
import css from "../commercial.module.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Produtos | Área Comercial" };
type Query = { salvo?: string; erro?: string; excluido?: string; linkSalvo?: string; agendaSalva?: string; tipo?: string };
type Product = { id:string; code:string; name:string; product_type:string; pricing_mode:string; created_at:string; sales_product_id:string|null;student_delivery_active:boolean };
type Assignment = { product_id:string; material_id:string; release_mode:string; release_date:string|null };

const types: Record<string, string> = { ebook: "E-book", online_event: "Encontro online", course: "Curso", service: "Serviço", other: "Outro" };
const errors:Record<string,string> = {
  agenda_encontro:"Informe data e horários válidos (término após o início).",
  salvar_agenda_encontro:"Não foi possível salvar a agenda. Confira se a migração do banco foi aplicada.",
  link_encontro:"Informe um link válido do Google Meet ou Google Agenda.",
  salvar_link_encontro:"Não foi possível salvar o link do encontro.",
  validacao:"Confira os campos obrigatórios.", url:"Informe uma URL HTTPS válida.",
  duplicado:"Este código já está cadastrado.",codigo:"O código não pode ser alterado.",
  salvar:"Não foi possível salvar.", indisponivel:"Produto não encontrado.",
  exclusao_confirmacao:"Confirme a exclusão antes de continuar.",
  exclusao_indisponivel:"Produto não encontrado ou não é rascunho.",
  exclusao_consulta:"Não foi possível conferir os vínculos do produto. Exclusão cancelada.",
  exclusao_vinculos:"Este produto possui materiais, ofertas, páginas ou vínculos de vendas e não pode ser excluído.",
  exclusao_falhou:"Não foi possível excluir o produto.",
};
export default async function ProductsV2({ searchParams }:{ searchParams:Promise<Query> }){
  await requireAdmin();
  const q=await searchParams,db=getSupabaseAdmin();
  const [p,a,m,e,sales,encounters,links]=await Promise.all([
    db.from("commerce_v2_products").select("id,code,name,product_type,pricing_mode,created_at,sales_product_id,student_delivery_active").order("created_at",{ascending:false}).limit(500),
    db.from("commerce_v2_product_materials").select("product_id,material_id,release_mode,release_date").limit(5000),
    db.from("commerce_v2_materials").select("id,title,category,original_filename,is_archived,available_to_student").limit(5000),
    db.from("commerce_v2_material_product_eligibility").select("product_id,material_id").limit(5000),
    db.from("products").select("id,bling_product_id").limit(500),
    db.from("commerce_v2_products").select("id:sales_product_id,code,name").eq("product_type","online_event").not("sales_product_id","is",null).order("name").limit(500),
    db.from("encounter_access_links").select("product_id,url").limit(500),
  ]);
  const products=(p.data??[]) as Product[],assignments=(a.data??[]) as Assignment[];
  const filtered = products.filter(product => q.tipo === "servicos" ? product.product_type === "service" :
    q.tipo === "produtos" ? product.product_type !== "service" : true);
  const linksByProduct = new Map((links.data ?? []).map(link => [link.product_id, link.url]));
  const schedules=await getEncounterSchedules(encounters.data??[]);
  const salesById=new Map((sales.data??[]).map(row=>[row.id,row]));
  const names=new Map(((m.data??[]) as MaterialSummary[]).map(x=>[x.id,x]));
  return <main className={css.page}>
    <header className={css.header}>
      <div><p className={css.eyebrow}>TORRE · ÁREA COMERCIAL</p>
      <h1 className={css.title}>Meus Produtos</h1>
      <p className={css.subtitle}>Consulte seus produtos, materiais selecionados e datas de liberação.</p></div>
      <Link className={css.button} href="/torre/comercio-v2/produtos/novo">+ Cadastrar Produto</Link>
    </header>
    {q.salvo==="1"&&<p className={css.message}>Produto salvo.</p>}
    {q.excluido==="1"&&<p role="status" className={css.message}>Produto excluído.</p>}
    {q.erro&&<p className={css.error}>{errors[q.erro]??"Não foi possível salvar."}</p>}
    {(p.error||a.error||m.error||e.error||sales.error)?<p className={css.error}>Não foi possível consultar o catálogo ou as entregas. Nenhum dado foi alterado.</p>:
    <section className={css.section}>
      <nav className={css.actions} aria-label="Filtrar catálogo">
        {[["", "Todos"], ["produtos", "Produtos"], ["servicos", "Serviços"]].map(([value, label]) => {
          const active = (q.tipo ?? "") === value;
          return <Link key={value} className={active ? css.button : css.secondary} aria-current={active ? "page" : undefined}
            href={value ? "?tipo=" + value : "/torre/comercio-v2/produtos"}>{label}</Link>;
        })}
      </nav>
      <h2>Cadastros ({filtered.length})</h2>
      <div className={styles.catalog}>{filtered.map(product=>{
          const isService=product.product_type==="service";
          const included=assignments.filter(x=>x.product_id===product.id);
          const schedules=new Map(included.map(x=>[x.material_id,x]));
          const eligible=(e.data??[]).filter(x=>x.product_id===product.id);
          const selectedIds=[...new Set([...eligible.map(x=>x.material_id),...included.map(x=>x.material_id)])];
          const editHref="/torre/comercio-v2/produtos/novo?editar="+encodeURIComponent(product.id);
          const deliveryHref="/torre/comercio-v2/produtos/materiais?produto="+encodeURIComponent(product.id);
          const blingId=product.sales_product_id?salesById.get(product.sales_product_id)?.bling_product_id:null;
          return <article className={styles.product} key={product.id}>
            <header className={styles.productHeader}>
              <div><span className={styles.meta}>{types[product.product_type]??product.product_type}</span><h3>{product.name}</h3></div>
              <Link className={css.actionIcon} href={editHref} title={"Editar "+product.name} aria-label={"Editar "+product.name}><Pencil/></Link>
            </header>
            <p className={css.note}><strong>Código Produto Bling:</strong> {product.code} · <strong>ID do produto no Bling:</strong> {blingId??"Não vinculado"} · {product.pricing_mode==="individual"?"Proposta individual":"Preço no cadastro"}</p>
            {isService?<p className={css.note}>Atendimento próprio</p>:<>
              <p className={styles.productMaterials}>Materiais selecionados ({selectedIds.length}) · Entrega {product.student_delivery_active?"ativa":"desativada"}</p>
              {selectedIds.length?<div className={styles.materialGrid}>{selectedIds.map(id=><MaterialCard key={id} material={names.get(id)} schedule={schedules.get(id)}>
                <Link href={deliveryHref+"&editarMaterial="+id+"#material-"+id} className={css.actionIcon} title="Editar liberação" aria-label={"Editar liberação de "+(names.get(id)?.title??"material")}><Pencil/></Link>
              </MaterialCard>)}</div>:<p className={css.note}>Nenhum material selecionado.</p>}
            </>}
            <div className={styles.productLinks}>
              {!isService&&<Link className={css.secondary} href={editHref+"#materiais"}>Alterar seleção</Link>}
              {!isService&&<Link className={css.secondary} href={deliveryHref}>Configurar entregas</Link>}
              {product.product_type==="online_event"&&<Link href="#links-encontros" className={css.secondary}>Agenda e links</Link>}
              <Link className={css.secondary} href={"/torre/comercio-v2/produtos/excluir?produto="+encodeURIComponent(product.id)}>Excluir</Link>
            </div>
          </article>;
        })}{!filtered.length&&<p>Nenhum cadastro nesta seleção.</p>}</div>
      </section>}
    <section className={css.section} id="links-encontros">
      <h2>Agenda e links dos encontros online</h2>
      <p className={css.note}>Cadastre a data e o horário de cada encontro. O prazo contratado de acesso aos materiais começa na data do evento, e a liberação antecipada continua conforme a programação.</p>
      {q.agendaSalva==="1"&&<p role="status" className={css.message}>Agenda atualizada.</p>}
      <p className={css.note}>Cole o link do Google Meet ou do Google Agenda. Deixe o campo vazio e salve para retirar o acesso.</p>
      {q.linkSalvo==="1" && <p role="status" className={css.message}>Link do encontro atualizado.</p>}
      {encounters.error || links.error ? <p role="alert" className={css.error}>Não foi possível consultar os links dos encontros.</p> :
        (encounters.data ?? []).map(event => <div key={event.id}>
          <h3>{event.name} ({event.code})</h3>
          <form action={saveEncounterSchedule} className={css.form}>
            <input type="hidden" name="product_id" value={event.id}/>
            <label htmlFor={`date-${event.id}`}>Data do encontro</label>
            <input id={`date-${event.id}`} name="event_date" type="date" required defaultValue={schedules.get(event.id)?.event_date??""}/>
            <label htmlFor={`start-${event.id}`}>Início (Brasília)</label>
            <input id={`start-${event.id}`} name="starts_at" type="time" required defaultValue={schedules.get(event.id)?.starts_at.slice(0,5)??""}/>
            <label htmlFor={`end-${event.id}`}>Término (Brasília)</label>
            <input id={`end-${event.id}`} name="ends_at" type="time" required defaultValue={schedules.get(event.id)?.ends_at.slice(0,5)??""}/>
            <button type="submit" className={css.button}>Salvar agenda</button>
          </form>
          <form action={saveEncounterAccessLink} className={css.form}>
          <input type="hidden" name="product_id" value={event.id} />
          <label htmlFor={`link-${event.id}`}>Link de participação</label>
          <input id={`link-${event.id}`} name="encounter_url" type="url" maxLength={500}
            defaultValue={linksByProduct.get(event.id) ?? ""} />
          <button type="submit" className={css.button}>Salvar link da aula</button>
        </form></div>)}
      {!encounters.error && !encounters.data?.length && <p>Nenhum encontro cadastrado para venda.</p>}
    </section>
  </main>;
}
