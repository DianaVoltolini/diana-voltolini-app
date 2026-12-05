// app/torre/comercio-v2/produtos/actions.ts
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/require-admin";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { parseEncounterLink } from "@/lib/commerce-v2/encounter-link";

const route = "/torre/comercio-v2/produtos";

function read(form: FormData, key: string, max: number): string {
  return String(form.get(key) ?? "").trim().slice(0, max + 1);
}
function optional(value: string) { return value || null; }
function destination(error: string, id = ""): never {
  const params = new URLSearchParams({ erro: error });
  if (id) {
    params.set("editar", id);
    redirect(route + "/novo?" + params.toString());
  }
  redirect(route + "/novo?" + params.toString());
}

export async function saveCommerceV2Product(form: FormData) {
  const { userId } = await requireAdmin();
  const id = read(form, "id", 36);
  const code = read(form, "code", 60).toUpperCase();
  const name = read(form, "name", 180);
  const productType = read(form, "product_type", 40);
  const description = read(form, "description", 8000);
  const deliveryDescription = read(form, "delivery_description", 4000);
  const salesPageUrl = read(form, "sales_page_url", 500);
  const regularText=read(form,"regular_price",30), promoText=read(form,"promotional_price",30);
  const promoStart=read(form,"promo_starts_on",10), promoEnd=read(form,"promo_ends_on",10);
  const moneyToCents=(value:string):number|null=>{
    const normalized=value.replace(/\\s/g,"").replace(",",".");
    if(!/^(0|[1-9]\\d{0,7})(\\.\\d{1,2})?$/.test(normalized)) return null;
    const [whole,fraction=""]=normalized.split(".");
    const cents=Number(whole)*100+Number(fraction.padEnd(2,"0"));
    return Number.isSafeInteger(cents)&&cents>0&&cents<=1000000000?cents:null;
  };
  const validDate=(value:string)=>{
    if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
    const [y,m,d]=value.split("-").map(Number),check=new Date(Date.UTC(y,m-1,d));
    return check.getUTCFullYear()===y&&check.getUTCMonth()===m-1&&check.getUTCDate()===d;
  };
  const regular=regularText?moneyToCents(regularText):null;
  const promo=promoText?moneyToCents(promoText):null;
  const hasPrice=Boolean(regularText||promoText||promoStart||promoEnd);
  if(hasPrice&&(!regular|| (promoText&&!promo) ||
    (promo!==null&&(promo>=regular||!validDate(promoStart)||!validDate(promoEnd)||promoEnd<promoStart)) ||
    (promo===null&&Boolean(promoStart||promoEnd)))) destination("validacao",id);

  if ((id && !/^[a-f0-9-]{36}$/i.test(id)) ||
      !/^[A-Z0-9][A-Z0-9_-]{2,59}$/.test(code) ||
      name.length < 3 || name.length > 180 ||
      description.length > 8000 || deliveryDescription.length > 4000 ||
      !["ebook", "online_event", "course", "service", "other"].includes(productType)) {
    destination("validacao", id);
  }

  if (salesPageUrl) {
    let valid = false;
    try {
      const parsed = new URL(salesPageUrl);
      valid = parsed.protocol === "https:" && !parsed.username && !parsed.password &&
        salesPageUrl.length <= 500;
    } catch {
      valid = false;
    }
    if (!valid) destination("url", id);
  }

  const db = getSupabaseAdmin();
  async function saveIntegratedOffer(productId:string) {
    if(!hasPrice) return;
    const {data:offers,error:offersError}=await db.from("commerce_v2_offers")
      .select("id,version,status").eq("product_id",productId).limit(2);
    if(offersError||(offers??[]).length>1) destination("preco",productId);
    const existingOffer=offers?.[0];
    const offerFields={
      name:(name+" — preço").slice(0,160),
      regular_price_cents:regular!,
      promotional_price_cents:promo,
      promo_starts_on:promo===null?null:promoStart,
      promo_ends_on:promo===null?null:promoEnd,
      updated_by:userId,updated_at:new Date().toISOString(),
    };
    if(existingOffer){
      const {data,error}=await db.from("commerce_v2_offers").update({...offerFields,version:existingOffer.version+1})
        .eq("id",existingOffer.id).eq("version",existingOffer.version).eq("status","draft").select("id").maybeSingle();
      if(error||!data) destination("preco",productId);
    } else {
      const {error}=await db.from("commerce_v2_offers").insert({
        ...offerFields,product_id:productId,status:"draft",currency:"BRL",version:1,created_by:userId,
      });
      if(error) destination("preco",productId);
    }
  }

  const common = {
    name, product_type: productType,
    description: optional(description),
    delivery_description: optional(deliveryDescription),
    sales_page_url: optional(salesPageUrl),
    updated_by: userId, updated_at: new Date().toISOString(),
  };

  if (id) {
    const { data: existing, error: lookupError } = await db
      .from("commerce_v2_products").select("id,code,product_type,sales_product_id,student_delivery_active").eq("id", id).maybeSingle();
    if (lookupError || !existing) destination("indisponivel", id);
    if (productType === "service" && existing.product_type !== "service") {
      const [links, schedules] = await Promise.all([
        db.from("commerce_v2_material_product_eligibility").select("material_id").eq("product_id", id).limit(1),
        db.from("commerce_v2_product_materials").select("material_id").eq("product_id", id).limit(1),
      ]);
      if (links.error || schedules.error) destination("salvar", id);
      if (links.data?.length || schedules.data?.length || existing.student_delivery_active) {
        destination("servico_materiais", id);
      }
    }
    if (existing.code.toUpperCase() !== code) {
      if (existing.sales_product_id || existing.student_delivery_active) destination("codigo_vinculado", id);
      // O codigo e usado como vinculo com produtos comerciais anteriores.
      // Evitar romper esse vinculo silenciosamente quando houver correspondencia.
      const { data: legacyMatch, error: legacyError } = await db.from("products")
        .select("id").eq("code", existing.code).limit(1);
      if (legacyError) {
        console.error("Commerce V2 legacy code lookup:", legacyError.code);
        destination("codigo_consulta", id);
      }
      if ((legacyMatch ?? []).length) destination("codigo_vinculado", id);
      const { data: duplicate, error: duplicateError } = await db
        .from("commerce_v2_products").select("id").eq("code", code).neq("id", id).limit(1);
      if (duplicateError) destination("salvar", id);
      if ((duplicate ?? []).length) destination("duplicado", id);
    }

    const { data: updated, error } = await db.from("commerce_v2_products")
      .update({ ...common, code }).eq("id", id).select("id").maybeSingle();
    if (error || !updated) {
      console.error("Commerce V2 update:", error?.code ?? "no matching row");
      destination(error?.code === "23505" ? "duplicado" : "salvar", id);
    }
  } else {
    const { data: created, error } = await db.from("commerce_v2_products").insert({
      ...common, code, status: "draft", created_by: userId,
    }).select("id").single();
    if (error || !created) {
      console.error("Commerce V2 insert:", error?.code);
      destination(error?.code === "23505" ? "duplicado" : "salvar", id);
    }
    await saveIntegratedOffer(created.id);
    revalidatePath(route);
    redirect(route + "/novo?editar=" + created.id + "&novo=1" + (productType === "service" ? "" : "#materiais"));
  }
  if (id) await saveIntegratedOffer(id);
  revalidatePath(route);
  if (id) revalidatePath(route + "/novo");
  redirect(route + "?salvo=1");
}

/** Exclusao conservadora: somente rascunhos sem dados vinculados. */
export async function deleteCommerceV2Product(form: FormData) {
  await requireAdmin();
  const id = read(form, "id", 36);
  const confirmed = form.get("confirm") === "yes";
  if (!/^[a-f0-9-]{36}$/i.test(id) || !confirmed) {
    redirect(route + "?erro=exclusao_confirmacao");
  }
  const db = getSupabaseAdmin();
  const { data: product, error: productError } = await db
    .from("commerce_v2_products").select("id,code,status,sales_product_id,student_delivery_active").eq("id",id).maybeSingle();
  if (productError || !product || product.status !== "draft") {
    redirect(route + "?erro=exclusao_indisponivel");
  }
  if (product.sales_product_id || product.student_delivery_active) {
    redirect(route + "?erro=exclusao_vinculos");
  }
  // Bloquear, nunca apagar em cascata, qualquer material, oferta, pagina,
  // vinculo de entrega ou relacionamento com o produto comercial anterior.
  const checks = await Promise.all([
    db.from("commerce_v2_materials").select("id").eq("product_id",id).limit(1),
    db.from("commerce_v2_offers").select("id").eq("product_id",id).limit(1),
    db.from("commerce_v2_pages").select("id").eq("product_id",id).limit(1),
    db.from("commerce_v2_material_product_eligibility").select("material_id").eq("product_id",id).limit(1),
    db.from("commerce_v2_product_materials").select("material_id").eq("product_id",id).limit(1),
    db.from("products").select("id").eq("code",product.code).limit(1),
  ]);
  if (checks.some(result => result.error)) {
    console.error("Commerce V2 delete: failed to verify all dependencies");
    redirect(route + "?erro=exclusao_consulta");
  }
  if (checks.some(result => (result.data ?? []).length > 0)) {
    redirect(route + "?erro=exclusao_vinculos");
  }
  const { data: deleted, error } = await db.from("commerce_v2_products")
    .delete().eq("id",id).eq("status","draft").select("id").maybeSingle();
  if (error || !deleted) {
    console.error("Commerce V2 delete:",error?.code ?? "no matching row");
    redirect(route + "?erro=" + (error?.code === "23503" ? "exclusao_vinculos" : "exclusao_falhou"));
  }
  revalidatePath(route);
  redirect(route + "?excluido=1");
}

export async function saveEncounterAccessLink(form: FormData) {
  await requireAdmin();
  const id = read(form, "product_id", 36);
  const rawUrl = read(form, "encounter_url", 500);
  const link = parseEncounterLink(rawUrl);
  if (!/^[a-f0-9-]{36}$/i.test(id) || (rawUrl && !link)) {
    redirect(route + "?erro=link_encontro#links-encontros");
  }

  const db = getSupabaseAdmin();
  const { data: product, error: lookupError } = await db.from("products")
    .select("id").eq("id", id).like("code", "ENC-%").maybeSingle();
  if (lookupError || !product) redirect(route + "?erro=salvar_link_encontro#links-encontros");

  const { error } = link
    ? await db.from("encounter_access_links").upsert({ product_id: id, url: link.href })
    : await db.from("encounter_access_links").delete().eq("product_id", id);
  if (error) redirect(route + "?erro=salvar_link_encontro#links-encontros");

  revalidatePath(route);
  revalidatePath("/painel/encontro-online");
  redirect(route + "?linkSalvo=1#links-encontros");
}

export async function saveProductMaterial(form: FormData) {
  await requireAdmin();
  const productId = read(form, "product_id", 36);
  const materialId = read(form, "material_id", 36);
  const operation = read(form, "operation", 6);
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if (!uuid.test(productId)) redirect(route + "?erro=indisponivel");

  const editor = route + "/novo?editar=" + productId;
  if (!uuid.test(materialId) || !["add", "remove"].includes(operation)) {
    redirect(editor + "&materiais=erro#materiais");
  }

  const db = getSupabaseAdmin();
  if (operation === "add") {
    const { data: product, error: productError } = await db.from("commerce_v2_products")
      .select("id").eq("id", productId).neq("product_type", "service").maybeSingle();
    if (productError || !product) redirect(editor + "&materiais=erro#materiais");

    const { data: material, error: lookupError } = await db.from("commerce_v2_materials")
      .select("id").eq("id", materialId).eq("is_archived", false).maybeSingle();
    if (lookupError || !material) redirect(editor + "&materiais=erro#materiais");
  }

  const { error } = operation === "add"
    ? await db.from("commerce_v2_material_product_eligibility").upsert(
        { product_id: productId, material_id: materialId },
        { onConflict: "material_id,product_id", ignoreDuplicates: true }
      )
    : await db.rpc("commerce_v2_remove_product_material", {
        p_product_id: productId,
        p_material_id: materialId,
      });
  if (error) redirect(editor + "&materiais=erro#materiais");

  revalidatePath(route);
  revalidatePath(route + "/materiais");
  revalidatePath("/torre/biblioteca/materiais");
  revalidatePath("/torre/biblioteca/materiais/novo");
  redirect(editor + "&materiais=salvo#materiais");
}
