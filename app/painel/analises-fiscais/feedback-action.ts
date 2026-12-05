"use server";

import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {getFiscalClientRequest,fiscalUuid} from "@/lib/fiscal/analysis-service";

export async function submitFiscalAnalysisFeedback(form:FormData){
 const id=String(form.get("request_id")??"");
 if(!fiscalUuid(id))redirect("/painel/analises-fiscais");
 const page="/painel/analises-fiscais/"+id;
 const found=await getFiscalClientRequest(id);
 if(!found||found.request.status!=="completed"||!found.request.paid_at)redirect(page+"?avaliacao=indisponivel");
 const rating=Number(form.get("rating"));
 const comment=String(form.get("comment")??"").trim();
 if(!Number.isInteger(rating)||rating<1||rating>5||comment.length<10||comment.length>2000){
  redirect(page+"?avaliacao=validacao");
 }
 const allowPublication=form.get("allow_publication")==="yes";
 const allowNamePublication=allowPublication&&form.get("allow_name_publication")==="yes";
 const db=getSupabaseAdmin();
 const {error}=await db.from("fiscal_analysis_feedback").insert({
  request_id:id,user_id:found.uid,rating,comment,
  allow_publication:allowPublication,allow_name_publication:allowNamePublication
 });
 if(error){
  if(error.code==="23505")redirect(page+"?avaliacao=existente");
  console.error("[fiscal-analysis-feedback] insert failed",{requestId:id,code:error.code});
  redirect(page+"?avaliacao=erro");
 }
 revalidatePath(page);
 redirect(page+"?avaliacao=obrigada");
}
