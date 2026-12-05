import "server-only";
import type { getSupabaseAdmin } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof getSupabaseAdmin>;
type LandingDelivery = { material_id: string | null; file_path: string | null };

export async function resolveLandingMaterial(db: Admin, landing: LandingDelivery) {
  if (!landing.material_id) {
    return landing.file_path ? { bucket: "marketing-deliveries", path: landing.file_path } : null;
  }

  const { data, error } = await db.from("commerce_v2_materials")
    .select("storage_path").eq("id", landing.material_id)
    .eq("file_mime", "application/pdf").eq("is_archived", false).maybeSingle();
  if (error || !data?.storage_path) return null;

  return { bucket: "commerce-v2-materials", path: data.storage_path };
}
