// app/torre/comercio-v2/produtos/novo/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { saveCommerceV2Product, prepareCommerceSale, saveCommerceBlingId, setCommerceCheckout } from "../actions";
import css from "../../commercial.module.css";
import PricingModeFields from "./PricingModeFields";
import MoneyInput from "./MoneyInput";
import MaterialCard,{Pencil} from "../material-card";
import styles from "../products.module.css";
import EncounterClasses from "../turmas/EncounterClasses";
import EncounterConfiguration from "../encounter-configuration";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Cadastrar Produto | Área Comercial"};
const types: Record<string, string> = { ebook: "E-book", online_event: "Encontro online", course: "Curso", service: "Serviço", other: "Outro" };
const messages: Record<string,string> = {
  agenda_encontro:"Informe data e horários válidos (término após o início).",
  salvar_agenda_encontro:"Não foi possível salvar a agenda.",
  link_encontro:"Informe um link válido do Google Meet ou Google Agenda.",
  salvar_link_encontro:"Não foi possível salvar o link do encontro.",
  turma_configuracao:"A programação anterior já está preservada. Consulte as turmas do encontro.",
  prazo_acesso: "Informe um prazo inteiro entre 0 e 36500 dias.",
  validacao: "Verifique os campos obrigatórios e o tamanho dos textos.",
  url: "O link da página deve usar HTTPS. Verifique o endereço informado.",
  codigo: "Código inválido.",
  codigo_vinculado: "Este produto já está vinculado às vendas ou entregas. Não é seguro alterar seu código.",
  codigo_consulta: "Não foi possível conferir os vínculos do código. Nenhuma alteração foi realizada.",
  indisponivel: "Não foi possível localizar este produto para edição.",
  salvar: "Não foi possível salvar as alterações. Tente novamente.",
  servico_materiais: "Desvincule os materiais e desative a entrega antes de alterar o tipo para Serviço.",
  materiais_validacao: "Confira os materiais selecionados. Serviços não recebem materiais.",
  materiais_conflito: "Os vínculos mudaram desde que você abriu o cadastro. Confira a seleção atual.",
  materiais_salvar: "O produto foi salvo, mas nem todos os vínculos puderam ser atualizados. Confira a seleção atual.",
  preco_modo: "Escolha uma forma de precificação válida. A proposta individual é exclusiva de serviços; a Análise Fiscal Individual mantém sua proposta.",
  preco_modo_vinculado: "Este serviço já está conectado às vendas. O fluxo individual precisa ser configurado antes de mudar a forma de precificação.",
  preco_validacao: "Confira os valores e as duas datas da promoção. O valor promocional deve ser menor que o normal.",
  preco_conflito: "O preço foi alterado ou há mais de uma oferta. Confira o cadastro antes de salvar.",
  preco_salvar: "O produto foi salvo, mas o preço não pôde ser atualizado. Confira os dados atuais.",
  comercial_modo: "A preparação automática exige preço de cadastro e código com letras, números ou hífen. Serviços individuais aguardam integração de propostas.",
  comercial_preco: "Cadastre um preço normal válido antes de preparar a venda.",
  comercial_conflito: "Existe um cadastro de venda com este código. Nenhum cadastro existente foi alterado.",
  comercial_salvar: "Não foi possível concluir a preparação comercial. Confira o cadastro e tente novamente.",
  checkout_requisitos: "Confira o preço, o ID Bling e a configuração de entrega antes de liberar vendas.",
  checkout_salvar: "Não foi possível alterar a disponibilidade do checkout.",
  bling_id: "Informe um ID Bling numérico positivo válido.",
  bling_salvar: "Não foi possível atualizar o vínculo Bling. Confira o cadastro comercial.",
  duplicado: "Já existe um produto cadastrado com esse código.",
};
export default async function ProductEditor({searchParams}:{searchParams:Promise<{editar?:string;erro?:string;novo?:string;materiais?:string;comercial?:string;bling?:string;checkout?:string;turmaAberta?:string;turmaErro?:string;agendaSalva?:string;linkSalvo?:string}>}){
  await requireAdmin();
  const q=await searchParams,db=getSupabaseAdmin();
  const result=q.editar?await db.from("commerce_v2_products")
    .select("id,code,name,product_type,description,delivery_description,sales_page_url,pricing_mode,sales_product_id,access_days,student_delivery_active")
    .eq("id",q.editar).maybeSingle():null;
  const product=result?.data;
  const sale = product?.sales_product_id ? await db.from("products").select("code,active,checkout_enabled,bling_product_id").eq("id",product.sales_product_id).maybeSingle() : null;
  const canManageBling=Boolean(product&&!sale?.error&&(sale?.data||(!product.sales_product_id&&product.pricing_mode==="catalog")));
  const acceptsMaterials = !product || product.product_type !== "service";
  const materialData = acceptsMaterials ? await Promise.all([
    db.from("commerce_v2_materials").select("id,title,category,original_filename,is_archived,available_to_student").order("title").limit(500),
    product ? db.from("commerce_v2_material_product_eligibility").select("material_id").eq("product_id", product.id) : Promise.resolve({data:[],error:null}),
    product ? db.from("commerce_v2_product_materials").select("material_id,release_mode,release_date").eq("product_id", product.id) : Promise.resolve({data:[],error:null}),
  ]) : null;
  const [catalog, links, schedules] = materialData ?? [];
  const linkedIds = new Set<string>(links?.data?.map(link => link.material_id));
  const scheduleByMaterial = new Map(schedules?.data?.map(row => [row.material_id, row]));
  const selectedIds = new Set([...linkedIds,...scheduleByMaterial.keys()]);
  const materialsById = new Map((catalog?.data ?? []).map(material=>[material.id,material]));
  const choices = (catalog?.data ?? []).filter(material => !material.is_archived || linkedIds.has(material.id));
  const materialsReady = acceptsMaterials && !catalog?.error && !links?.error && !schedules?.error &&
    [...linkedIds].every(id=>choices.some(material=>material.id===id));
  const priceResult = product ? await db.from("commerce_v2_offers")
    .select("id,version,regular_price_cents,promotional_price_cents,promo_starts_on,promo_ends_on").eq("product_id",product.id).limit(2) : null;
  const priceReady = !priceResult?.error && (priceResult?.data?.length ?? 0)<=1;
  const offer = priceResult?.data?.[0];
  const priceText=(cents:number|null|undefined)=>cents==null?"":(cents/100).toFixed(2).replace(".",",");
  const history = offer && priceReady ? await db.from("commerce_v2_offer_revisions")
    .select("id,version,regular_price_cents,promotional_price_cents,saved_at").eq("offer_id",offer.id).order("version",{ascending:false}).limit(50) : null;

  return <main className={css.page}>
    <header className={css.header}><div><p className={css.eyebrow}>TORRE · ÁREA COMERCIAL · PRODUTOS</p>
      <h1 className={css.title}>{product?product.name:"Cadastrar Produto"}</h1>
      <p className={css.subtitle}>{product?"Cadastro do produto":"Organize os dados do produto e escolha os arquivos da Biblioteca que fazem parte dele."}</p>
    </div><div>{product?.product_type==="online_event"&&product.sales_product_id&&<><Link className={css.secondary} href="#links-encontros">Agenda e link</Link> <Link className={css.secondary} href="#turmas">Turmas do encontro</Link></>} <Link className={css.secondary} href="/torre/comercio-v2/produtos">Voltar aos produtos</Link></div></header>
    {q.erro&&<p role="alert" className={css.error}>{messages[q.erro]??"Não foi possível salvar o produto."}</p>}
    {result?.error&&<p role="alert" className={css.error}>Falha ao consultar o produto. Nenhuma alteração foi realizada.</p>}
    {q.editar&&!product&&!result?.error&&<p className={css.error}>Produto não encontrado. Nenhuma alteração foi realizada.</p>}
    {product?.product_type==="online_event"&&product.sales_product_id&&<EncounterClasses catalogId={product.id} salesId={product.sales_product_id} opened={q.turmaAberta==="1"} error={q.turmaErro==="1"}/>}
    {(!q.editar||product)&&<section className={css.section}>
      {canManageBling && product && <form id="bling-product-form" action={sale?.data ? saveCommerceBlingId : prepareCommerceSale}>
        <input type="hidden" name="id" value={product.id}/>
      </form>}
      {q.bling==="1" && <p role="status" className={css.message}>ID Bling salvo.</p>}
      {q.comercial==="1" && <p role="status" className={css.message}>Cadastro comercial vinculado. Nenhuma venda foi ativada.</p>}
      <form action={saveCommerceV2Product} className={`${css.form} ${css.formWide}`}>
        <input type="hidden" name="id" value={product?.id??""}/>
        <div className={styles.editorIdentity}>
          <label>Tipo de produto<select name="product_type" defaultValue={product?.product_type??"online_event"}>
            {Object.entries(types).map(([key,label])=><option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Código Produto Bling<input name="code" required maxLength={60} minLength={3} pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,59}" placeholder="EX: ENC-RT-2027-001" defaultValue={product?.code??""}/></label>
          <div>
            <label htmlFor="bling-product-id">ID do produto no Bling</label>
            {canManageBling ? <div className={styles.blingRow}>
              <input id="bling-product-id" form="bling-product-form" name="bling_product_id" inputMode="numeric" pattern="[1-9][0-9]{0,15}" maxLength={16} required defaultValue={sale?.data?.bling_product_id??""}/>
              <button type="submit" form="bling-product-form" title={sale?.data?"Salvar ID Bling":"Preparar cadastro de venda"} aria-label={sale?.data?"Salvar ID Bling":"Preparar cadastro de venda"}>{sale?.data?"Salvar":"Vincular"}</button>
            </div> : <input id="bling-product-id" value={sale?.error||product?.sales_product_id?"Consulta indisponível":product?.pricing_mode==="individual"?"Serviço por proposta":"Disponível após salvar o cadastro"} readOnly/>}
            {product && !sale?.data && !sale?.error && product.pricing_mode==="catalog" && <small className={css.note}>Salve os preços primeiro; Vincular prepara a venda sem ativar pagamentos.</small>}
            {sale?.data&&<small className={css.note}>O botão Salvar atualiza apenas o ID. Salve o produto antes de editar o vínculo.</small>}
          </div>
        </div>
        <label>Nome do produto<input name="name" required minLength={3} maxLength={180} placeholder="Nome do produto" defaultValue={product?.name??""}/></label>
        <label>Descrição<textarea name="description" rows={5} maxLength={8000} defaultValue={product?.description??""}/></label>
        <label>Prazo de acesso (dias)<input name="access_days" type="number" min={0} max={36500} step={1} defaultValue={product?.access_days??""} readOnly={product?.code==="ASSINATURA-FISCAL-001"}/><small>0 = sem expiração; vazio = não configurado. Fiscal na Prática mantém a renovação própria. Campo em preparação: ainda não altera acessos.</small></label>
        <label>Descrição da entrega<textarea name="delivery_description" rows={3} maxLength={4000} defaultValue={product?.delivery_description??""}/></label>
        <label>Link da página (referência)<input name="sales_page_url" type="url" maxLength={500} placeholder="https://..." defaultValue={product?.sales_page_url??""}/></label>
        <p className={css.note}>O código pode ser alterado enquanto não houver vínculo com o catálogo de vendas. O cadastro não ativa entregas nem habilita vendas automaticamente.</p>
        <h2>Preços e ofertas</h2>
        <PricingModeFields initialMode={product?.pricing_mode==="individual"?"individual":"catalog"}
          individualOnly={product?.code==="ANALISE-FISCAL-INDIVIDUAL"} catalogOnly={Boolean(product?.sales_product_id && product?.code!=="ANALISE-FISCAL-INDIVIDUAL")}>
        {priceReady ? <>
          <input type="hidden" name="manage_price" value="yes"/>
          <input type="hidden" name="offer_id" value={offer?.id??""}/>
          <input type="hidden" name="offer_version" value={offer?.version??1}/>
          <div className={css.formRowBalanced}>
            <label>Preço normal (R$)<MoneyInput name="regular_price" initialCents={offer?.regular_price_cents}/></label>
            <label>Preço promocional (R$) — opcional<MoneyInput name="promotional_price" initialCents={offer?.promotional_price_cents}/></label>
          </div>
          <div className={css.formRowBalanced}>
            <label>Início da promoção<input type="date" name="promo_starts_on" defaultValue={offer?.promo_starts_on??""}/></label>
            <label>Fim da promoção<input type="date" name="promo_ends_on" defaultValue={offer?.promo_ends_on??""}/></label>
          </div>
          <p className={css.note}>Para cadastrar promoção, informe o valor promocional e as duas datas. Para produtos conectados, o preço vigente será consultado pelo checkout. Não habilita vendas automaticamente.</p>
        </> : <p role="alert" className={css.error}>Não foi possível consultar uma oferta única. Os preços permanecerão inalterados.</p>}
        </PricingModeFields>
        {product && acceptsMaterials && <section id="materiais-selecionados">
          <div className={styles.productHeader}><div><h2>Materiais selecionados ({selectedIds.size})</h2><p className={css.note}>Entrega {product.student_delivery_active?"ativa":"desativada"}</p></div><Link className={css.secondary} href={`/torre/comercio-v2/produtos/materiais?produto=${product.id}`}>Configurar entregas</Link></div>
          {catalog?.error || links?.error || schedules?.error ? <p className={css.error}>Não foi possível consultar todos os materiais.</p> :
          selectedIds.size ? <div className={styles.materialGrid}>{[...selectedIds].map(id=><MaterialCard key={id} material={materialsById.get(id)} schedule={scheduleByMaterial.get(id)}>
            <Link className={css.actionIcon} href={`/torre/comercio-v2/produtos/materiais?produto=${product.id}&editarMaterial=${id}#material-${id}`} title="Editar liberação" aria-label={`Editar liberação de ${materialsById.get(id)?.title??"material"}`}><Pencil/></Link>
          </MaterialCard>)}</div> : <p className={css.note}>Nenhum material selecionado.</p>}
        </section>}
        {acceptsMaterials && <fieldset className={css.materialChoices} id="materiais">
          <legend>Quais materiais fazem parte deste produto?</legend>
          <p className={css.note}>Opcional. Marque os materiais da Biblioteca. Os vínculos serão atualizados também em Meus Materiais ao salvar. Desmarcar retira a programação de entrega deste produto.</p>
          {materialsReady ? <>
            <input type="hidden" name="manage_materials" value="yes"/>
            {[...linkedIds].map(id=><input key={id} type="hidden" name="original_material_ids" value={id}/>)}
            <details open={!product}><summary>{product?"Alterar seleção de materiais":"Selecionar materiais da Biblioteca"}</summary>
            {choices.map(material=><label key={material.id}>
              <input type="checkbox" name="eligible_material_ids" value={material.id} defaultChecked={linkedIds.has(material.id)}/>
              <span>{material.title}{material.is_archived?" (arquivado)":!material.available_to_student?" (indisponível para aluno)":""}</span>
            </label>)}
            {!choices.length && <p className={css.note}>Nenhum material disponível na Biblioteca.</p>}
            </details>
          </> : <p role="alert" className={css.error}>Não foi possível consultar todos os vínculos. Os materiais permanecerão inalterados.</p>}
        </fieldset>}
        <div className={css.actions}><button type="submit">Salvar produto</button><Link className={css.secondary} href="/torre/comercio-v2/produtos">Cancelar</Link></div>
      </form>
    </section>}
    {q.novo === "1" && <p className={css.message} role="status">Produto salvo.</p>}
    {product && <section className={css.section}>
      <h2>Preparação comercial</h2>
      {q.checkout && <p role="status" className={css.message}>{q.checkout==="on"?"Checkout habilitado.":"Novas vendas desabilitadas."}</p>}
      {sale?.error ? <p className={css.error}>Não foi possível consultar a integração comercial.</p> : sale?.data ? <>
        <p>Cadastro comercial: {sale.data.code}</p>
        <p>Checkout: {sale.data.active && sale.data.checkout_enabled && sale.data.bling_product_id ? "Habilitado" : "Ainda não liberado"}</p>
        <p className={css.note}>{product.product_type==="online_event"?"Nas novas turmas, preço e datas são definidos na abertura da turma.":"O preço vigente vem da oferta deste produto."}</p>
        <a className={css.secondary} href={"https://dianavoltolini.com.br/checkout/"+encodeURIComponent(sale.data.code)} target="_blank" rel="noopener noreferrer">Abrir checkout</a>
        {product.pricing_mode==="catalog" && <form action={setCommerceCheckout} className={css.form}>
          <input type="hidden" name="id" value={product.id}/>
          <input type="hidden" name="operation" value={sale.data.checkout_enabled?"off":"on"}/>
          {!sale.data.checkout_enabled && <label><input type="checkbox" name="confirmed" value="yes" required/> Conferi a configuração de entrega e autorizo a liberação de cobranças reais.</label>}
          <div className={css.actions}><button type="submit">{sale.data.checkout_enabled?"Desabilitar vendas":"Habilitar vendas"}</button></div>
          <p className={css.note}>Desabilitar novas vendas não altera os acessos já concedidos.</p>
        </form>}
      </> : product.pricing_mode==="catalog" ? <p className={css.note}>Informe o ID Bling nos campos superiores e clique em Vincular após salvar os preços.</p> : <p className={css.note}>Serviço por proposta individual. O fluxo de proposta deve estar integrado antes da liberação comercial.</p>}
    </section>}
    {product?.product_type==="online_event"&&product.sales_product_id&&<EncounterConfiguration salesId={product.sales_product_id} agendaSaved={q.agendaSalva==="1"} linkSaved={q.linkSalvo==="1"}/>}
    {history && <section className={css.section}><h2>Histórico de preços</h2>
      {history.error ? <p className={css.error}>Não foi possível consultar o histórico.</p> :
        <ol>{(history.data??[]).map(row=><li key={row.id}>Versão {row.version} · {new Date(row.saved_at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} · R$ {priceText(row.regular_price_cents)}{row.promotional_price_cents!==null?" · Promoção R$ "+priceText(row.promotional_price_cents):""}</li>)}</ol>}
    </section>}
    {product&&<div className={css.actions}><Link className={css.secondary} href={"/torre/comercio-v2/produtos/excluir?produto="+encodeURIComponent(product.id)}>Excluir cadastro</Link></div>}
  </main>;
}
