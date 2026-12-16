// app/api/ebooks/ibs-cbs-na-pratica/download/route.ts
import { NextRequest, NextResponse } from "next/server";
import { getEbookPurchaseAccess, ENCOUNTER_PRODUCT_CODE } from "@/lib/ebooks/purchase-access";
import { purchasedEncounterAccess } from "@/lib/encounters/access";
import {getOrderEncounterSchedules} from "@/lib/encounters/classes";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The uploaded Storage screenshot shows a bucket URL ending in "digital-products%203.".
 // Keep both exact known names to accommodate the actual uploaded bucket,
 // without granting public access to either location.
const BUCKETS = ["digital-products", "digital-products 3."] as const;
const OBJECT_PATH = "ebooks/ibs-cbs-na-pratica/Ebook_IBS_CBS_na_Pratica_Diana_Voltolini.pdf";
const PRODUCT_CODE = "EBOOK-IBSCBS-001";

function denied(status: number) {
  return NextResponse.json(
    { error: status === 401 ? "Entre na Área do Cliente para acessar o e-book." : "Download não autorizado." },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(request: NextRequest) {
  const client = await createClient();
  const { data: claims, error: authError } = await client.auth.getClaims();
  const userId = typeof claims?.claims?.sub === "string" ? claims.claims.sub : null;
  if (authError || !userId) return denied(401);

  try {
    const admin = getSupabaseAdmin();
    const { data: product, error: productError } = await admin
      .from("products").select("id").eq("code", PRODUCT_CODE).eq("active", true).maybeSingle();
    if (productError) throw productError;
    if (!product) return denied(403);

    const access = await getEbookPurchaseAccess(userId);
    const fromEncounter = request.nextUrl.searchParams.get("origem") === "encontro";
    if (fromEncounter) {
      // No encontro, o prazo é exclusivo da própria compra: outra aquisição
      // do e-book não prolonga o acesso aos materiais do encontro.
      const {data: encounter, error: encounterError} = await admin.from("products")
        .select("id").eq("code", ENCOUNTER_PRODUCT_CODE).maybeSingle();
      if (encounterError || !encounter) return denied(403);
      const {data: encounterOrders,error: encounterOrdersError} = await admin.from("orders")
        .select("id,product_id,paid_at,created_at,access_days").eq("user_id",userId)
        .eq("product_id",encounter.id).eq("status","paid").not("paid_at","is",null)
        .order("paid_at",{ascending:false}).limit(100);
      if (encounterOrdersError) throw encounterOrdersError;
      if (!(encounterOrders??[]).length) return denied(403);
      const {schedules,classes}=await getOrderEncounterSchedules(encounterOrders??[],[{id:encounter.id,code:ENCOUNTER_PRODUCT_CODE}]);
      if (!(encounterOrders??[]).some(order=>(classes.get(order.id)?.class_number??1)===1&&purchasedEncounterAccess(order,schedules.get(order.id)).active)) return NextResponse.json(
        {error:"O período de acesso ao e-book incluído no encontro foi encerrado."},
        {status:403,headers:{"Cache-Control":"no-store"}}
      );
    } else if (!access.hasDirectEbookOrder) {
      return denied(403);
    } else if (!access.directEbookActive) return NextResponse.json(
      { error: "O período de acesso ao seu e-book foi encerrado." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
    const isDownload = request.nextUrl.searchParams.get("mode") !== "view";

    // Prefere sempre a versão publicada na Torre, inclusive para compradores antigos.
    // Enquanto não houver publicação, mantém a entrega existente sem interrupção.
    const { data: configured, error: deliveryError } = await admin.from("product_deliveries")
      .select("material_name,storage_bucket,storage_path,version")
      .eq("product_id", product.id).maybeSingle();
    if (deliveryError) throw deliveryError;
    if (configured?.storage_bucket && configured.storage_path && configured.version > 0) {
      const safeName=(configured.material_name || "ebook-ibs-cbs").replace(/[^a-zA-Z0-9À-ÿ _.-]/g,"").trim().slice(0,100) + ".pdf";
      const {data:updated,error:updatedError}=await admin.storage.from(configured.storage_bucket)
        .createSignedUrl(configured.storage_path,60,{download:isDownload ? safeName : undefined});
      if(updatedError || !updated?.signedUrl) {
        console.error("Arquivo atualizado indisponível:",updatedError);
        return NextResponse.json({error:"A versão atual do material está temporariamente indisponível."},
          {status:503,headers:{"Cache-Control":"no-store"}});
      }
      return NextResponse.redirect(updated.signedUrl,{status:303,headers:{
        "Cache-Control":"no-store, private","Referrer-Policy":"no-referrer"
      }});
    }

    for (const bucket of BUCKETS) {
      const { data, error: storageError } = await admin.storage.from(bucket)
        .createSignedUrl(OBJECT_PATH, 60, {
          download: isDownload ? "Ebook_IBS_CBS_na_Pratica_Diana_Voltolini.pdf" : undefined,
        });
      if (!storageError && data?.signedUrl) {
        return NextResponse.redirect(data.signedUrl, {
          status: 303,
          headers: { "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer" },
        });
      }
      // Only log server-side diagnostics; do not expose storage details to customers.
      console.error("Falha na assinatura do arquivo privado do e-book:", {
        bucket, path: OBJECT_PATH, code: storageError?.name, message: storageError?.message,
      });
    }

    return NextResponse.json(
      { error: "O arquivo está temporariamente indisponível." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Falha ao validar direito de acesso ao e-book:", error);
    return NextResponse.json({ error: "Não foi possível verificar o acesso ao e-book." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
