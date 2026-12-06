import {getFiscalClientRequest} from "@/lib/fiscal/analysis-service";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {buildFiscalReportPdf} from "@/lib/fiscal/analysis-report-pdf";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 const found=await getFiscalClientRequest(id);
 if(!found||found.request.status!=="completed")return new Response(null,{status:404});
 const {data:report,error}=await getSupabaseAdmin().from("fiscal_analysis_reports").select("title,body,published_at").eq("request_id",id).not("published_at","is",null).maybeSingle();
 if(error||!report)return new Response(null,{status:404});
 const protocol=found.request.protocol??id.slice(0,8);
 const bytes=await buildFiscalReportPdf({title:report.title,body:report.body,protocol,publishedAt:report.published_at});
 return new Response(new Uint8Array(bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="Analise-'+protocol.replace(/[^a-zA-Z0-9_-]/g,"_")+'.pdf"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
