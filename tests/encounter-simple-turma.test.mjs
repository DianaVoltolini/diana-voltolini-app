import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const folder="app/torre/comercio-v2/produtos/turmas/";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
function load(path,require){
 const exports={};vm.runInNewContext(ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require,URL,FormData,console:{error(){}}});
 return exports;
}
const catalogId="10000000-0000-0000-0000-000000000001";
const salesId="10000000-0000-0000-0000-000000000002";
const classId="10000000-0000-0000-0000-000000000003";
const price={regular_price_cents:29700,promotional_price_cents:9700,promo_starts_on:"2026-11-27",promo_ends_on:"2026-12-20"};
const schedule={event_date:"2027-01-21",starts_at:"19:30",ends_at:"21:00"};
const next={...schedule,event_date:"2027-02-25"};
const current={id:classId,product_id:salesId,class_number:1,is_open:true,...schedule,...price,meeting_url:"https://meet.google.com/abc-defg-hij",access_days:30};
const sampleReleases=[{material_id:"a",release_mode:"after_payment",release_date:null},{material_id:"b",release_mode:"scheduled",release_date:"2027-01-18"}];
const sources={
 commerce_v2_products:[{id:catalogId,sales_product_id:salesId,product_type:"online_event",access_days:90,student_delivery_active:true}],
 encounter_schedules:[{product_id:salesId,...schedule}],encounter_access_links:[{product_id:salesId,url:current.meeting_url}],
 commerce_v2_offers:[{product_id:catalogId,...price}],
 commerce_v2_product_materials:sampleReleases.map(r=>({...r,product_id:catalogId})),
 commerce_v2_material_product_eligibility:sampleReleases.map(r=>({product_id:catalogId,material_id:r.material_id})),
 commerce_v2_materials:sampleReleases.map(r=>({id:r.material_id,is_archived:false,available_to_student:true,storage_path:"private.pdf"})),
 encounter_class_materials:sampleReleases.map(r=>({...r,class_id:classId}))
};
const access=load("lib/encounters/access.ts",()=>({}));
const link=load("lib/commerce-v2/encounter-link.ts",()=>({}));
function fixture(tables=sources){
 const db={from(table){
  let rows=tables[table]??[];const q={select(){return q},eq(key,value){rows=rows.filter(r=>r[key]===value);return q},in(key,values){rows=rows.filter(r=>values.includes(r[key]));return q},limit(n){rows=rows.slice(0,n);return q},maybeSingle(){return Promise.resolve({data:rows.length===1?rows[0]:null,error:rows.length>1?{code:"multiple"}:null})},then(resolve){return Promise.resolve({data:rows,error:null}).then(resolve)}};
  return q;
 }};
 const templates=load(folder+"class-template.ts",name=>name==="server-only"?{}:name.includes("supabase")?{getSupabaseAdmin:()=>db}:name.endsWith("/classes")?{usesLegacyConfiguration:t=>t.class_number===1&&t.is_open}:name.endsWith("/access")?access:link);
 return {db,templates};
}
test("turma inicial herda o cadastro atual no servidor sem reinserir condições; turma seguinte mantém a configuração publicada",async()=>{
 const {templates}=fixture();
 const template=await templates.loadClassTemplate(catalogId,current);
 assert.equal(template.days,90);assert.equal(template.price.regular_price_cents,29700);assert.equal(template.meetingUrl,current.meeting_url);
 const args=templates.classOpeningParameters(catalogId,classId,template,next);
 assert.equal(args.p_event_date,"2027-02-25");assert.equal(args.p_access_days,90);
 assert.equal(args.p_regular,29700);assert.equal(args.p_promo,9700);
 assert.equal(args.p_promo_start,"2026-11-27");assert.equal(args.p_promo_end,"2026-12-20");
 assert.equal(args.p_releases[0].release_date,null);assert.equal(args.p_releases[1].release_date,"2027-02-22");
 assert.equal(template.releases[1].release_date,"2027-01-18"); // não altera a turma existente
 const later=await templates.loadClassTemplate(catalogId,{...current,class_number:2,access_days:60,regular_price_cents:39900});
 assert.equal(later.days,60);assert.equal(later.price.regular_price_cents,39900);
 assert.throws(()=>templates.classOpeningParameters(catalogId,classId,template,schedule),/posterior/);
});
test("falha de material ou vínculo bloqueia a abertura; não cria uma turma incompleta",async()=>{
 const {templates}=fixture({...sources,commerce_v2_materials:[{...sources.commerce_v2_materials[0],is_archived:true},sources.commerce_v2_materials[1]]});
 assert.equal(await templates.loadClassTemplate(catalogId,current),null);
 assert.equal(await templates.loadClassTemplate("other",current),null);
});
test("action pede somente data e hora e ignora preço, link ou materiais forjados; antiga turma não pode ser reenviada",async()=>{
 const {db,templates}=fixture();
 let called=0,admin=0,params,active=current;
 db.rpc=async(name,args)=>{assert.equal(name,"open_next_encounter_class");assert.equal(admin,1);called++;params=args;return {data:"new-class",error:null}};
 const actions=load(folder+"actions.ts",name=>name.includes("require-admin")?{requireAdmin:async()=>{admin++}}:name.includes("supabase")?{getSupabaseAdmin:()=>db}:name.endsWith("/classes")?{listEncounterClasses:async()=>[active]}:name.endsWith("/access")?access:name==="next/navigation"?{redirect:path=>{throw new Error(path)}}:name==="next/cache"?{revalidatePath(){}}:templates);
 const form=new FormData();
 for(const [key,value] of Object.entries({product_id:catalogId,previous_class:classId,...next,confirm:"yes",regular:"1",meeting_url:"https://invalid.example",access_days:"1",material_id:"not-allowed"}))form.set(key,value);
 await assert.rejects(actions.openNewEncounterClass(form),/turmaAberta=1/);
 assert.equal(called,1);assert.equal(params.p_regular,29700);assert.equal(params.p_meeting_url,current.meeting_url);assert.equal(params.p_access_days,90);assert.equal(params.p_releases.length,2);
 active={...current,is_open:false};
 await assert.rejects(actions.openNewEncounterClass(form),/turmaErro=1/);assert.equal(called,1);
});
test("o formulário tem apenas programação; histórico é selecionado por turma e não por produto repetido",()=>{
 const form=read(folder+"NewClassForm.tsx"),list=read(folder+"EncounterClasses.tsx"),editor=read("app/torre/comercio-v2/produtos/novo/page.tsx"),data=read("lib/encounters/tower-data.ts"),tower=read("app/torre/encontro-online/page.tsx");
 assert.match(form,/name="event_date"/);assert.match(form,/name="starts_at"/);assert.match(form,/name="ends_at"/);
 assert.doesNotMatch(form,/name="(?:meeting_url|regular|promo|access_days|material_id|promo_start|promo_end)"/);
 assert.match(list,/t.class_number===1\?salesId:t.id/);
 assert.ok(editor.indexOf("<EncounterClasses")<editor.indexOf("action={saveCommerceV2Product}"));
 assert.match(data,/q.is\("encounter_class_id",null\):q.eq\("encounter_class_id",event.turma.id\)/);
 assert.match(tower,/events.find\(e=>e.turma\?\.is_open\)/);
});
