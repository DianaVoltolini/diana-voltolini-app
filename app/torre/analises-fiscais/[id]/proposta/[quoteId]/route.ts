import {NextResponse} from "next/server";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {buildFiscalProposalPdf} from "@/lib/fiscal/analysis-proposal-pdf";

export const dynamic="force-dynamic";
type Props={params:Promise<{id:string;quoteId:string}>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function GET(_request:Request,{params}:Props){
 await requireAdmin();
 const {id,quoteId}=await params;
 if(!uuid.test(id)||!uuid.test(quoteId))return new NextResponse("Não encontrado",{status:404});
 const db=getSupabaseAdmin();
 const [{data:q,error:qe},{data:r,error:re}]=await Promise.all([
  db.from("fiscal_analysis_quotes").select("id,request_id,version,status,scope,notes,amount_cents,delivery_business_days,created_at,sent_at,valid_until").eq("id",quoteId).eq("request_id",id).maybeSingle(),
  db.from("fiscal_analysis_requests").select("id,protocol,customer_name").eq("id",id).maybeSingle()
 ]);
 if(qe||re||!q||!r)return new NextResponse("Não encontrado",{status:404});
 // Não exigir token do cliente, pois a Torre já confirmou a identidade administrativa.
 const data=await buildFiscalProposalPdf({
  protocol:r.protocol||r.id,customerName:r.customer_name,scope:q.scope,notes:q.notes,
  amountCents:q.amount_cents,deliveryBusinessDays:q.delivery_business_days,
  version:q.version,issuedAt:q.sent_at||q.created_at,validUntil:q.valid_until
 });
 return new NextResponse(new Uint8Array(data),{headers:{
  "Content-Type":"application/pdf",
  "Content-Disposition":'inline; filename="Proposta-'+(r.protocol||r.id)+'.pdf"',
  "Cache-Control":"private, no-store, max-age=0",
  "X-Content-Type-Options":"nosniff"
 }});
}
