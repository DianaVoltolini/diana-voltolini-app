// app/torre/comercio-v2/produtos/page.tsx
import type {Metadata} from "next";
import Link from "next/link";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import ProductsTable from "./products-table";
import {validCatalogType,type CatalogProduct,type CheckoutState} from "./catalog-filter";
import css from "../commercial.module.css";
import styles from "./products.module.css";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Produtos | Área Comercial"};
type Query={salvo?:string;erro?:string;excluido?:string;tipo?:string};
const errors:Record<string,string>={
 agenda_encontro:"Informe data e horários válidos (término após o início).",salvar_agenda_encontro:"Não foi possível salvar a agenda.",link_encontro:"Informe um link válido do Google Meet ou Google Agenda.",salvar_link_encontro:"Não foi possível salvar o link do encontro.",
 validacao:"Confira os campos obrigatórios.",url:"Informe uma URL HTTPS válida.",duplicado:"Este código já está cadastrado.",codigo:"O código não pode ser alterado.",salvar:"Não foi possível salvar.",indisponivel:"Produto não encontrado.",
 exclusao_confirmacao:"Confirme a exclusão antes de continuar.",exclusao_indisponivel:"Produto não encontrado ou não é rascunho.",exclusao_consulta:"Não foi possível conferir os vínculos do produto. Exclusão cancelada.",exclusao_vinculos:"Este produto possui materiais, ofertas, páginas ou vínculos de vendas e não pode ser excluído.",exclusao_falhou:"Não foi possível excluir o produto.",
};
type Sale={id:string;active:boolean;checkout_enabled:boolean;bling_product_id:string|number|null};
export default async function ProductsV2({searchParams}:{searchParams:Promise<Query>}){
 await requireAdmin();
 const q=await searchParams,db=getSupabaseAdmin();
 // A listagem contém só o catálogo e o estado comercial. Materiais, ofertas,
 // agenda, links e preços são consultados apenas ao abrir o cadastro.
 const result=await db.from("commerce_v2_products").select("id,code,name,product_type,pricing_mode,sales_product_id").order("name").order("id").limit(501);
 const catalog=(result.data??[]).slice(0,500);
 const salesIds=[...new Set(catalog.flatMap(p=>p.sales_product_id?[p.sales_product_id]:[]))];
 const salesById=new Map<string,Sale>();let salesError=false;
 for(let from=0;from<salesIds.length;from+=100){
  const {data,error}=await db.from("products").select("id,active,checkout_enabled,bling_product_id").in("id",salesIds.slice(from,from+100));
  if(error){salesError=true;continue;}
  for(const sale of data??[])salesById.set(sale.id,sale);
 }
 const products:CatalogProduct[]=catalog.map(p=>{
  const sale=p.sales_product_id?salesById.get(p.sales_product_id):undefined;
  const checkout:CheckoutState=p.pricing_mode==="individual"?"proposal":!p.sales_product_id?"unlinked":!sale?"unknown":sale.active&&sale.checkout_enabled&&sale.bling_product_id?"enabled":"disabled";
  return {id:p.id,name:p.name,code:p.code,product_type:p.product_type,checkout};
 });
 return <main className={css.page}>
  <header className={css.header}>
   <div><p className={css.eyebrow}>TORRE · ÁREA COMERCIAL</p><h1 className={css.title}>Meus Produtos</h1></div>
   <Link className={css.button} href="/torre/comercio-v2/produtos/novo">+ Cadastrar Produto</Link>
  </header>
  {q.salvo==="1"&&<p role="status" className={css.message}>Produto salvo.</p>}
  {q.excluido==="1"&&<p role="status" className={css.message}>Produto excluído.</p>}
  {q.erro&&<p role="alert" className={css.error}>{errors[q.erro]??"Não foi possível concluir."}</p>}
  <section className={css.section+" "+styles.catalogSection}>
   <h2>Produtos cadastrados</h2>
   {result.error?<p role="alert" className={css.error}>Não foi possível consultar os cadastros.</p>:<>
    {salesError&&<p role="status" className={css.note}>Alguns estados de checkout estão indisponíveis. Os cadastros continuam acessíveis.</p>}
    <ProductsTable key={validCatalogType(q.tipo)} products={products} initialType={validCatalogType(q.tipo)}/>
    {(result.data?.length??0)>500&&<p className={css.note}>Exibindo os primeiros 500 cadastros em ordem alfabética.</p>}
   </>}
  </section>
 </main>;
}
