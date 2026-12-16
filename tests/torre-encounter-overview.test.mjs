import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
function load(path,require=()=>{throw Error("unexpected import")}){
 const exports={};vm.runInNewContext(ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require,Date,Intl,URL});return exports;
}
const ebook=load("lib/ebooks/access.ts");
const access=load("lib/encounters/access.ts",()=>ebook);
const parse=load("lib/commerce-v2/encounter-link.ts");
const tower=load("lib/encounters/tower-data.ts",name=>name==="server-only"?{}:name==="./access"?access:name==="./classes"?{listEncounterClasses:async()=>[],usesLegacyConfiguration:t=>!t||t.class_number===1&&t.is_open}:name.includes("encounter-link")?parse:{});
const schedule={event_date:"2027-01-21",starts_at:"19:30:00",ends_at:"21:00:00"};
const event={id:"p1",code:"ENC-RT-2027-001",name:"Primeira turma",schedule,catalog:{id:"catalog1"}};
const order={id:"order1",product_id:"p1",user_id:"user1",customer_email:"teste@example.com",status:"paid",currency:"BRL",amount_cents:9700,paid_at:"2026-12-01T15:00:00Z",created_at:"2026-12-01T14:00:00Z",access_days:90};
const confirmation={order_id:"order1",user_id:"user1",attendee_name:"Participante",attendance_status:"confirmed",terms_acknowledged_at:"2026-12-01",reminder_opt_in:true};
const now=new Date("2027-01-19T15:00:00Z");
test("páginas completas, inclusive limite inferior do servidor, sem totais parciais",async()=>{
 const all=Array.from({length:403},(_,i)=>i);const offsets=[];
 const result=await tower.readEncounterPages(async(from,to)=>{offsets.push(from);assert.equal(to-from,199);return {data:all.slice(from,from+100),count:all.length,error:null};});
 assert.equal(result.length,403);assert.equal(result[402],402);assert.deepEqual(offsets,[0,100,200,300,400]);
 assert.equal(await tower.readEncounterPages(async()=>({data:[],count:0,error:null})).then(r=>r.length),0);
 const incomplete=await tower.readEncounterPages(async(from)=>({data:from?[]:[1],count:2,error:null}));assert.equal(incomplete,null);
 assert.equal(await tower.readEncounterPages(async()=>({data:null,count:null,error:{message:"offline"}})),null);
});
test("turmas independentes: próxima, passada e sem agenda",()=>{
 const later={...event,id:"p2",schedule:{...schedule,event_date:"2027-03-04"}};
 const past={...event,id:"p3",schedule:{...schedule,event_date:"2026-11-20"}};
 const unknown={...event,id:"p4",schedule:null};
 assert.equal(tower.sortEvents([past,unknown,later,event],"2026-12-15").map(e=>e.id).join(","),"p1,p2,p3,p4");
 assert.equal(tower.sortEvents([event,later],"2027-02-02")[0].id,"p2");
 assert.equal(access.encounterReminderKey(event.code,schedule.event_date),"enc-rt-2027-one-day-before");
 assert.equal(access.encounterReminderKey("ENC-NEW","2027-03-04"),"encounter-one-day-before-2027-03-04");
});
test("receita contabiliza apenas pagamento confirmado em BRL; pedido cancelado, futuro e inconsistente não viram receita",()=>{
 const summary=tower.summarizeEncounterOrders([order,{...order,id:"2",status:"cancelled"},{...order,id:"3",status:"pending"},{...order,id:"4",paid_at:null},{...order,id:"5",paid_at:"2027-03-01"},{...order,id:"6",user_id:null,currency:"USD"}],now);
 assert.equal(summary.paid,2);assert.equal(summary.paidAmount,9700);assert.equal(summary.pending,1);assert.equal(summary.cancelled,1);assert.equal(summary.inconsistent,2);assert.equal(summary.unlinked,1);assert.equal(summary.otherCurrencies,true);
});
test("lembretes por inscrição e data, consentimento e falhas sem falsos envios",()=>{
 const key=access.encounterReminderKey(event.code,schedule.event_date);
 const status=(dispatches,confirmationRows=[confirmation],time=now)=>tower.participantState(order,event,confirmationRows,dispatches,[],time);
 assert.equal(status([]).reminder,"Programado");
 assert.equal(status([], [confirmation],new Date("2027-01-20T12:00:00Z")).reminder,"Previsto para hoje");
 assert.equal(status([], [confirmation],new Date("2027-01-21T12:00:00Z")).reminder,"Sem envio registrado");
 assert.equal(status([{order_id:order.id,reminder_key:"old",status:"sent"}]).reminder,"Programado");
 assert.equal(status([{order_id:order.id,reminder_key:key,status:"sent"}]).reminder,"Enviado");
 assert.equal(status([{order_id:order.id,reminder_key:key,status:"failed"}]).reminder,"Falha no envio");
 assert.equal(status([{order_id:order.id,reminder_key:key,status:"reserved"}]).reminder,"Envio sem conclusão");
 assert.equal(status([], [{...confirmation,user_id:"other"}]).acknowledged,false);
 assert.equal(status([], [{...confirmation,terms_acknowledged_at:null}]).reminder,"Não solicitado");
 assert.equal(status(null).reminder,"Indisponível");
 assert.equal(status([], [{...confirmation,reminder_opt_in:false}]).reminder,"Não solicitado");
 assert.equal(tower.participantState({...order,status:"cancelled"},event,[confirmation],[],[],now).reminder,"Não se aplica");
 assert.equal(ebook.ebookAccessDateLabel(status([]).access.until),"21/04/2027");
});
test("convite manual só após término, com compra paga e conta vinculada, sem avaliação prévia",()=>{
 const before=new Date("2027-01-21T23:59:00Z"),after=new Date("2027-01-22T00:00:00Z");
 assert.equal(tower.participantState(order,event,[confirmation],[],[],before).canInvite,false);
 assert.equal(tower.participantState(order,event,[confirmation],[],[],after).canInvite,true);
 assert.equal(tower.participantState(order,event,[confirmation],[],[{order_id:"older",user_id:order.user_id,rating:5}],after).canInvite,false);
 assert.equal(tower.participantState(order,event,[confirmation],[],null,after).canInvite,false);
 assert.equal(tower.participantState({...order,user_id:null},event,[],[],[],after).canInvite,false);
 assert.equal(tower.participantState({...order,customer_email:"invalid\n@example.com"},event,[],[],[],after).canInvite,false);
 assert.equal(tower.participantState({...order,status:"pending"},event,[],[],[],after).canInvite,false);
});
test("materiais exigem arquivo cadastrado, autorização, vínculo ativo e data",()=>{
 const links=[{material_id:"a",release_mode:"after_payment",release_date:null},{material_id:"b",release_mode:"scheduled",release_date:"2027-01-18"},{material_id:"c",release_mode:"after_payment",release_date:null},{material_id:"d",release_mode:"after_payment",release_date:null}];
 const files=["a","b","c","d"].map(id=>({id,title:id,category:"ebook",is_archived:false,available_to_student:true,storage_path:id==="d"?null:"file.pdf"}));
 const get=(today,active=true)=>tower.buildMaterialRows(active,links,files,["a","b","d"],[],today,now);
 assert.equal(get("2026-12-15").map(m=>m.status).join(","),"ready,scheduled,attention,attention");
 assert.equal(get("2027-01-18").map(m=>m.status).join(","),"ready,ready,attention,attention");
 assert.equal(get("2027-01-18",false).every(m=>m.status==="attention"),true);
});
test("admin autenticado, consulta restrita à turma, sem escrita, envio ou publicação automática",()=>{
 const source=read("lib/encounters/tower-data.ts");const page=read("app/torre/encontro-online/page.tsx");
 assert.equal((source.match(/await requireAdmin\(\)/g)??[]).length,2);
 assert.match(source,/\.eq\("product_id",saleId\)/);
 assert.match(source,/\.eq\("product_id",event\.catalog\.id\)/);
 assert.match(source,/\.in\("order_id",ids\)/);
 assert.doesNotMatch(source,/\.insert\(|\.upsert\(|\.update\(|\.delete\(|sendMail/);
 assert.match(page,/Abrir convite por e-mail/);assert.match(page,/mailto:/);assert.match(page,/não comprova presença/);
 assert.doesNotMatch(page,/min-width:800|sendMail|action=\{/);
 assert.match(read("app/torre/encontro-online/encounters.module.css"),/grid-template-columns:1fr/);
 assert.match(read(".github/workflows/encounter-online-reminder.yml"),/r\.failed>0/);
});

test("consultas reais simuladas: seleção por turma, totais completos, falha não vira zero e avaliação de outro pedido não entra",async()=>{
 let authorized=false;
 const orders=[order,{...order,id:"other-order",product_id:"p2",user_id:"user2"}];
 const tables={
  commerce_v2_products:[{id:"catalog1",sales_product_id:"p1",access_days:90,student_delivery_active:true,product_type:"online_event"},{id:"catalog2",sales_product_id:"p2",access_days:90,student_delivery_active:true,product_type:"online_event"},{id:"ebook",sales_product_id:"p3",product_type:"ebook"}],
  products:[{...event,id:"p1",currency:"BRL",active:true,checkout_enabled:true},{...event,id:"p2",currency:"BRL",active:true,checkout_enabled:true}],
  encounter_schedules:[{product_id:"p1",...schedule},{product_id:"p2",...schedule,event_date:"2027-03-04"}],
  orders,encounter_attendance_confirmations:[confirmation],encounter_reminder_dispatches:[],
  customer_order_feedback:[{order_id:"order1",user_id:"user1",rating:5},{order_id:"other-order",user_id:"user2",rating:1},{order_id:"order1",user_id:"wrong-user",rating:1}],
  commerce_v2_product_materials:[],commerce_v2_material_product_eligibility:[],commerce_v2_materials:[],encounter_materials:[],
  encounter_access_links:[{product_id:"p1",url:"https://meet.google.com/abc-defg-hij"}]
 };
 let failTable="",classes=[];
 const db={from(table){assert.equal(authorized,true);let rows=tables[table]??[];const chain={
  select(fields,opts){if(table!=="encounter_access_links")assert.equal(opts.count,"exact");return chain},
  eq(key,value){rows=rows.filter(row=>row[key]===value);return chain},
  is(key,value){rows=rows.filter(row=>(row[key]??null)===value);return chain},
  not(key,op,value){rows=rows.filter(row=>row[key]!==value);return chain},
  in(key,values){rows=rows.filter(row=>values.includes(row[key]));return chain},
  order(){return chain},
  range(from,to){return Promise.resolve(table===failTable?{data:null,count:null,error:{message:"offline"}}:{data:rows.slice(from,to+1),count:rows.length,error:null})},
  maybeSingle(){return Promise.resolve({data:rows[0]??null,error:null})}
 };return chain}};
 const mod=load("lib/encounters/tower-data.ts",name=>name==="server-only"?{}:name==="./access"?access:name==="./classes"?{listEncounterClasses:async()=>classes,usesLegacyConfiguration:t=>!t||t.class_number===1&&t.is_open}:name.includes("encounter-link")?parse:name.includes("require-admin")?{requireAdmin:async()=>{authorized=true}}:{getSupabaseAdmin:()=>db});
 const result=await mod.loadTowerEvents();
 assert.equal(result.events.length,2);
 const selected=result.events.find(e=>e.id==="p1");
 assert.equal(selected.schedule.event_date,"2027-01-21");
 const details=await mod.loadTowerEventDetails(selected);
 assert.equal(details.orders.length,1);assert.equal(details.orders[0].id,"order1");
 assert.equal(details.reviews.length,1);assert.equal(details.reviews[0].rating,5);
 assert.equal(details.meeting,"configured");
 failTable="encounter_reminder_dispatches";
 const failed=await mod.loadTowerEventDetails(selected);
 assert.equal(failed.dispatches,null);assert.equal(failed.orders.length,1);
 // Mesmo código de venda, duas turmas e pedidos distintos.
 failTable="";
 const first={id:"first",product_id:"p1",class_number:1,is_open:false,...schedule,access_days:90,delivery_active:true};
 const second={...first,id:"second",class_number:2,is_open:true,event_date:"2027-02-25"};
 classes=[first,second];
 tables.orders.push({...order,id:"second-order",encounter_class_id:"second",amount_cents:29700});
 const grouped=await mod.loadTowerEvents();
 const oldEvent=grouped.events.find(e=>e.id==="p1"),newEvent=grouped.events.find(e=>e.id==="second");
 assert.equal(oldEvent.code,newEvent.code);
 assert.equal(oldEvent.checkout_enabled,false);assert.equal(newEvent.checkout_enabled,true);
 const oldDetails=await mod.loadTowerEventDetails(oldEvent),newDetails=await mod.loadTowerEventDetails(newEvent);
 assert.equal(oldDetails.orders.map(o=>o.id).join(","),"order1");
 assert.equal(newDetails.orders.map(o=>o.id).join(","),"second-order");
 assert.equal(oldDetails.reviews.length,1);assert.equal(newDetails.reviews.length,0);
 assert.equal(oldEvent.schedule.event_date,"2027-01-21");assert.equal(newEvent.schedule.event_date,"2027-02-25");
});
