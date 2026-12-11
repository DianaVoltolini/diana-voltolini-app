import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import styles from "./sidebar.module.css";

const sources=[
 {kind:"suggestion",table:"fiscal_content_suggestions",column:"id",label:"Visualize as novas sugestões",href:"/torre/sugestoes"},
 {kind:"analysis",table:"fiscal_analysis_requests",column:"id",label:"Novas solicitações de Análise Fiscal Individual",href:"/torre/analises-fiscais"},
 {kind:"complementary",table:"fiscal_analysis_complementary",column:"request_id",label:"Novos formulários complementares recebidos",href:"/torre/analises-fiscais"},
 {kind:"payment",table:"orders",column:"id",label:"Pagamentos confirmados",href:"/torre/financeiro?status=paid"},
 {kind:"diagnostic",table:"diagnostics",column:"id",label:"Novos diagnósticos contratados",href:"/torre/diagnosticos"},
 {kind:"pending_order",table:"orders",column:"id",label:"Pedidos aguardando pagamento",href:"/torre/pendencias"},
 {kind:"pending_diagnostic",table:"diagnostics",column:"id",label:"Diagnósticos com pendências",href:"/torre/pendencias"},
 {kind:"subscription",table:"fiscal_subscription_invoices",column:"id",label:"Novas assinaturas confirmadas",href:"/torre/assinaturas"},
 {kind:"renewal",table:"fiscal_subscription_invoices",column:"id",label:"Renovações de assinaturas confirmadas",href:"/torre/assinaturas"},
] as const;
type Source=typeof sources[number];
async function unread(source:Source,userId:string){
 const db=getSupabaseAdmin();const keys:string[]=[];
 for(let offset=0;;offset+=200){
  const invoice=source.kind==="subscription"||source.kind==="renewal";
  let query=db.from(source.table).select(source.kind==="diagnostic"?"id,orders!inner(status,paid_at)":invoice?"id,subscription_id,paid_at,orders!inner(status)":source.kind==="pending_diagnostic"?"id,status":source.column).order(source.column).range(offset,offset+199);
  if(source.kind==="suggestion") query=query.eq("status","pending");
  else if(source.kind==="payment") query=query.eq("status","paid").gte("paid_at","2026-12-11T13:51:18Z");
  else if(source.kind==="diagnostic") query=query.eq("orders.status","paid").gte("orders.paid_at","2026-12-11T13:51:18Z").neq("status","cancelled");
  else if(source.kind==="pending_order") query=query.eq("status","pending");
  else if(source.kind==="pending_diagnostic") query=query.in("status",["awaiting_questionnaire","awaiting_documents","client_action_required","documents_received","under_review","awaiting_approval"]);
  else if(invoice) query=query.eq("status","paid").eq("orders.status","paid").gte("paid_at","2026-12-11T13:51:18Z");
  else query=query.gte("created_at","2026-12-11T13:51:18Z");
  const {data,error}=await query;if(error)throw error;
  const rows=(data??[]) as unknown as Record<string,unknown>[];
  let selected=rows;
  if(invoice){
   const classified=await Promise.all(rows.map(async row=>{
    const {data:first,error:firstError}=await db.from("fiscal_subscription_invoices").select("id").eq("subscription_id",String(row.subscription_id)).eq("status","paid").not("paid_at","is",null).order("paid_at",{ascending:true}).order("id",{ascending:true}).limit(1).maybeSingle();
    if(firstError)throw firstError;
    if(!first)throw Error("Histórico de assinatura indisponível");
    return {row,isFirst:first.id===row.id};
   }));
   selected=classified.filter(item=>item.isFirst===(source.kind==="subscription")).map(item=>item.row);
  }
  const batch=selected.map(row=>source.kind+":"+String(row[source.column])+(source.kind==="pending_diagnostic"?":"+String(row.status):""));
  if(batch.length){const {data:reads,error:readError}=await db.from("torre_notification_reads").select("event_key").eq("admin_id",userId).in("event_key",batch);if(readError)throw readError;const seen=new Set((reads??[]).map(row=>row.event_key));keys.push(...batch.filter(key=>!seen.has(key)));}
  if(rows.length<200)break;
 }
 return keys;
}
async function openNotification(formData:FormData){
 "use server";
 const {userId}=await requireAdmin();const source=sources.find(item=>item.kind===formData.get("kind"));if(!source)throw Error("Notificação inválida");
 const keys=await unread(source,userId);
 for(let i=0;i<keys.length;i+=200){const {error}=await getSupabaseAdmin().from("torre_notification_reads").upsert(keys.slice(i,i+200).map(event_key=>({admin_id:userId,event_key})),{onConflict:"admin_id,event_key",ignoreDuplicates:true});if(error)throw error;}
 revalidatePath("/torre","layout");redirect(source.href);
}
export default async function TorreNotifications(){
 const {userId}=await requireAdmin();
 const results=await Promise.all(sources.map(async source=>{try{return {...source,count:(await unread(source,userId)).length,failed:false};}catch{return {...source,count:0,failed:true};}}));
 const total=results.reduce((sum,item)=>sum+item.count,0);
 return <details className={styles.notifications}>
 <summary aria-label={total?"Notificações: "+total+" não lidas":"Notificações"} className={styles.bell}>
 <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
 {total>0&&<span className={styles.notificationCount}>{total>99?"99+":total}</span>}</summary>
 <div className={styles.notificationPanel}><strong>Notificações</strong>
 {results.filter(item=>item.count>0).map(item=><form key={item.kind} action={openNotification}><input type="hidden" name="kind" value={item.kind}/><button type="submit" className={styles.notificationLink} style={{background:"transparent",borderLeft:0,borderRight:0,borderBottom:0,width:"100%",textAlign:"left",cursor:"pointer"}}><span>{item.label}</span><small>{item.count} {item.count===1?"nova ocorrência":"novas ocorrências"}</small></button></form>)}
 {results.some(item=>item.failed)?<p>Não foi possível consultar todas as notificações.</p>:!total&&<p>Nenhuma nova notificação.</p>}
 </div></details>;
}
