"use server";

import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {parseReviewForm} from "@/lib/customer/review-form";
import {getFiscalClientRequest,fiscalUuid} from "@/lib/fiscal/analysis-service";

export async function submitFiscalAnalysisFeedback(form:FormData){
 const id=String(form.get("request_id")??"");
 if(!fiscalUuid(id))redirect("/painel/analises-fiscais");
 const page="/painel/analises-fiscais/"+id;
 const found=await getFiscalClientRequest(id);
 if(!found||found.request.status!=="completed"||!found.request.paid_at)redirect(page+"?avaliacao=indisponivel");
 const fields=parseReviewForm(form);
 if(!fields)redirect(page+"?avaliacao=validacao#avaliacao");
 const db=getSupabaseAdmin();
 const {error}=await db.from("fiscal_analysis_feedback").insert({
  request_id:id,user_id:found.uid,...fields
 });
 if(error){
  if(error.code==="23505")redirect(page+"?avaliacao=existente");
  console.error("[fiscal-analysis-feedback] insert failed",{requestId:id,code:error.code});
  redirect(page+"?avaliacao=erro");
 }
 revalidatePath(page);
 revalidatePath("/painel");
 revalidatePath("/torre/avaliacoes");
 redirect(page+"?avaliacao=obrigada#avaliacao");
}
