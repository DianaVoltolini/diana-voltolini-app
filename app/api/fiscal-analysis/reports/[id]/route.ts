import {requireAdmin} from "@/lib/auth/require-admin";
import {fiscalUuid,getFiscalClientRequest} from "@/lib/fiscal/analysis-service";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {buildFiscalReportPdf} from "@/lib/fiscal/analysis-report-pdf";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!fiscalUuid(id))return new Response(null,{status:404});
 const admin=new URL(request.url).searchParams.get("admin")==="1";
 let protocol:string;
 if(admin){
  try{await requireAdmin();}catch{return new Response(null,{status:404});}
  const {data:record,error}=await getSupabaseAdmin().from("fiscal_analysis_requests").select("protocol,paid_at,status").eq("id",id).maybeSingle();
  if(error||!record?.paid_at||!["paid","in_progress","awaiting_client","completed"].includes(record.status))return new Response(null,{status:404});
  protocol=record.protocol??id.slice(0,8);
 }else{
  const found=await getFiscalClientRequest(id);
  if(!found||found.request.status!=="completed")return new Response(null,{status:404});
  protocol=found.request.protocol??id.slice(0,8);
 }
 const query=getSupabaseAdmin().from("fiscal_analysis_reports").select("title,body,published_at,updated_at").eq("request_id",id);
 const {data:report,error}=await (admin?query:query.not("published_at","is",null)).maybeSingle();
 if(error||!report)return new Response(null,{status:404});
 const bytes=await buildFiscalReportPdf({title:report.title,body:report.body,protocol,publishedAt:report.published_at??report.updated_at,preview:!report.published_at});
 return new Response(new Uint8Array(bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+(!report.published_at?'Previa-':'')+'Analise-'+protocol.replace(/[^a-zA-Z0-9_-]/g,"_")+'.pdf"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
