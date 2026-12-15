"use server";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {readPublication,readSettings} from "@/lib/customer/testimonial-publication";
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
 const {data:review,error}=await db.from(table).select(source==="order"?
  "id,order_id,allow_publication,allow_name_publication,reviewer_name":
  source==="analysis"?"id,request_id,allow_publication,allow_name_publication,reviewer_name":
  "id,experience_key,allow_publication,allow_name_publication,reviewer_name").eq("id",id).maybeSingle();
 if(error||!review)return result("invalida");
 let productCode:string|null="analise-fiscal-individual";
 if(source==="order"&&"order_id" in review){
  const {data:order,error:orderError}=await db.from("orders").select("product_id").eq("id",review.order_id).maybeSingle();
  if(orderError||!order)return result("erro");
  const {data:product,error:productError}=await db.from("products").select("code").eq("id",order.product_id).maybeSingle();
  if(productError||!product)return result("erro");
  productCode=product.code;
 }
 if(source==="public"&&"experience_key" in review)productCode=review.experience_key;
 const flags=readPublication(form,review,productCode);
 if(!flags)return result("invalida");
 const key=source==="order"?"order_feedback_id":source==="analysis"?"fiscal_feedback_id":"public_feedback_id";
 const {error:saveError}=await db.from("testimonial_publications").upsert({[key]:id,...flags,updated_at:new Date().toISOString()},{onConflict:key});
 return result(saveError?"erro":"salva");
}
