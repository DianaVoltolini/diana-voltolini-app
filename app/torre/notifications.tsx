import Link from "next/link";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import styles from "./sidebar.module.css";

export default async function TorreNotifications(){
 const notifications: {label:string;href:string;count:number}[]=[];
 let unavailable=false;
 try {
  const {count,error}=await getSupabaseAdmin().from("fiscal_content_suggestions").select("id",{count:"exact",head:true}).eq("status","pending");
  if(error) unavailable=true;
  else if(count) notifications.push({label:"Visualize as novas sugestões",href:"/torre/sugestoes",count});
 } catch {unavailable=true;}
 const total=notifications.reduce((sum,item)=>sum+item.count,0);
 return <details className={styles.notifications}>
  <summary aria-label={total? "Notificações: "+total+" pendentes":"Notificações"} className={styles.bell}>
   <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
   {total>0&&<span className={styles.notificationCount}>{total>99?"99+":total}</span>}
  </summary>
  <div className={styles.notificationPanel}><strong>Notificações</strong>
   {notifications.map(item=><Link key={item.href} href={item.href} className={styles.notificationLink}><span>{item.label}</span><small>{item.count} {item.count===1?"sugestão pendente":"sugestões pendentes"}</small></Link>)}
   {unavailable?<p>Não foi possível consultar as notificações.</p>:!total&&<p>Nenhuma nova notificação.</p>}
  </div>
 </details>;
}
