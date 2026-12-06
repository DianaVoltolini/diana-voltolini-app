// app/torre/biblioteca/materiais/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import MaterialsTable, { type MaterialRow, type ProductOption, type MaterialTypeOption, type SubjectOption } from "./materials-table";
import styles from "./materials.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Meus Materiais | Biblioteca" };

type Query = { produto?: string; salvo?: string; excluido?: string; restaurado?: string; erro?: string };
const errors: Record<string, string> = {
  landing: "Não foi possível consultar as Landing Pages.",
  landing_arquivo: "Não é possível arquivar um material usado por uma landing publicada. Altere a entrega na landing primeiro.",
  landing_pdf: "Para vincular uma landing, o material deve ser um PDF.",
  landing_conflito: "Os vínculos das landing pages mudaram ou estão publicados. Reabra o cadastro.",
  landing_parcial: "Material salvo, mas nem todos os vínculos da landing foram atualizados. Confira o cadastro.",
  validacao: "Confira os dados informados.",
  arquivo: "Arquivo inválido ou maior que 25 MB.",
  capa: "A capa deve ser PNG, JPG ou WebP e ter no máximo 5 MB.",
  produto: "Produto não encontrado ou indisponível.",
  material: "Material não encontrado ou vinculado a outro produto.",
  upload: "Não foi possível enviar o arquivo.",
  salvar: "Não foi possível salvar o material.",
  tipo: "O tipo de material selecionado não está disponível.",
  categoria: "A categoria selecionada não está disponível.",
  excluir: "Não foi possível arquivar o material.",
  restaurar: "Não foi possível restaurar o material.",
};
export default async function MaterialsPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const db = getSupabaseAdmin();
  const [productsResult, initialMaterialsResult, eligibilityResult, typesResult, subjectsResult, landingsResult] = await Promise.all([
    db.from("commerce_v2_products").select("id,code,name").order("name").limit(500),
    db.from("commerce_v2_materials")
      .select("id,product_id,title,description,category,subject_code,original_filename,file_mime,file_size,storage_path,is_archived,available_to_student,created_at,updated_at")
      .order("created_at", { ascending: false }).limit(500),
    db.from("commerce_v2_material_product_eligibility").select("material_id,product_id").limit(5000),
    db.from("commerce_v2_material_types").select("code,name,is_active").order("name").limit(500),
    db.from("commerce_v2_material_subjects").select("code,name,is_active").order("name").limit(500),
    db.from("marketing_landings").select("id,title,slug,material_id").order("title").limit(500),
  ]);

  // Em ambientes ainda sem a coluna opcional de liberação, manter a Biblioteca
  // consultável. Não esconder erros de leitura dos materiais ou dos produtos.
  let materialsResult = initialMaterialsResult;
  if (initialMaterialsResult.error?.code === "42703" ||
      initialMaterialsResult.error?.code === "PGRST204") {
    console.warn("Biblioteca V2: coluna opcional ausente:", initialMaterialsResult.error.message);
    const fallback = await db.from("commerce_v2_materials")
      .select("id,product_id,title,description,category,subject_code,original_filename,file_mime,file_size,storage_path,is_archived,created_at,updated_at")
      .order("created_at", { ascending: false }).limit(500);
    materialsResult = fallback as typeof initialMaterialsResult;
  }
  if (productsResult.error) console.error("Biblioteca V2 products:", productsResult.error.message);
  if (materialsResult.error) console.error("Biblioteca V2 materials:", materialsResult.error.message);
  if (eligibilityResult.error) console.warn("Biblioteca V2 eligibility:", eligibilityResult.error.message);
  const products = (productsResult.data ?? []) as ProductOption[];
  const types=(typesResult.data??[]) as MaterialTypeOption[];
  const subjects=(subjectsResult.data??[]) as SubjectOption[];
  const eligibilityAvailable = !eligibilityResult.error;
  const links = eligibilityAvailable ? (eligibilityResult.data ?? []) : [];
  // Quando a tabela auxiliar não responder, preservar o vínculo principal antigo
  // por product_id como fallback de leitura, sem criar nem excluir vínculos.
  const materials = (materialsResult.data ?? []).map(material => ({
    ...material,
    available_to_student: "available_to_student" in material ? material.available_to_student : false,
    eligible_product_ids: eligibilityAvailable
      ? links.filter(link => link.material_id === material.id).map(link => link.product_id)
      : material.product_id?[material.product_id]:[],
  })) as MaterialRow[];
  const chosenProduct = products.some(p => p.id === query.produto) ? query.produto : "";
  const newUrl = "/torre/biblioteca/materiais/novo" + (chosenProduct ? "?produto=" + encodeURIComponent(chosenProduct) : "");
  return <main className={styles.page}>
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>TORRE · ÁREA COMERCIAL</p>
        <h1>Meus Materiais</h1>
        <p>Organize seus arquivos por tema e vincule aos produtos quando desejar. Acesso privado da Torre.</p>
      </div>
      <Link className={styles.button} href={newUrl}>+ Novo conteúdo</Link>
    </header>
    {query.salvo === "1" && <p className={styles.message} role="status">Material salvo com sucesso.</p>}
    {query.excluido === "1" && <p className={styles.message} role="status">Material arquivado. Você pode restaurá-lo pelo filtro Situação.</p>}
    {query.restaurado === "1" && <p className={styles.message} role="status">Material restaurado.</p>}
    {query.erro && <p className={styles.error} role="alert">{errors[query.erro] ?? "Não foi possível concluir."}</p>}
    <section className={styles.section}>
      <h2>Materiais cadastrados</h2>
      {!eligibilityAvailable && <p className={styles.note} role="status">Os vínculos adicionais entre materiais e produtos não puderam ser consultados. Exibindo o produto principal de cada cadastro até a regularização da consulta.</p>}
      {(productsResult.error || materialsResult.error || typesResult.error || subjectsResult.error)
        ? <p className={styles.error} role="alert">Não foi possível consultar a Biblioteca de Materiais.</p>
        : <MaterialsTable materials={materials} products={products} types={types} subjects={subjects} landings={landingsResult.data??[]} landingsError={Boolean(landingsResult.error)} initialProduct={chosenProduct ?? ""} />}
      {!productsResult.error && !materialsResult.error && materials.length === 500 &&
        <p className={styles.note}>Mostrando os 500 registros mais recentes. A paginação será incluída antes de ultrapassar esse limite.</p>}
    </section>
  </main>;
}
