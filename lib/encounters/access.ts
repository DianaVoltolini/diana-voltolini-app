// Prazo de encontros: pagamento confirmado libera o acesso antecipado;
// a data civil do encontro (Brasília) inicia a contagem do prazo contratado.
import {ebookAccessActive, EBOOK_ACCESS_DAYS, type PurchasedAccessOrder} from "../ebooks/access";

export type EncounterSchedule={event_date:string;starts_at:string;ends_at:string};
export const FIRST_ENCOUNTER_CODE="ENC-RT-2027-001";
export const FIRST_ENCOUNTER_SCHEDULE:EncounterSchedule={event_date:"2027-01-21",starts_at:"19:30",ends_at:"21:00"};

export function validEncounterSchedule(schedule:EncounterSchedule):boolean{
 const date=new Date(schedule.event_date+"T12:00:00Z");
 const time=/^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/;
 return /^\d{4}-\d{2}-\d{2}$/.test(schedule.event_date)&&Number.isFinite(date.getTime())&&
  date.toISOString().slice(0,10)===schedule.event_date&&time.test(schedule.starts_at)&&
  time.test(schedule.ends_at)&&schedule.starts_at.slice(0,5)<schedule.ends_at.slice(0,5);
}

export function purchasedEncounterAccess(order:PurchasedAccessOrder,schedule:EncounterSchedule|undefined,now=new Date()):{active:boolean;until:Date|null}{
 const paid=order.paid_at?new Date(order.paid_at):null;
 if(!paid||!Number.isFinite(paid.getTime())||paid>now||!schedule||!validEncounterSchedule(schedule))return {active:false,until:null};
 const days=order.access_days??EBOOK_ACCESS_DAYS;
 if(!Number.isInteger(days)||days<0||days>36500)return {active:false,until:null};
 if(days===0)return {active:true,until:null};
 const until=new Date(schedule.event_date+"T12:00:00Z");
 until.setUTCDate(until.getUTCDate()+days);
 return {active:ebookAccessActive(until,now),until};
}
export function encounterTimeLabel(time:string):string{
 const [hour,minute]=time.split(":");
 return Number(hour)+"h"+(minute==="00"?"":minute);
}
export function encounterHours(schedule:EncounterSchedule):string{
 return encounterTimeLabel(schedule.starts_at)+" às "+encounterTimeLabel(schedule.ends_at);
}
export function encounterDetailHref(id:string):string{return "/painel/encontro-online?pedido="+encodeURIComponent(id);}

// Mesma chave usada no envio e no acompanhamento administrativo da turma.
export function encounterReminderKey(code:string,eventDate:string):string{
 return code===FIRST_ENCOUNTER_CODE&&eventDate==="2027-01-21"?"enc-rt-2027-one-day-before":"encounter-one-day-before-"+eventDate;
}
