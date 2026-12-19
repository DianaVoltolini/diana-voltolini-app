import "server-only";
import {getSupabaseAdmin} from "@/lib/supabase/admin";

export const fiscalAnalysisEmailEvents = ["fiscal_analysis_admin_message","fiscal_analysis_client_message","fiscal_analysis_client_file","fiscal_analysis_admin_file","fiscal_analysis_status_awaiting_client","fiscal_analysis_status_in_progress","fiscal_analysis_complementary_received","fiscal_analysis_status_completed","fiscal_analysis_quote_sent"] as const;
type EventKey = typeof fiscalAnalysisEmailEvents[number];
type Content = {subject:string;body:string;cta_label:string};
export function renderFiscalAnalysisText(value:string, variables:Record<string,string>){
 return value.replace(/\{\{\s*(\w+)\s*\}\}/g,(token,key:string)=>variables[key]??token);
}
export async function getFiscalAnalysisEmail(event:EventKey,fallback:Content,variables:Record<string,string>):Promise<Content>{
 let content=fallback;
 try {
  const {data,error}=await getSupabaseAdmin().from("marketing_email_templates")
    .select("subject,body,cta_label").eq("event_key",event).eq("kind","transactional").eq("active",true).maybeSingle();
  if(!error&&data?.subject?.trim()&&data.body?.trim()&&data.cta_label?.trim())content=data;
  else if(error)console.error("[fiscal-analysis-template] lookup failed",event,error.code);
 } catch {console.error("[fiscal-analysis-template] lookup failed",event);}
 return {subject:renderFiscalAnalysisText(content.subject,variables).replace(/[\r\n]/g," ").slice(0,180),
 body:renderFiscalAnalysisText(content.body,variables),cta_label:renderFiscalAnalysisText(content.cta_label,variables).slice(0,80)};
}
