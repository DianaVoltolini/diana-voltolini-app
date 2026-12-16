// app/torre/comercio-v2/produtos/actions.ts
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {listEncounterClasses} from "@/lib/encounters/classes";
import {validEncounterSchedule} from "@/lib/encounters/access";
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

function moneyToCents(input: string): number | null {
  // Aceita 297,00 ou 297.00, mas nunca usa float para calcular centavos.
  const canonical = input.replace(/\s/g, "").replace(",", ".");
  if (!/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(canonical)) return null;
  const [whole, fraction = ""] = canonical.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 1000000000 ? cents : null;
}
function validDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const [year, month, date] = day.split("-").map(Number);
  const check = new Date(Date.UTC(year, month - 1, date));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === date;
}

export async function saveCommerceV2Product(form: FormData) {
  const { userId } = await requireAdmin();
  const id = read(form, "id", 36);
  const code = read(form, "code", 60).toUpperCase();
  const name = read(form, "name", 180);
  const productType = read(form, "product_type", 40);
  const pricingMode = read(form, "pricing_mode", 20);
  const accessText=read(form,"access_days",5);
  if(accessText && (!/^\d{1,5}$/.test(accessText)||Number(accessText)>36500)) destination("prazo_acesso",id);
  const accessDays=code==="ASSINATURA-FISCAL-001"?30:accessText===""?null:Number(accessText);
  const description = read(form, "description", 8000);
  const deliveryDescription = read(form, "delivery_description", 4000);
  const salesPageUrl = read(form, "sales_page_url", 500);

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
  if (!["catalog", "individual"].includes(pricingMode) ||
    (code === "ANALISE-FISCAL-INDIVIDUAL" && pricingMode !== "individual") ||
    (pricingMode === "individual" && productType !== "service")) destination("preco_modo", id);
  if (pricingMode === "individual" && code !== "ANALISE-FISCAL-INDIVIDUAL") {
    const {data:legacy,error} = await db.from("products").select("id").ilike("code",code.replaceAll("_","\\_")).limit(1);
    if (error || legacy?.length) destination("preco_modo_vinculado", id);
  }
  const materialIds = [...new Set(form.getAll("eligible_material_ids").map(String))];
  const originalIds = [...new Set(form.getAll("original_material_ids").map(String))];
  const manageMaterials = form.get("manage_materials") === "yes";
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
  if (manageMaterials && (materialIds.length > 500 || originalIds.length > 500 ||
    [...materialIds, ...originalIds].some(value => !uuid.test(value)) ||
    (productType === "service" && materialIds.length))) destination("materiais_validacao", id);
  if (manageMaterials && !id && originalIds.length) destination("materiais_validacao", id);
  const added = manageMaterials ? materialIds.filter(value => !originalIds.includes(value)) : [];
  const removed = manageMaterials ? originalIds.filter(value => !materialIds.includes(value)) : [];
  if (added.length) {
    const {data, error} = await db.from("commerce_v2_materials").select("id")
      .in("id", added).eq("is_archived", false);
    if (error || data?.length !== added.length) destination("materiais_validacao", id);
  }
  if (manageMaterials && id) {
    const {data, error} = await db.from("commerce_v2_material_product_eligibility").select("material_id").eq("product_id", id);
    const current = (data ?? []).map(row => row.material_id);
    if (error || current.length !== originalIds.length || current.some(value => !originalIds.includes(value))) destination("materiais_conflito", id);
  }
  const managePrice = pricingMode === "catalog" && form.get("manage_price") === "yes";
  const normalText = read(form, "regular_price", 30), promoText = read(form, "promotional_price", 30);
  const start = read(form, "promo_starts_on", 10), end = read(form, "promo_ends_on", 10);
  const normal = normalText ? moneyToCents(normalText) : null;
  const promo = promoText ? moneyToCents(promoText) : null;
  const offerId = read(form, "offer_id", 36), offerVersion = Number(read(form, "offer_version", 10));
  const hasPrice = Boolean(normalText || promoText || start || end || offerId);
  if (managePrice && hasPrice && (normal === null || (promoText && promo === null) ||
    (promo !== null && (promo >= normal || !validDay(start) || !validDay(end) || end < start)) ||
    (promo === null && Boolean(start || end)))) destination("preco_validacao", id);
  const priceResult = managePrice && id ? await db.from("commerce_v2_offers")
    .select("id,version,regular_price_cents,promotional_price_cents,promo_starts_on,promo_ends_on,status")
    .eq("product_id", id).limit(2) : null;
  const existingOffer = priceResult?.data?.[0];
  if (managePrice && (priceResult?.error || (priceResult?.data?.length ?? 0) > 1 ||
      (existingOffer ? existingOffer.id !== offerId || existingOffer.version !== offerVersion || existingOffer.status !== "draft" : Boolean(offerId)))) {
    destination("preco_conflito", id);
  }
  async function saveExtras(productId: string) {
    if (managePrice && hasPrice && normal !== null) {
      const fields = {regular_price_cents: normal, promotional_price_cents: promo,
        promo_starts_on: promo === null ? null : start, promo_ends_on: promo === null ? null : end};
      if (existingOffer) {
        if (Object.entries(fields).some(([key,value]) => existingOffer[key as keyof typeof existingOffer] !== value)) {
          const {data,error} = await db.from("commerce_v2_offers").update({...fields, version:offerVersion+1,
            updated_by:userId,updated_at:new Date().toISOString()}).eq("id",offerId).eq("product_id",productId)
            .eq("version",offerVersion).eq("status","draft").select("id").maybeSingle();
          if (error || !data) destination("preco_salvar",productId);
        }
      } else {
        const {error} = await db.from("commerce_v2_offers").insert({...fields,product_id:productId,
          name:(name+" — preço").slice(0,160),status:"draft",currency:"BRL",version:1,created_by:userId,updated_by:userId});
        if (error) destination("preco_salvar",productId);
      }
    }
    if (added.length) {
      const {error} = await db.from("commerce_v2_material_product_eligibility").upsert(
        added.map(material_id=>({product_id:productId,material_id})),
        {onConflict:"material_id,product_id",ignoreDuplicates:true});
      if (error) destination("materiais_salvar",productId);
    }
    for (const materialId of removed) {
      const {error} = await db.rpc("commerce_v2_remove_product_material",{p_product_id:productId,p_material_id:materialId});
      if (error) destination("materiais_salvar",productId);
    }
    revalidatePath(route + "/materiais");
    revalidatePath("/torre/biblioteca/materiais");
    revalidatePath("/torre/biblioteca/materiais/novo");
    revalidatePath("/torre/comercio-v2/ofertas");
  }
  const common = {
    name, product_type: productType, pricing_mode: pricingMode,
    access_days:accessDays,
    description: optional(description),
    delivery_description: optional(deliveryDescription),
    sales_page_url: optional(salesPageUrl),
    updated_by: userId, updated_at: new Date().toISOString(),
  };

  if (id) {
    const { data: existing, error: lookupError } = await db
      .from("commerce_v2_products").select("id,code,product_type,sales_product_id,student_delivery_active").eq("id", id).maybeSingle();
    if (lookupError || !existing) destination("indisponivel", id);
    if (pricingMode === "individual" && existing.sales_product_id && code !== "ANALISE-FISCAL-INDIVIDUAL") destination("preco_modo_vinculado", id);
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
    await saveExtras(created.id);
    revalidatePath(route);
    redirect(route + "/novo?editar=" + created.id + "&novo=1" + (productType === "service" ? "" : "#materiais"));
  }
  if (id) await saveExtras(id);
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

function encounterConfigurationDestination(catalogId:string,params:Record<string,string>):never{
  redirect(route+"/novo?"+new URLSearchParams({editar:catalogId,...params}).toString()+"#links-encontros");
}
async function editableEncounterProduct(id:string,error:string){
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))redirect(route+"?erro="+error);
  const db=getSupabaseAdmin();
  const {data:product,error:lookupError}=await db.from("commerce_v2_products").select("id").eq("sales_product_id",id).eq("product_type","online_event").maybeSingle();
  if(lookupError||!product)redirect(route+"?erro="+error);
  let classes;
  try{classes=await listEncounterClasses([id]);}catch{encounterConfigurationDestination(product.id,{erro:error});}
  if(classes?.some(t=>t.class_number>1))encounterConfigurationDestination(product.id,{erro:"turma_configuracao"});
  return {db,product};
}
export async function saveEncounterSchedule(form:FormData){
  await requireAdmin();
  const id=read(form,"product_id",36);
  const {db,product}=await editableEncounterProduct(id,"salvar_agenda_encontro");
  const schedule={event_date:read(form,"event_date",10),starts_at:read(form,"starts_at",5),ends_at:read(form,"ends_at",5)};
  if(!validEncounterSchedule(schedule))encounterConfigurationDestination(product.id,{erro:"agenda_encontro"});
  const {error}=await db.from("encounter_schedules").upsert({product_id:id,...schedule},{onConflict:"product_id"});
  if(error)encounterConfigurationDestination(product.id,{erro:"salvar_agenda_encontro"});
  revalidatePath(route);
  revalidatePath(route+"/novo");
  revalidatePath("/painel","layout");
  encounterConfigurationDestination(product.id,{agendaSalva:"1"});
}

export async function saveEncounterAccessLink(form:FormData){
  await requireAdmin();
  const id=read(form,"product_id",36);
  const {db,product}=await editableEncounterProduct(id,"salvar_link_encontro");
  const rawUrl=read(form,"encounter_url",500);
  const link=parseEncounterLink(rawUrl);
  if(rawUrl&&!link)encounterConfigurationDestination(product.id,{erro:"link_encontro"});
  const {error}=link
    ?await db.from("encounter_access_links").upsert({product_id:id,url:link.href})
    :await db.from("encounter_access_links").delete().eq("product_id",id);
  if(error)encounterConfigurationDestination(product.id,{erro:"salvar_link_encontro"});
  revalidatePath(route);
  revalidatePath(route+"/novo");
  revalidatePath("/painel/encontro-online");
  encounterConfigurationDestination(product.id,{linkSalvo:"1"});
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


/** Prepara o cadastro real de venda sem habilitar cobrança ou entrega. */
function parseBlingId(form: FormData, id: string): number {
  const raw=read(form,"bling_product_id",16);
  const value=Number(raw);
  if(!/^[1-9][0-9]{0,15}$/.test(raw)||!Number.isSafeInteger(value)) destination("bling_id",id);
  return value;
}

export async function saveCommerceBlingId(form: FormData) {
  await requireAdmin();
  const id=read(form,"id",36);
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) destination("indisponivel");
  const blingId=parseBlingId(form,id);
  const db=getSupabaseAdmin();
  const {data:product,error}=await db.from("commerce_v2_products").select("code,sales_product_id").eq("id",id).maybeSingle();
  if(error||!product?.sales_product_id) destination("bling_salvar",id);
  const {data:updated,error:saveError}=await db.from("products").update({bling_product_id:blingId}).eq("id",product.sales_product_id).eq("code",product.code).select("id").maybeSingle();
  if(saveError||!updated) destination("bling_salvar",id);
  revalidatePath(route);
  revalidatePath(route+"/novo");
  redirect(route+"/novo?editar="+id+"&bling=1");
}

export async function prepareCommerceSale(form: FormData) {
  await requireAdmin();
  const id=read(form,"id",36);
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) destination("indisponivel");
  const db=getSupabaseAdmin();
  const {data:product,error}=await db.from("commerce_v2_products")
    .select("id,code,name,description,product_type,pricing_mode,sales_product_id").eq("id",id).maybeSingle();
  if(error||!product) destination("indisponivel",id);
  if(product.sales_product_id) redirect(route+"/novo?editar="+id+"&comercial=1");
  const blingId=parseBlingId(form,id);
  if(product.pricing_mode!=="catalog"||!/^[A-Z0-9][A-Z0-9-]{2,59}$/.test(product.code)) destination("comercial_modo",id);
  const {data:offers,error:offerError}=await db.from("commerce_v2_offers")
    .select("regular_price_cents,currency").eq("product_id",id).limit(2);
  if(offerError||offers?.length!==1||offers[0].currency!=="BRL"||!Number.isSafeInteger(offers[0].regular_price_cents)||offers[0].regular_price_cents<=0) destination("comercial_preco",id);
  const {data:matches,error:matchError}=await db.from("products").select("id,code,active,checkout_enabled,name")
    .ilike("code",product.code).limit(2);
  if(matchError||!matches||matches.length>1) destination("comercial_conflito",id);
  let saleId=matches[0]?.id;
  if(saleId && (matches[0].code!==product.code||matches[0].active||matches[0].checkout_enabled||matches[0].name!==product.name)) destination("comercial_conflito",id);
  if(!saleId){
    const {data:created,error:createError}=await db.from("products").insert({
      code:product.code,name:product.name,description:product.description,
      product_type:product.product_type==="service"?"service":product.product_type==="course"?"course":"digital",
      price_cents:offers[0].regular_price_cents,currency:"BRL",bling_product_id:blingId,active:false,checkout_enabled:false
    }).select("id").single();
    if(createError||!created) destination("comercial_salvar",id);
    saleId=created.id;
  }
  const {data:configured,error:configError}=await db.from("products").update({bling_product_id:blingId}).eq("id",saleId).eq("code",product.code).eq("active",false).eq("checkout_enabled",false).select("id").maybeSingle();
  if(configError||!configured) destination("bling_salvar",id);
  const {data:linked,error:linkError}=await db.from("commerce_v2_products")
    .update({sales_product_id:saleId}).eq("id",id).eq("code",product.code).eq("pricing_mode","catalog").is("sales_product_id",null).select("id").maybeSingle();
  if(linkError||!linked) destination("comercial_salvar",id);
  revalidatePath(route);
  redirect(route+"/novo?editar="+id+"&comercial=1");
}

/** Controle explícito de novas cobranças; não revoga entregas existentes. */
export async function setCommerceCheckout(form: FormData) {
  await requireAdmin();
  const id=read(form,"id",36), operation=read(form,"operation",3);
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||!["on","off"].includes(operation)) destination("checkout_requisitos");
  const db=getSupabaseAdmin();
  const {data:product,error}=await db.from("commerce_v2_products").select("code,product_type,pricing_mode,sales_product_id,student_delivery_active").eq("id",id).maybeSingle();
  if(error||!product?.sales_product_id||product.pricing_mode!=="catalog") destination("checkout_requisitos",id);
  const {data:sale,error:saleError}=await db.from("products").select("id,code,active,checkout_enabled,bling_product_id,currency").eq("id",product.sales_product_id).maybeSingle();
  if(saleError||!sale||sale.code.toLowerCase()!==product.code.toLowerCase()) destination("checkout_requisitos",id);
  if(operation==="on"){
    if(form.get("confirmed")!=="yes"||sale.currency!=="BRL"||!Number.isSafeInteger(sale.bling_product_id)||sale.bling_product_id<=0) destination("checkout_requisitos",id);
    const {data:offers,error:offerError}=await db.from("commerce_v2_offers").select("regular_price_cents,currency,promotional_price_cents,promo_starts_on,promo_ends_on").eq("product_id",id).limit(2);
    if(offerError||offers?.length!==1) destination("checkout_requisitos",id);
    const offer=offers[0];
    if(offer.currency!=="BRL"||!Number.isSafeInteger(offer.regular_price_cents)||offer.regular_price_cents<=0||(offer.promotional_price_cents!=null&&(!Number.isSafeInteger(offer.promotional_price_cents)||offer.promotional_price_cents<=0||offer.promotional_price_cents>=offer.regular_price_cents||!validDay(offer.promo_starts_on??"")||!validDay(offer.promo_ends_on??"")||offer.promo_starts_on>offer.promo_ends_on))) destination("checkout_requisitos",id);
    if(product.product_type==="ebook"){
      const {data:materials,error:materialError}=await db.from("commerce_v2_product_materials").select("material_id,release_mode").eq("product_id",id);
      if(materialError||!materials?.length||materials.some(m=>m.release_mode!=="after_payment")) destination("checkout_requisitos",id);
      const ids=[...new Set(materials.map(m=>m.material_id))];
      const {data:available,error:availableError}=await db.from("commerce_v2_materials").select("id").in("id",ids).eq("is_archived",false).eq("available_to_student",true);
      if(availableError||available?.length!==ids.length) destination("checkout_requisitos",id);
    }
  }
  const {data:updated,error:updateError}=await db.rpc("set_commerce_checkout_atomic",{
    p_catalog_id:id,p_sale_id:sale.id,p_expected_enabled:sale.checkout_enabled,p_enable:operation==="on"
  });
  if(updateError||updated!==true) destination("checkout_salvar",id);
  revalidatePath(route);
  revalidatePath(route+"/novo");
  redirect(route+"/novo?editar="+id+"&checkout="+operation);
}
