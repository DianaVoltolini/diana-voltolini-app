"use server";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {readPublication,readSettings,readPublicProduct} from "@/lib/customer/testimonial-publication";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";

const destination="/torre/avaliacoes";
function result(status:string){revalidatePath(destination);redirect(destination+"?publicacao="+status);}
export async function saveTestimonialSettings(form:FormData){
 await requireAdmin();
 const db=getSupabaseAdmin();
 const {error}=await db.from("testimonial_settings").upsert({id:1,...readSettings(form),updated_at:new Date().toISOString()},{onConflict:"id"});
 result(error?"erro":"configurada");
}
export async function saveTestimonialPublication(form:FormData){
 await requireAdmin();
 const source=form.get("source");
 const id=String(form.get("id")??"");
 if((source!=="order"&&source!=="analysis"&&source!=="public")||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return result("invalida");
 const db=getSupabaseAdmin();
 const table=source==="order"?"customer_order_feedback":source==="analysis"?"fiscal_analysis_feedback":"public_testimonial_feedback";
 const {data:review,error}=await db.from(table).select("id,allow_publication,allow_name_publication,reviewer_name").eq("id",id).maybeSingle();
 if(error||!review)return result("invalida");
 let productCode:string|null="analise-fiscal-individual";
 if(source==="order"){
  const {data:sourceOrder,error:sourceError}=await db.from("customer_order_feedback").select("order_id").eq("id",id).maybeSingle();
  if(sourceError||!sourceOrder)return result("erro");
  const {data:order,error:orderError}=await db.from("orders").select("product_id").eq("id",sourceOrder.order_id).maybeSingle();
  if(orderError||!order)return result("erro");
  const {data:product,error:productError}=await db.from("products").select("code").eq("id",order.product_id).maybeSingle();
  if(productError||!product)return result("erro");
  productCode=product.code;
 }
 if(source==="public")productCode=readPublicProduct(form);
 const flags=readPublication(form,review,productCode);
 if(!flags)return result("invalida");
 const key=source==="order"?"order_feedback_id":source==="analysis"?"fiscal_feedback_id":"public_feedback_id";
 const {error:saveError}=await db.from("testimonial_publications").upsert({[key]:id,...flags,...(source==="public"?{public_product_code:productCode}:{}),updated_at:new Date().toISOString()},{onConflict:key});
 return result(saveError?"erro":"salva");
}
