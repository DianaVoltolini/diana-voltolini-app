// app/torre/biblioteca/materiais/salvar/route.ts
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
const base = "/torre/biblioteca/materiais";
const bucket = "commerce-v2-materials";
const maxFile = 25 * 1024 * 1024;
const maxRequest = 31 * 1024 * 1024;
const extensions: Record<string, string[]> = {
  pdf: ["application/pdf"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  png: ["image/png"], jpg: ["image/jpeg"], jpeg: ["image/jpeg"],
  webp: ["image/webp"], zip: ["application/zip", "application/x-zip-compressed"],
  txt: ["text/plain"],
};
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
function field(form: FormData, key: string, max: number) {
  return String(form.get(key) ?? "").trim().slice(0, max + 1);
}
function back(key: string, value = "") {
  const params = new URLSearchParams({ [key]: value || "1" });
  return new NextResponse(null, { status: 303, headers: { Location: base + "?" + params.toString(), "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest) {
  // Rotas POST nao recebem protecao CSRF automatica das Server Actions.
  // Exigir Origin do mesmo host antes de processar o corpo ou usar service role.
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }
  try {
    if (new URL(origin).host.toLowerCase() !== host.toLowerCase() ||
        new URL(origin).protocol !== "https:" && new URL(origin).protocol !== "http:") {
      return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > maxRequest) {
    return back("erro", "arquivo");
  }
  const { userId } = await requireAdmin();
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return back("erro", "arquivo");
  }
  const id = field(form, "id", 36);
  const title = field(form, "title", 180);
  const description = field(form, "description", 4000);
  const category = field(form, "category", 30);
  const subjectCode = field(form, "subject_code", 40);
  const availableToStudent = form.get("available_to_student") === "yes";
  const eligibleProductIds = [...new Set(form.getAll("eligible_product_ids").map(value=>String(value)))];
  const manageLandings = category==="material_gratuito" && form.get("manage_landings")==="yes";
  const selectedLandingIds=[...new Set(form.getAll("landing_ids").map(String))];
  const originalLandingIds=[...new Set(form.getAll("original_landing_ids").map(String))];
  if(manageLandings && ([...selectedLandingIds,...originalLandingIds].some(value=>!uuid.test(value)) || selectedLandingIds.length>500 || originalLandingIds.length>500))
    return back("erro","landing");
  const uploaded = form.get("file");
  const file = uploaded instanceof File && uploaded.size > 0 ? uploaded : null;
  const uploadedCover = form.get("cover");
  const cover = uploadedCover instanceof File && uploadedCover.size > 0 ? uploadedCover : null;
  const removeCover = form.get("remove_cover") === "yes";
  if ((id && !uuid.test(id)) ||
    eligibleProductIds.length > 100 ||
    eligibleProductIds.some(value=>!uuid.test(value)) ||
    title.length < 2 || title.length > 180 || description.length > 4000 ||
    !/^[a-z][a-z0-9_]{1,29}$/.test(category) || !/^[a-z][a-z0-9_]{1,39}$/.test(subjectCode)) {
    return back("erro", "validacao");
  }
  const coverExtensions:Record<string,string>={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"};
  if(cover&&(!coverExtensions[cover.type]||cover.size>5*1024*1024||cover.name.length>255))
    return back("erro","capa");
  let ext = "";
  if (file) {
    ext = file.name.split(".").at(-1)?.toLowerCase() ?? "";
    if (file.size > maxFile || !extensions[ext]?.includes(file.type) ||
        file.name.length > 255) {
      return back("erro", "arquivo");
    }
  }

  const db = getSupabaseAdmin();
  const {data:allowedType,error:typeError}=await db.from("commerce_v2_material_types")
    .select("code,is_active").eq("code",category).maybeSingle();
  if(typeError||!allowedType)return back("erro","tipo");
  const {data:subject,error:subjectError}=await db.from("commerce_v2_material_subjects")
    .select("code,is_active").eq("code",subjectCode).maybeSingle();
  if(subjectError||!subject)return back("erro","categoria");
  if(eligibleProductIds.length){
    const {data:allowedProducts,error:allowedError}=await db.from("commerce_v2_products")
      .select("id").in("id",eligibleProductIds).neq("product_type","service");
    if(allowedError || (allowedProducts??[]).length!==eligibleProductIds.length)
      return back("erro","produto");
  }

  const existingResult = id ? await db.from("commerce_v2_materials")
    .select("id,product_id,storage_path,original_filename,cover_path,subject_code,file_mime").eq("id", id).eq("is_archived", false).maybeSingle() : null;
  if(!allowedType.is_active){
    if(!id)return back("erro","tipo");
    const {data:existingType,error:existingTypeError}=await db.from("commerce_v2_materials")
      .select("category").eq("id",id).maybeSingle();
    if(existingTypeError||existingType?.category!==category)return back("erro","tipo");
  }
  if (id && (existingResult?.error || !existingResult?.data))
    return back("erro", "material");
  if(!subject.is_active && (!id || existingResult?.data?.subject_code!==subjectCode))
    return back("erro","categoria");
  // Um novo cadastro sempre tem arquivo; na edição, conservar o anexo existente.
  if(!file && !existingResult?.data?.original_filename)
    return back("erro","arquivo");

  // A landing aceita somente PDF ativo. Não quebrar entregas já vinculadas.
  const linkedLandings=id?await db.from("marketing_landings").select("id,status,material_id").eq("material_id",id):null;
  if(linkedLandings?.error && (manageLandings || file))return back("erro","landing");
  const currentLandings=linkedLandings?.data??[];
  const mime=file?.type??existingResult?.data?.file_mime;
  if((currentLandings.length || (manageLandings && selectedLandingIds.length)) && mime!=="application/pdf")return back("erro","landing_pdf");
  const addLandings=manageLandings?selectedLandingIds.filter(value=>!originalLandingIds.includes(value)):[];
  const removeLandings=manageLandings?originalLandingIds.filter(value=>!selectedLandingIds.includes(value)):[];
  if(manageLandings){
    if(currentLandings.length!==originalLandingIds.length || currentLandings.some(row=>!originalLandingIds.includes(row.id)) ||
       currentLandings.some(row=>removeLandings.includes(row.id)&&row.status==="published"))return back("erro","landing_conflito");
    if(addLandings.length){
      const {data,error}=await db.from("marketing_landings").select("id,material_id").in("id",addLandings);
      if(error||data?.length!==addLandings.length||(data??[]).some(row=>row.material_id!==null))return back("erro","landing_conflito");
    }
  }

  // Produto principal legado é opcional. Arquivos sem curso vivem na Biblioteca.
  // Se o produto antigo foi desvinculado, remover também esta referência antiga.
  const previousProductId=existingResult?.data?.product_id??null;
  const productId=previousProductId && eligibleProductIds.includes(previousProductId)
    ?previousProductId:(eligibleProductIds[0]??null);

  let path: string | null = null;
  let coverPath: string | null = null;
  let fileFields: Record<string, string | number> = {};
  let coverFields: Record<string, string | null> = {};
  if (file) {
    path = (productId ?? "biblioteca") + "/" + crypto.randomUUID() + "." + ext;
    const { error } = await db.storage.from(bucket)
      .upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
    if (error) {
      console.error("Commerce V2 upload:", error.message);
      return back("erro", "upload");
    }
    fileFields = {
      storage_path: path, original_filename: file.name,
      file_mime: file.type, file_size: file.size,
      // Uma substituição do PDF deve gerar aviso; editar título ou descrição não.
      ...(id ? {file_updated_at:new Date().toISOString()} : {}),
    };
  }

  if(cover){
    coverPath="covers/"+crypto.randomUUID()+"."+coverExtensions[cover.type];
    const {error}=await db.storage.from(bucket).upload(coverPath,await cover.arrayBuffer(),
      {contentType:cover.type,upsert:false});
    if(error){
      if(path)await db.storage.from(bucket).remove([path]);
      console.error("Commerce V2 cover upload:",error.message);
      return back("erro","upload");
    }
    coverFields={cover_path:coverPath};
  }else if(removeCover&&existingResult?.data?.cover_path){
    coverFields={cover_path:null};
  }

  const values = {
    title, description, category, subject_code:subjectCode, product_id:productId,
    available_to_student: availableToStudent, updated_by: userId,
    updated_at: new Date().toISOString(), ...fileFields, ...coverFields,
  };
  const result = id
    ? await db.from("commerce_v2_materials").update(values).eq("id", id)
       .eq("is_archived", false).select("id").maybeSingle()
    : await db.from("commerce_v2_materials").insert({
        ...values, created_by: userId,
      }).select("id").maybeSingle();
  if (result.error || !result.data) {
    if (path) await db.storage.from(bucket).remove([path]);
    if (coverPath) await db.storage.from(bucket).remove([coverPath]);
    console.error("Commerce V2 save:", result.error?.code);
    return back("erro", "salvar");
  }

  const materialId = result.data.id as string;
  // Atualizar os produtos permitidos sem duplicar o material ou o arquivo.
  // Gravar novos vínculos primeiro; manter os anteriores em caso de erro.
  if(eligibleProductIds.length){
    const {error:eligibleError}=await db.from("commerce_v2_material_product_eligibility")
      .upsert(eligibleProductIds.map(linkedId=>({material_id:materialId,product_id:linkedId})),
        {onConflict:"material_id,product_id",ignoreDuplicates:true});
    if(eligibleError){
      console.error("Commerce V2 eligibility:",eligibleError.code);
      return back("erro","salvar");
    }
  }
  const {data:previousLinks,error:previousLinksError}=await db.from("commerce_v2_material_product_eligibility")
    .select("product_id").eq("material_id",materialId);
  if(previousLinksError)return back("erro","salvar");
  const removed=(previousLinks??[]).map(link=>link.product_id)
    .filter(linkedId=>!eligibleProductIds.includes(linkedId));
  if(removed.length){
    // Não manter programações para produtos que perderam a elegibilidade.
    const {error:removeSchedulesError}=await db.from("commerce_v2_product_materials")
      .delete().eq("material_id",materialId).in("product_id",removed);
    if(removeSchedulesError){
      console.error("Commerce V2 schedules:",removeSchedulesError.code);
      return back("erro","salvar");
    }
    const {error:removeLinksError}=await db.from("commerce_v2_material_product_eligibility")
      .delete().eq("material_id",materialId).in("product_id",removed);
    if(removeLinksError)return back("erro","salvar");
  }

  const previousCoverPath=existingResult?.data?.cover_path;
  if((coverPath||removeCover)&&previousCoverPath&&previousCoverPath!==coverPath){
    const {error}=await db.storage.from(bucket).remove([previousCoverPath]);
    if(error)console.error("Commerce V2 cover cleanup:",error.message);
  }
  const previousPath = existingResult?.data?.storage_path;
  if (path && previousPath && previousPath !== path) {
    const { error } = await db.storage.from(bucket).remove([previousPath]);
    if (error) console.error("Commerce V2 cleanup:", error.message);
  }

  // Reutiliza o mesmo material_id do editor de landing, sem alterar status, e-mail ou arquivo legado.
  for(const landingId of addLandings){
    const {data,error}=await db.from("marketing_landings").update({material_id:materialId})
      .eq("id",landingId).is("material_id",null).select("id").maybeSingle();
    if(error||!data)return back("erro","landing_parcial");
  }
  for(const landingId of removeLandings){
    const {data,error}=await db.from("marketing_landings").update({material_id:null})
      .eq("id",landingId).eq("material_id",materialId).neq("status","published").select("id").maybeSingle();
    if(error||!data)return back("erro","landing_parcial");
  }
  const params = new URLSearchParams({ salvo: "1", ...(productId?{produto:productId}:{}) });
  return new NextResponse(null, { status: 303, headers: { Location: base + "?" + params.toString(), "Cache-Control": "no-store" } });
}
