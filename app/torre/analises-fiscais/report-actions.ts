"use server";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {fiscalUuid} from "@/lib/fiscal/analysis-service";
import {notifyFiscalAnalysisService} from "@/lib/fiscal/analysis-notifications";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";

export async function saveFiscalReport(form:FormData){
 await requireAdmin();
 const id=String(form.get("request_id")??"");
 if(!fiscalUuid(id))redirect("/torre/analises-fiscais");
 const path="/torre/analises-fiscais/"+id;
 const title=String(form.get("title")??"").trim();
 const body=String(form.get("body")??"").trim();
 if(!title||title.length>200||body.length<10||body.length>100000)redirect(path+"?erro=relatorio_validacao");
 const {data,error}=await getSupabaseAdmin().rpc("save_fiscal_analysis_report",{p_request_id:id,p_title:title,p_body:body,p_publish:false,p_expected_updated_at:String(form.get("version")??"")||null});
 if(error||!data)redirect(path+"?erro=relatorio_salvar");
 revalidatePath(path);
 redirect(path+"?relatorio=salvo");
}
export async function publishFiscalReport(form:FormData){
 const {userId}=await requireAdmin();
 const id=String(form.get("request_id")??"");
 if(!fiscalUuid(id))redirect("/torre/analises-fiscais");
 const path="/torre/analises-fiscais/"+id;
 const db=getSupabaseAdmin();
 const {data,error}=await db.rpc("save_fiscal_analysis_report",{p_request_id:id,p_title:"",p_body:"",p_publish:true,p_expected_updated_at:String(form.get("version")??"")||null});
 if(error||!data)redirect(path+"?erro=relatorio_enviar");
 await db.from("fiscal_analysis_events").insert({request_id:id,actor_user_id:userId,event_type:"service_status_changed",detail:{to:"completed",delivery:"markdown"}}).then(({error})=>{if(error)console.error("[fiscal-report] event",error.code)});
 await notifyFiscalAnalysisService(id,"status_completed").catch(error=>console.error("[fiscal-report] notification",error));
 revalidatePath(path);
 revalidatePath("/painel/analises-fiscais/"+id);
 revalidatePath("/painel/analises-fiscais");
 revalidatePath("/painel/minhas-compras");
 revalidatePath("/torre/analises-fiscais");
 redirect(path+"?relatorio=enviado");
}
