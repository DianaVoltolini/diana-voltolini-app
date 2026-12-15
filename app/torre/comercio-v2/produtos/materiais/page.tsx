// app/torre/comercio-v2/produtos/materiais/page.tsx
import type {Metadata} from "next";
import Link from "next/link";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {saveStudentDelivery,removeStudentDelivery,linkSalesProduct,setStudentDeliveryActive} from "./actions";
import css from "../../commercial.module.css";
import MaterialCard,{Pencil,type MaterialSummary} from "../material-card";
import styles from "../products.module.css";

export const metadata:Metadata={title:"Materiais para entrega | Produtos V2"};
export const dynamic="force-dynamic";
type Query={produto?:string;salvo?:string;removido?:string;vinculado?:string;ativado?:string;desativado?:string;erro?:string;editarMaterial?:string};
type Product={id:string;name:string;code:string;sales_product_id:string|null;student_delivery_active:boolean};
type Material=MaterialSummary & {storage_path:string|null};
type Assignment={material_id:string;release_mode:string;release_date:string|null};

export default async function DeliveryMaterials({searchParams}:{searchParams:Promise<Query>}){
  await requireAdmin();
  const query=await searchParams;
  const db=getSupabaseAdmin();
  const {data:products,error:productsError}=await db.from("commerce_v2_products")
    .select("id,name,code,sales_product_id,student_delivery_active").neq("product_type","service").order("name").limit(500);
  const catalog=(products??[]) as Product[];
  const selected=catalog.find(p=>p.id===query.produto)??null;
  const [{data:materials,error:materialsError},{data:linked,error:linkedError},
    {data:eligibilities,error:eligibilityError},{data:salesProducts,error:salesError}]=await Promise.all([
    db.from("commerce_v2_materials").select("id,title,category,original_filename,is_archived,available_to_student,storage_path")
      .order("title").limit(500),
    selected?db.from("commerce_v2_product_materials")
      .select("material_id,release_mode,release_date").eq("product_id",selected.id)
      :Promise.resolve({data:[] as Assignment[],error:null}),
    selected?db.from("commerce_v2_material_product_eligibility")
      .select("material_id").eq("product_id",selected.id)
      :Promise.resolve({data:[] as {material_id:string}[],error:null}),
    db.from("products").select("id,code,name").order("name").limit(300),
  ]);
  const allowedIds=new Set((eligibilities??[]).map(row=>row.material_id));
  const catalogMaterials=(materials??[]) as Material[];
  const eligible=catalogMaterials.filter(material=>allowedIds.has(material.id)&&!material.is_archived&&material.available_to_student&&Boolean(material.storage_path));
  const materialById=new Map(catalogMaterials.map(material=>[material.id,material]));
  const assignments=(linked??[]) as Assignment[];
  const activeMaterialIds=new Set(assignments.map(item=>item.material_id));
  const scheduledById=new Map(assignments.map(item=>[item.material_id,item]));
  const selectedIds=[...new Set([...allowedIds,...activeMaterialIds])];
  const errors=Boolean(productsError||materialsError||linkedError||eligibilityError||salesError);

  return <main className={css.page}>
    <header className={css.header}>
      <div>
        <p className={css.eyebrow}>TORRE · PRODUTOS · MATERIAIS PARA ENTREGA</p>
        <h1 className={css.title}>Materiais para entrega</h1>
        <p className={css.subtitle}>Escolha os arquivos da Biblioteca e programe sua liberação para cada produto.</p>
      </div>
      <Link className={css.secondary} href="/torre/comercio-v2/produtos">Voltar a Produtos</Link>
    </header>
    <div className={css.banner}>
      <strong>Entrega aos clientes controlada por produto</strong>
      A programação só aparece aos compradores após vincular o mesmo código do catálogo de vendas e ativar explicitamente a entrega. O checkout não é alterado.
    </div>
    {errors&&<p className={css.error} role="alert">Falha ao consultar os materiais. Verifique a migração e os cadastros.</p>}
    {query.vinculado==="1"&&<p className={css.message} role="status">Produto de vendas vinculado. A entrega permanece desativada.</p>}
    {query.ativado==="1"&&<p className={css.message} role="status">Entrega V2 ativada para este produto.</p>}
    {query.desativado==="1"&&<p className={css.message} role="status">Entrega V2 desativada para este produto.</p>}
    {query.salvo==="1"&&<p className={css.message} role="status">Programação de liberação salva.</p>}
    {query.removido==="1"&&<p className={css.message} role="status">Programação de liberação removida.</p>}
    {query.erro&&<p className={css.error} role="alert">Não foi possível salvar. Confira o produto, o arquivo e a data de liberação.</p>}
    <section className={css.section}>
      <h2>Selecionar produto</h2>
      <form method="GET" action="/torre/comercio-v2/produtos/materiais" className={css.form}>
        <label>Produto
          <select name="produto" defaultValue={selected?.id??""} required>
            <option value="" disabled>Selecione o produto</option>
            {catalog.map(p=><option value={p.id} key={p.id}>{p.code} — {p.name}</option>)}
          </select>
        </label>
        <div><button type="submit">Consultar materiais</button></div>
      </form>
    </section>
    {selected&&!errors&&<>
      <section className={css.section}>
        <div className={styles.productHeader}>
          <div><h2>{selected.name}</h2><p className={css.note}>Código Produto Bling: {selected.code} · Entrega {selected.student_delivery_active?"ativa":"desativada"}</p></div>
          <Link className={css.secondary} href={`/torre/comercio-v2/produtos/novo?editar=${selected.id}#materiais`}>Alterar seleção de materiais</Link>
        </div>
        <h3>Materiais selecionados ({selectedIds.length})</h3>
        <div className={styles.materialGrid}>{selectedIds.map(id=>{
          const material=materialById.get(id),schedule=scheduledById.get(id),canEdit=eligible.some(m=>m.id===id);
          return <div key={id} id={"material-"+id} className={styles.deliveryEditor}>
            <MaterialCard material={material} schedule={schedule}/>
            {canEdit?<details open={query.editarMaterial===id}>
              <summary><Pencil/> {schedule?"Editar liberação":"Programar liberação"}</summary>
              <form action={saveStudentDelivery} className={css.form}>
                <input type="hidden" name="productId" value={selected.id}/>
                <input type="hidden" name="materialId" value={id}/>
                <label>Quando liberar<select name="releaseMode" defaultValue={schedule?.release_mode??"after_payment"}>
                  <option value="after_payment">Após confirmação do pagamento</option>
                  <option value="scheduled">Em data programada</option>
                </select></label>
                <label>Data de liberação (para data programada)<input type="date" name="releaseDate" defaultValue={schedule?.release_date??""}/></label>
                <button type="submit">Salvar liberação</button>
              </form>
            </details>:<p className={css.note}>Confira o arquivo e a disponibilidade na Biblioteca antes de programar a liberação.</p>}
            {schedule&&<form action={removeStudentDelivery}>
              <input type="hidden" name="productId" value={selected.id}/>
              <input type="hidden" name="materialId" value={id}/>
              <button type="submit" className={css.secondary}>Remover programação</button>
            </form>}
          </div>;
        })}</div>
        {!selectedIds.length&&<p className={css.note}>Nenhum material selecionado. Use Alterar seleção de materiais para incluir arquivos da Biblioteca.</p>}
        <p className={css.note}>A liberação programada começa às 00h no horário de Brasília e depende de pagamento confirmado e prazo de acesso válido. Alterar uma programação de entrega ativa afeta os clientes deste produto; remover a programação não exclui o arquivo da Biblioteca.</p>
      </section>
      <section className={css.section}>
        <h2>Integração com o produto vendido</h2>
        <p className={css.note}>Para evitar entregas incorretas, somente é permitido vincular o mesmo código nos dois cadastros. A liberação está desligada por padrão.</p>
        <p><strong>Produto V2:</strong> {selected.code} — {selected.name}</p>
        <p><strong>Entrega na Área do Cliente:</strong> {selected.student_delivery_active?"Ativa":"Desativada"}</p>
        <form action={linkSalesProduct} className={css.form}>
          <input type="hidden" name="productId" value={selected.id}/>
          <label>Produto correspondente no catálogo de vendas
            <select name="salesProductId" defaultValue={selected.sales_product_id??""} disabled={selected.student_delivery_active}>
              <option value="">Não vincular ainda</option>
              {(salesProducts??[]).filter(p=>p.code===selected.code).map(p=><option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </select>
          </label>
          <div><button type="submit" disabled={selected.student_delivery_active}>Salvar vínculo</button></div>
        </form>
        <form action={setStudentDeliveryActive} className={css.form}>
          <input type="hidden" name="productId" value={selected.id}/>
          <input type="hidden" name="active" value={selected.student_delivery_active?"false":"true"}/>
          <div><button type="submit" disabled={!selected.student_delivery_active&&(!selected.sales_product_id||assignments.length===0)}>
            {selected.student_delivery_active?"Desativar entrega aos clientes":"Ativar entrega aos clientes"}
          </button></div>
        </form>
      </section>
    </>}
  </main>;
}
