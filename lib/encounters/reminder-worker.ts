// lib/encounters/reminder-worker.ts
import "server-only";
import nodemailer from "nodemailer";
import {getSupabaseAdmin} from "@/lib/supabase/admin";

import {encounterHours,encounterDetailHref,FIRST_ENCOUNTER_CODE,purchasedEncounterAccess} from "./access";
import {getEncounterSchedules} from "./schedules";

const BASE_URL="https://app.dianavoltolini.com.br";
const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]??char));
const emailOk=(email:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

function localDate(){
  const parts=new Intl.DateTimeFormat("en-US",{
    timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit",
  }).formatToParts(new Date());
  const dateParts=Object.fromEntries(parts.map(part=>[part.type,part.value]));
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
}

function smtpTransport(){
  const host=process.env.SMTP_HOST;
  const user=process.env.SMTP_USER;
  const pass=process.env.SMTP_PASS;
  const from=process.env.SMTP_FROM_EMAIL||user;
  const port=Number(process.env.SMTP_PORT||587);
  if(!host||!user||!pass||!from||!Number.isInteger(port)||port<=0)
    throw new Error("SMTP do portal não configurado.");
  const secure=process.env.SMTP_SECURE==="true"||process.env.SMTP_SECURE==="1"||port===465;
  return {transport:nodemailer.createTransport({
    host,port,secure,auth:{user,pass},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000,
  }),from};
}

export async function sendEncounterReminders(){
  // Somente a véspera de cada agenda cadastrada, no horário de Brasília.
  const tomorrow=new Date(localDate()+"T12:00:00Z");
  tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
  const tomorrowDate=tomorrow.toISOString().slice(0,10);
  const db=getSupabaseAdmin();
  const {data:links,error:linksError}=await db.from("commerce_v2_products").select("sales_product_id")
    .eq("product_type","online_event").not("sales_product_id","is",null);
  if(linksError)throw linksError;
  const ids=(links??[]).map(link=>link.sales_product_id);
  if(!ids.length)return {eligible:0,sent:0,failed:0,skipped:"outside_window"};
  const {data:products,error:productError}=await db.from("products").select("id,code,name").in("id",ids);
  if(productError)throw productError;
  const schedules=await getEncounterSchedules(products??[]);
  const events=(products??[]).filter(p=>schedules.get(p.id)?.event_date===tomorrowDate);
  if(!events.length)return {eligible:0,sent:0,failed:0,skipped:"outside_window"};
  const orders=[];
  for(let offset=0;;offset+=200){
    const {data,error}=await db.from("orders").select("id,product_id,user_id,customer_email,customer_name,paid_at,created_at,access_days")
      .in("product_id",events.map(p=>p.id)).eq("status","paid").not("paid_at","is",null).order("id").range(offset,offset+199);
    if(error)throw error;
    orders.push(...(data??[]));
    if((data??[]).length<200)break;
  }
  if(!orders.length)return {eligible:0,sent:0,failed:0};
  const known=new Map<string,{attendee_name:string;user_id:string}>();
  for(let offset=0;offset<orders.length;offset+=200){
    const {data,error}=await db.from("encounter_attendance_confirmations").select("order_id,attendee_name,user_id")
      .in("order_id",orders.slice(offset,offset+200).map(o=>o.id)).eq("attendance_status","confirmed")
      .eq("reminder_opt_in",true).not("terms_acknowledged_at","is",null);
    if(error)throw error;
    for(const row of data??[])known.set(row.order_id,row);
  }
  if(!known.size)return {eligible:0,sent:0,failed:0};
  const {transport,from}=smtpTransport();
  let sent=0,failed=0,eligible=0;
  try{
    for(const order of orders){
      const event=events.find(p=>p.id===order.product_id);
      const schedule=schedules.get(order.product_id);
      const confirmation=known.get(order.id);
      if(!event||!schedule||!order.user_id||confirmation?.user_id!==order.user_id||!purchasedEncounterAccess(order,schedule).active)continue;
      // Preserve the historical key for the initial event; future events have their own key per date.
      const KEY=event.code===FIRST_ENCOUNTER_CODE&&schedule.event_date==="2027-01-21"?"enc-rt-2027-one-day-before":"encounter-one-day-before-"+schedule.event_date;
      const EVENT_TITLE=event.name;
      const EVENT_DATE=schedule.event_date.split("-").reverse().join("/")+", das "+encounterHours(schedule)+" (horário de Brasília)";
      const EVENT_URL=BASE_URL+encounterDetailHref(order.id);
      if(!order.customer_email||!emailOk(order.customer_email))continue;
      eligible++;
      const {data:reservation,error:reservationError}=await db.from("encounter_reminder_dispatches")
        .upsert({order_id:order.id,reminder_key:KEY,status:"reserved"},
          {onConflict:"order_id,reminder_key",ignoreDuplicates:true})
        .select("order_id").maybeSingle();
      if(reservationError)throw reservationError;
      if(!reservation)continue; // já reservado ou enviado: prevenir duplicidade
      const recipient=order.customer_email.trim();
      const firstName=(known.get(order.id)?.attendee_name||order.customer_name||"Participante").trim();
      const subject="Lembrete: seu encontro online acontece amanhã, "+schedule.event_date.slice(5).split("-").reverse().join("/");
      const body=`Olá, ${firstName}!\n\nSeu encontro ${EVENT_TITLE} acontece amanhã, ${EVENT_DATE}.\n\nConsulte a Área do Cliente para conferir as orientações de participação.\n${EVENT_URL}\n\nEste lembrete foi enviado porque você autorizou o recebimento na Área do Cliente.\n\nDiana Voltolini`;
      let status:"sent"|"failed"="failed",reason:string|null=null;
      try{
        const outcome=await transport.sendMail({
          from:{name:process.env.SMTP_FROM_NAME||"Diana Voltolini",address:from},
          to:recipient,subject,text:body,
          html:`<div style="font-family:Arial,sans-serif;color:#102033;max-width:640px;margin:auto;padding:25px"><h2>${escapeHtml(subject)}</h2><p>Olá!</p><p>O encontro <strong>${escapeHtml(EVENT_TITLE)}</strong> será amanhã, <strong>${escapeHtml(EVENT_DATE)}</strong>.</p><p>Confira as orientações em sua Área do Cliente.</p><p><a href="${EVENT_URL}" style="display:inline-block;padding:14px 19px;background:#c9a227;color:#102033;text-decoration:none;border-radius:6px">Acessar meu encontro</a></p><p>Este lembrete foi solicitado por você na Área do Cliente.</p></div>`,
        });
        if(!outcome.accepted.some(x=>(typeof x==="string"?x:x.address).toLowerCase()===recipient.toLowerCase()))
          throw new Error("Destinatário não aceito pelo SMTP.");
        status="sent";sent++;
      }catch(error){
        failed++;
        reason=error instanceof Error?error.message:"Falha SMTP não identificada";
        console.error("[encounter-reminder] Erro de envio",{orderId:order.id,reason});
      }
      const {error:finalError}=await db.from("encounter_reminder_dispatches")
        .update({status,sent_at:status==="sent"?new Date().toISOString():null,
          error_message:reason?.slice(0,500)??null,updated_at:new Date().toISOString()})
        .eq("order_id",order.id).eq("reminder_key",KEY);
      if(finalError)throw finalError;
    }
  }finally{transport.close();}
  return {eligible,sent,failed};
}
