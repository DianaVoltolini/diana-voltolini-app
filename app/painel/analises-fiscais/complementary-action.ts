"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getFiscalClientRequest,FISCAL_ACTIVE_STATUSES,fiscalUuid} from "@/lib/fiscal/analysis-service";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {notifyFiscalAnalysisService} from "@/lib/fiscal/analysis-notifications";
import {FISCAL_UFS,FISCAL_REGIMES} from "@/lib/fiscal/analysis-complementary";

export async function submitFiscalComplementary(form:FormData){
 const id=String(form.get("request_id")??"");
 if(!fiscalUuid(id))redirect("/painel/analises-fiscais");
 const path="/painel/analises-fiscais/"+id;
 const found=await getFiscalClientRequest(id);
 if(!found||!FISCAL_ACTIVE_STATUSES.some(s=>s===found.request.status))redirect(path+"?erro=situacao");
 const city=String(form.get("city")??"").trim();
 const uf=String(form.get("uf")??"");
 const tax_regime=String(form.get("tax_regime")??"");
 const details=String(form.get("details")??"").trim();
 if(city.length<2||city.length>120||!FISCAL_UFS.some(s=>s===uf)||!FISCAL_REGIMES.some(s=>s===tax_regime)||!details||details.length>10000)redirect(path+"?erro=complemento");
 const db=getSupabaseAdmin();
 const {error}=await db.from("fiscal_analysis_complementary").insert({request_id:id,user_id:found.uid,city,uf,tax_regime,details});
 if(error){
  if(error.code==="23505")redirect(path+"?complemento=1");
  redirect(path+"?erro=complemento_salvar");
 }
 await Promise.all([notifyFiscalAnalysisService(id,"client_message"),notifyFiscalAnalysisService(id,"complementary_received")].map(p=>p.catch(error=>console.error("[fiscal-complementary] Notification unavailable",error))));
 revalidatePath(path);
 revalidatePath("/torre/analises-fiscais/"+id);
 revalidatePath("/torre/analises-fiscais");
 redirect(path+"?complemento=1");
}
