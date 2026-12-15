"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {createClient} from "@/lib/supabase/server";
import {getCustomerReviews,insertCustomerReview} from "@/lib/customer/reviews";
import {parseReviewForm} from "@/lib/customer/review-form";

export async function submitCustomerFeedback(form:FormData){
 const auth=await createClient();
 const {data,error}=await auth.auth.getClaims();
 const uid=typeof data?.claims?.sub==="string"?data.claims.sub:null;
 if(error||!uid)redirect("/login");
 const key=String(form.get("target")??"");
 const fields=parseReviewForm(form);
 if(!fields)redirect("/painel?avaliacao=validacao#avaliacao");
 let outcome="erro";
 try {
  // Resolve the submitted target again on the server. Never trust a client-supplied owner or scope.
  const {targets}=await getCustomerReviews(uid);
  const target=targets.find(item=>item.key===key);
  outcome=target?await insertCustomerReview(uid,target,fields):"indisponivel";
  if(target?.kind==="analysis")revalidatePath("/painel/analises-fiscais/"+target.id);
 }catch(error){
  console.error("[customer-feedback] eligibility failure",error instanceof Error?error.message:"consulta");
 }
 revalidatePath("/painel");
 revalidatePath("/torre/avaliacoes");
 redirect("/painel?avaliacao="+outcome+"#avaliacao");
}
