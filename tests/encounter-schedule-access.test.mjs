import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
function load(path,require){
 const exports={};
 vm.runInNewContext(ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require,Date,Intl,Object,Number,Math});
 return exports;
}
const ebooks=load("lib/ebooks/access.ts");
const {purchasedEncounterAccess:access,FIRST_ENCOUNTER_SCHEDULE:first,validEncounterSchedule,encounterDetailHref}=load("lib/encounters/access.ts",()=>ebooks);
const order={paid_at:"2026-11-12T12:00:00Z",created_at:"2026-11-12T12:00:00Z",access_days:90};
test("90 dias civis a partir do encontro, com acesso antes da aula após quitação",()=>{
 for(const paid_at of ["2026-11-12T12:00:00Z","2027-01-20T12:00:00Z"]){
  const right=access({...order,paid_at},first,new Date("2027-01-20T18:00:00Z"));
  assert.equal(right.active,true);
  assert.equal(ebooks.ebookAccessDateLabel(right.until),"21/04/2027");
 }
 assert.equal(access(order,first,new Date("2027-04-22T02:59:59Z")).active,true);
 assert.equal(access(order,first,new Date("2027-04-22T03:00:00Z")).active,false);
});
test("encontros distintos têm agendas, prazos e links independentes",()=>{
 const next={event_date:"2027-03-15",starts_at:"19:00:00",ends_at:"21:00:00"};
 const now=new Date("2027-04-23T12:00:00Z");
 assert.equal(access(order,first,now).active,false);
 assert.equal(access(order,next,now).active,true);
 assert.equal(ebooks.ebookAccessDateLabel(access(order,next,now).until),"13/06/2027");
 assert.notEqual(encounterDetailHref("order-1"),encounterDetailHref("order-2"));
});
test("sem pagamento, agenda ou com datas inválidas não há entrega",()=>{
 assert.equal(access({...order,paid_at:null},first).active,false);
 assert.equal(access({...order,paid_at:"2028-01-01"},first,new Date("2027-01-01")).active,false);
 assert.equal(access(order,undefined).active,false);
 assert.equal(validEncounterSchedule({...first,event_date:"2027-02-30"}),false);
 assert.equal(validEncounterSchedule({...first,ends_at:"18:00"}),false);
 assert.equal(access({...order,access_days:-1},first).active,false);
});
test("preserva duração contratada e regra de e-book comprado separadamente",()=>{
 const now=new Date("2026-12-15");
 assert.equal(ebooks.ebookAccessDateLabel(access({...order,access_days:30},first,now).until),"20/02/2027");
 assert.equal(access({...order,access_days:0},first,now).until,null);
 assert.equal(ebooks.ebookAccessDateLabel(ebooks.purchasedAccess(order,now).until),"10/02/2027");
});
test("detalhe isola inscrição paga e materiais da turma, com agenda protegida",()=>{
 const page=read("app/painel/encontro-online/page.tsx");
 assert.match(page,/purchases\.find\(order=>order\.id===search\.pedido\)/);
 assert.match(page,/\.eq\("user_id",uid\)\.in\("product_id",ids\)/);
 assert.match(page,/\.eq\("product_id",order\.product_id\)/);
 assert.match(page,/if\(search\.pedido&&!selected\)redirect/);
 assert.match(page,/inAccessPeriod\?await Promise\.all/);
 const schema=read("supabase/migrations/20261215_encounter_schedules.sql");
 assert.match(schema,/PRIMARY KEY REFERENCES public\.products/);
 assert.match(schema,/ENABLE ROW LEVEL SECURITY/);
 assert.match(schema,/REVOKE ALL .* FROM PUBLIC, anon, authenticated/);
 assert.match(schema,/ON CONFLICT \(product_id\) DO NOTHING/);
});

test("lembrete usa agenda, autorização individual e URL da inscrição",()=>{
 const worker=read("lib/encounters/reminder-worker.ts");
 assert.match(worker,/encounterDetailHref\(order\.id\)/);
 assert.match(worker,/confirmation\?\.user_id!==order\.user_id/);
 assert.match(worker,/escapeHtml\(EVENT_TITLE\)/);
 assert.match(worker,/escapeHtml\(EVENT_DATE\)/);
 assert.match(worker,/ignoreDuplicates:true/);
});
