// app/torre/comercio-v2/produtos/novo/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { saveCommerceV2Product, saveProductMaterial } from "../actions";
import css from "../../commercial.module.css";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Cadastrar Produto | Área Comercial"};
type Offer = { id:string; version:number; regular_price_cents:number; promotional_price_cents:number|null; promo_starts_on:string|null; promo_ends_on:string|null };
type PriceRevision = { id:number; version:number; regular_price_cents:number; promotional_price_cents:number|null; promo_starts_on:string|null; promo_ends_on:string|null; saved_at:string };
const priceText=(cents:number|null|undefined)=>cents==null?"":(cents/100).toFixed(2).replace(".",",");
const types: Record<string, string> = { ebook: "E-book", online_event: "Encontro online", course: "Curso", service: "Serviço", other: "Outro" };
const messages: Record<string,string> = {
  validacao: "Verifique os campos obrigatórios e o tamanho dos textos.",
  url: "O link da página deve usar HTTPS. Verifique o endereço informado.",
  codigo: "Código inválido.",
  codigo_vinculado: "Este produto já está vinculado às vendas ou entregas. Não é seguro alterar seu código.",
  codigo_consulta: "Não foi possível conferir os vínculos do código. Nenhuma alteração foi realizada.",
  indisponivel: "Não foi possível localizar este produto para edição.",
  salvar: "Não foi possível salvar as alterações. Tente novamente.",
  servico_materiais: "Desvincule os materiais e desative a entrega antes de alterar o tipo para Serviço.",
  duplicado: "Já existe um produto cadastrado com esse código.",
  preco: "O produto foi salvo, mas não foi possível salvar os preços. Reabra o produto e tente novamente.",
};
export default async function ProductEditor({searchParams}:{searchParams:Promise<{editar?:string;erro?:string;novo?:string;materiais?:string}>}){
  await requireAdmin();
  const q=await searchParams,db=getSupabaseAdmin();
  const result=q.editar?await db.from("commerce_v2_products")
    .select("id,code,name,product_type,description,delivery_description,sales_page_url")
    .eq("id",q.editar).maybeSingle():null;
  const product=result?.data;
  const offerResult=product?await db.from("commerce_v2_offers").select("id,version,regular_price_cents,promotional_price_cents,promo_starts_on,promo_ends_on").eq("product_id",product.id).limit(2):null;
  const offer=((offerResult?.data??[]) as Offer[])[0]??null;
  const historyResult=offer?await db.from("commerce_v2_offer_revisions").select("id,version,regular_price_cents,promotional_price_cents,promo_starts_on,promo_ends_on,saved_at").eq("offer_id",offer.id).order("version",{ascending:false}).limit(20):null;
  const history=(historyResult?.data??[]) as PriceRevision[];
  const acceptsMaterials = product && product.product_type !== "service";
  const materialData = acceptsMaterials ? await Promise.all([
    db.from("commerce_v2_materials").select("id,title,is_archived,available_to_student").order("title").limit(500),
    db.from("commerce_v2_material_product_eligibility").select("material_id").eq("product_id", product.id),
    db.from("commerce_v2_product_materials").select("material_id,release_mode,release_date").eq("product_id", product.id),
  ]) : null;
  const [catalog, links, schedules] = materialData ?? [];
  const linkedIds = new Set(links?.data?.map(link => link.material_id));
  const scheduleByMaterial = new Map(schedules?.data?.map(row => [row.material_id, row]));
  const linked = (catalog?.data ?? []).filter(material => linkedIds.has(material.id));
  const available = (catalog?.data ?? []).filter(material => !material.is_archived && !linkedIds.has(material.id));

  return <main className={css.page}>
    <header className={css.header}><div><p className={css.eyebrow}>TORRE · BIBLIOTECA · MEUS PRODUTOS</p>
      <h1 className={css.title}>{product?"Editar produto":"Cadastrar Produto"}</h1>
      <p className={css.subtitle}>Organize os dados, preços e materiais do produto em um só cadastro.</p>
    </div><Link className={css.secondary} href="/torre/comercio-v2/produtos">Voltar a Meus Produtos</Link></header>
    {q.erro&&<p role="alert" className={css.error}>{messages[q.erro]??"Não foi possível salvar o produto."}</p>}
    {result?.error&&<p role="alert" className={css.error}>Falha ao consultar o produto. Nenhuma alteração foi realizada.</p>}
    {q.editar&&!product&&!result?.error&&<p className={css.error}>Produto não encontrado. Nenhuma alteração foi realizada.</p>}
    {(!q.editar||product)&&<section className={css.section}>
      <form action={saveCommerceV2Product} className={`${css.form} ${css.formWide}`}>
        <input type="hidden" name="id" value={product?.id??""}/>
        <div className={css.formRowTriple}>
          <label>Tipo de produto<select name="product_type" defaultValue={product?.product_type??"online_event"}>
            {Object.entries(types).map(([key,label])=><option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Código interno<input name="code" required maxLength={60} minLength={3} pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,59}" placeholder="EX: ENC-RT-2027-001" defaultValue={product?.code??""}/></label>
          <label>Nome do produto<input name="name" required minLength={3} maxLength={180} placeholder="Nome do produto" defaultValue={product?.name??""}/></label>
        </div>
        <label>Descrição<textarea name="description" rows={5} maxLength={8000} defaultValue={product?.description??""}/></label>
        <label>Descrição da entrega<textarea name="delivery_description" rows={3} maxLength={4000} defaultValue={product?.delivery_description??""}/></label>
        <h2>Preços e ofertas</h2>
        <div className={css.formRowBalanced}>
          <label>Preço normal (R$)<input name="regular_price" inputMode="decimal" placeholder="0,00" defaultValue={priceText(offer?.regular_price_cents)}/></label>
          <label>Preço promocional (R$)<input name="promotional_price" inputMode="decimal" placeholder="0,00" defaultValue={priceText(offer?.promotional_price_cents)}/></label>
        </div>
        <div className={css.formRowBalanced}>
          <label>Início da promoção<input type="date" name="promo_starts_on" defaultValue={offer?.promo_starts_on??""}/></label>
          <label>Fim da promoção<input type="date" name="promo_ends_on" defaultValue={offer?.promo_ends_on??""}/></label>
        </div>
        <p className={css.note}>Os preços e as datas ficam no cadastro do produto. Quando o produto já estiver conectado às vendas, o preço vigente será usado na página pública e no checkout. Para um produto sem preço cadastrado, deixe todos os campos vazios.</p>
        {offerResult?.error&&<p role="alert" className={css.error}>Não foi possível consultar o preço cadastrado.</p>}
        {offerResult?.data&&offerResult.data.length>1&&<p role="alert" className={css.error}>Há mais de um preço vinculado a este produto. O cadastro precisa ser revisado antes de alterar valores.</p>}

        <label>Link da página (referência)<input name="sales_page_url" type="url" maxLength={500} placeholder="https://..." defaultValue={product?.sales_page_url??""}/></label>
        <p className={css.note}>O código pode ser alterado enquanto não houver vínculo com o catálogo de vendas. O cadastro não ativa entregas nem habilita o checkout automaticamente.</p>
        <div className={css.actions}><button type="submit">Salvar produto</button><Link className={css.secondary} href="/torre/comercio-v2/produtos">Cancelar</Link></div>
      </form>
      {offer&&<section className={css.section}><h2>Histórico de preços</h2>
        {historyResult?.error?<p className={css.error}>Não foi possível consultar o histórico.</p>:
          <ol>{history.map(row=><li key={row.id}>Versão {row.version} · {new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"}).format(new Date(row.saved_at))} · Normal {new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(row.regular_price_cents/100)} · Promoção {row.promotional_price_cents===null?"—":new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(row.promotional_price_cents/100)}{row.promo_starts_on&&row.promo_ends_on? ` · ${row.promo_starts_on.split("-").reverse().join("/")} a ${row.promo_ends_on.split("-").reverse().join("/")}`:""}</li>)}</ol>}
      </section>}
    </section>}
    {q.novo === "1" && !acceptsMaterials && <p className={css.message} role="status">Serviço salvo.</p>}
    {acceptsMaterials && <section className={css.section} id="materiais">
      <h2>Materiais relacionados</h2>
      <p className={css.note}>Os vínculos salvos aqui também aparecem em Meus Materiais. Para liberar os arquivos aos compradores, configure as entregas.</p>
      {q.novo === "1" && <p className={css.message} role="status">Produto salvo. Você já pode adicionar materiais.</p>}
      {q.materiais === "salvo" && <p className={css.message} role="status">Vínculo atualizado.</p>}
      {q.materiais === "erro" && <p className={css.error} role="alert">Não foi possível atualizar o vínculo. Confira o material e tente novamente.</p>}
      {catalog?.error || links?.error || schedules?.error ? <p className={css.error} role="alert">Não foi possível consultar os materiais.</p> : <>
        {available.length > 0 && <form action={saveProductMaterial} className={css.form}>
          <input type="hidden" name="product_id" value={product.id}/>
          <input type="hidden" name="operation" value="add"/>
          <label>Escolher material<select name="material_id" defaultValue="" required>
            <option value="" disabled>Selecione um material</option>
            {available.map(material => <option key={material.id} value={material.id}>{material.title}</option>)}
          </select></label>
          <div><button type="submit">Vincular material</button></div>
        </form>}
        {linked.length > 0 ? <div className={css.tableScroll}><table className={css.table}>
          <thead><tr><th>Material</th><th>Liberação</th><th>Ação</th></tr></thead>
          <tbody>{linked.map(material => {
            const scheduled = scheduleByMaterial.get(material.id);
            const release = scheduled?.release_mode === "after_payment" ? "Após pagamento confirmado" :
              scheduled?.release_date ? "A partir de " + scheduled.release_date.split("-").reverse().join("/") : "Sem programação";
            return <tr key={material.id}>
              <td>{material.title}</td>
              <td>{material.is_archived ? "Arquivado" : !material.available_to_student ? "Indisponível para aluno" : release}</td>
              <td><form action={saveProductMaterial}>
                <input type="hidden" name="product_id" value={product.id}/>
                <input type="hidden" name="material_id" value={material.id}/>
                <input type="hidden" name="operation" value="remove"/>
                <button className={css.secondary} type="submit" aria-label={`Desvincular ${material.title}`}>Desvincular</button>
              </form></td>
            </tr>;
          })}</tbody>
        </table></div> : <p className={css.note}>Nenhum material vinculado.</p>}
        <p className={css.note}>Desvincular um material também retira a programação dele neste produto.</p>
        <Link className={css.secondary} href={`/torre/comercio-v2/produtos/materiais?produto=${product.id}`}>Configurar entregas</Link>
      </>}
    </section>}
  </main>;
}
