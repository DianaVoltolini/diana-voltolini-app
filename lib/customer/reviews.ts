import "server-only";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {orderReviewTarget,uniqueReviewTargets,type ReviewTarget,type ReviewReceipt,type ReviewFields} from "./review-form";

// Historical paid purchases remain eligible even when material access expires.
// Personal services retain their existing completion requirement.
export async function getCustomerReviews(uid:string):Promise<{targets:ReviewTarget[];receipts:ReviewReceipt[]}>{
 const db=getSupabaseAdmin();
 const [ordersResult,analysisResult,diagnosticResult,orderReviewResult,analysisReviewResult]=await Promise.all([
  db.from("orders").select("id,product_id,paid_at").eq("user_id",uid).eq("status","paid").not("paid_at","is",null).order("paid_at",{ascending:false}).limit(500),
  db.from("fiscal_analysis_requests").select("id,protocol").eq("user_id",uid).eq("status","completed").not("paid_at","is",null).order("created_at",{ascending:false}).limit(500),
  db.from("diagnostics").select("order_id,code").eq("user_id",uid).eq("status","completed").limit(500),
  db.from("customer_order_feedback").select("order_id,scope_key,rating").eq("user_id",uid).limit(500),
  db.from("fiscal_analysis_feedback").select("request_id,rating").eq("user_id",uid).limit(500)
 ]);
 if([ordersResult,analysisResult,diagnosticResult,orderReviewResult,analysisReviewResult].some(result=>result.error))throw new Error("Não foi possível consultar avaliações.");
 const orders=ordersResult.data??[];
 const orderIds=new Set(orders.map(o=>o.id));
 const productIds=[...new Set(orders.map(o=>o.product_id))];
 const {data:products,error:productsError}=productIds.length?await db.from("products").select("id,code,name").in("id",productIds):{data:[],error:null};
 if(productsError)throw productsError;
 const productMap=new Map((products??[]).map(p=>[p.id,p]));
 const completedDiagnostics=new Map((diagnosticResult.data??[]).filter(d=>d.order_id).map(d=>[d.order_id,d.code??"Atendimento"]));
 const analysisIds=(analysisResult.data??[]).map(a=>a.id);
 const quotes=analysisIds.length?await db.from("fiscal_analysis_quotes").select("request_id,order_id").in("request_id",analysisIds).eq("status","accepted"):{data:[],error:null};
 if(quotes.error)throw quotes.error;
 const paidAnalyses=new Set((quotes.data??[]).filter(q=>orderIds.has(q.order_id)).map(q=>q.request_id));
 const raw:ReviewTarget[]=[];
 for(const analysis of analysisResult.data??[]){
  if(paidAnalyses.has(analysis.id))raw.push({kind:"analysis",id:analysis.id,key:"analysis:"+analysis.id,scopeKey:"analysis:"+analysis.id,label:"Análise Fiscal Individual · "+(analysis.protocol??analysis.id.slice(0,8))});
 }
 for(const order of orders){
  const product=productMap.get(order.product_id);
  if(!product)continue;
  const target=orderReviewTarget(order,product,completedDiagnostics);
  if(target)raw.push(target);
 }
 const targets=uniqueReviewTargets(raw);
 const ratings=new Map<string,number>();
 for(const review of orderReviewResult.data??[])ratings.set(review.scope_key,review.rating);
 for(const review of analysisReviewResult.data??[])ratings.set("analysis:"+review.request_id,review.rating);
 return {targets:targets.filter(t=>!ratings.has(t.scopeKey)),receipts:targets.flatMap(t=>{
  const rating=ratings.get(t.scopeKey);
  return rating===undefined?[]:[{key:t.key,label:t.label,rating}];
 })};
}

export async function insertCustomerReview(uid:string,target:ReviewTarget,fields:ReviewFields):Promise<"obrigada"|"existente"|"erro">{
 const db=getSupabaseAdmin();
 // target is generated from the authenticated customer's eligible purchases, never from a browser-supplied product ID.
 const result=target.kind==="analysis"?await db.from("fiscal_analysis_feedback").insert({request_id:target.id,user_id:uid,...fields}):
  await db.from("customer_order_feedback").insert({order_id:target.id,user_id:uid,...fields});
 if(result.error){
  if(result.error.code==="23505")return "existente";
  console.error("[customer-feedback] insert failed",{code:result.error.code});
  return "erro";
 }
 return "obrigada";
}
