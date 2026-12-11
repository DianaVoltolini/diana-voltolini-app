import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import styles from "./sidebar.module.css";

async function pendingEvents(){
 const db=getSupabaseAdmin();
 const {data,error}=await db.from("fiscal_content_suggestions").select("id").eq("status","pending").limit(1000);
 if(error) throw error;
 return (data??[]).map(row=>"suggestion:"+row.id);
}
async function openSuggestions(){
 "use server";
 const {userId}=await requireAdmin();
 const keys=await pendingEvents();
 if(keys.length){
  const {error}=await getSupabaseAdmin().from("torre_notification_reads").upsert(keys.map(event_key=>({admin_id:userId,event_key})),{onConflict:"admin_id,event_key",ignoreDuplicates:true});
  if(error) throw error;
 }
 revalidatePath("/torre","layout");
 redirect("/torre/sugestoes");
}
export default async function TorreNotifications(){
 const {userId}=await requireAdmin();
 let total=0,unavailable=false;
 try{
  const keys=await pendingEvents();
  if(keys.length){
   const {data,error}=await getSupabaseAdmin().from("torre_notification_reads").select("event_key").eq("admin_id",userId).in("event_key",keys);
   if(error) throw error;
   const read=new Set((data??[]).map(row=>row.event_key));
   total=keys.filter(key=>!read.has(key)).length;
  }
 }catch{unavailable=true;}
 return <details className={styles.notifications}>
 <summary aria-label={total?"Notificações: "+total+" não lidas":"Notificações"} className={styles.bell}>
 <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
 {total>0&&<span className={styles.notificationCount}>{total>99?"99+":total}</span>}</summary>
 <div className={styles.notificationPanel}><strong>Notificações</strong>
 {total>0&&<form action={openSuggestions}><button type="submit" className={styles.notificationLink} style={{background:"transparent",borderLeft:0,borderRight:0,borderBottom:0,width:"100%",textAlign:"left",cursor:"pointer"}}><span>Visualize as novas sugestões</span><small>{total} {total===1?"nova sugestão":"novas sugestões"}</small></button></form>}
 {unavailable?<p>Não foi possível consultar as notificações.</p>:!total&&<p>Nenhuma nova notificação.</p>}
 </div></details>;
}
