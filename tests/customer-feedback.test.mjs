import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
function load(path,require=()=>{throw new Error("unexpected import")}){
 const exports={};
 vm.runInNewContext(ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require,Date,Intl,Number,Math,Map,Set,console});
 return exports;
}
const validator=load("lib/customer/review-form.ts");
function form(overrides={}){
 const data=new FormData();
 for(const [key,value] of Object.entries({rating:"5",comment:"O material foi muito útil.",reviewer_name:" Nome informado ",...overrides}))data.set(key,value);
 return data;
}
test("nome, nota inteira e comentário válidos; privado por padrão",()=>{
 const result=validator.parseReviewForm(form());
 assert.equal(result.rating,5);
 assert.equal(result.reviewer_name,"Nome informado");
 assert.equal(result.allow_publication,false);
 assert.equal(result.allow_name_publication,false);
 for(const values of [{rating:"0"},{rating:"6"},{rating:"3.5"},{rating:""},{reviewer_name:" "},{reviewer_name:"x".repeat(121)},{comment:"curto"},{consent:"invalid"}])
  assert.equal(validator.parseReviewForm(form(values)),null);
});
test("consentimento não é inferido pelo nome preenchido",()=>{
 const anonymous=validator.parseReviewForm(form({consent:"anonymous"}));
 assert.equal(anonymous.allow_publication,true);
 assert.equal(anonymous.allow_name_publication,false);
 const named=validator.parseReviewForm(form({consent:"named"}));
 assert.equal(named.allow_publication,true);
 assert.equal(named.allow_name_publication,true);
 const noConsent=validator.parseReviewForm(form({allow_publication:"yes",allow_name_publication:"yes"}));
 assert.equal(noConsent.allow_publication,false);
 assert.equal(noConsent.allow_name_publication,false);
});
const order=(id,product_id,paid_at="2026-12-01")=>({id,product_id,paid_at});
const product=(id,code,name=code)=>({id,code,name});
test("assinatura renovada e compras repetidas não pedem nova avaliação do mesmo produto",()=>{
 const p=product("sub","ASSINATURA-FISCAL-001");
 const a=validator.orderReviewTarget(order("1","sub"),p,new Map());
 const b=validator.orderReviewTarget(order("2","sub"),p,new Map());
 assert.equal(a.scopeKey,"product:sub");
 assert.equal(validator.uniqueReviewTargets([a,b]).length,1);
 const event=validator.orderReviewTarget(order("3","enc"),product("enc","ENC-RT-2027-001"),new Map());
 assert.equal(validator.uniqueReviewTargets([a,b,event]).length,2);
});
test("somente compra confirmada, diagnóstico concluído individualmente e análise fiscal pela contratação",()=>{
 const p=product("d","diagnostico-expresso-ibs-cbs");
 const completed=new Map([["1","D1"],["2","D2"]]);
 assert.equal(validator.orderReviewTarget(order("3","d"),p,completed),null);
 assert.equal(validator.orderReviewTarget(order("1","d",null),p,completed),null);
 assert.equal(validator.orderReviewTarget(order("1","other"),p,completed),null);
 const a=validator.orderReviewTarget(order("1","d"),p,completed);
 const b=validator.orderReviewTarget(order("2","d"),p,completed);
 assert.equal(a.scopeKey,"order:1");
 assert.equal(b.scopeKey,"order:2");
 assert.match(a.label,/D1/);
 assert.equal(validator.uniqueReviewTargets([a,b]).length,2);
 assert.equal(validator.orderReviewTarget(order("4","a"),product("a","ANALISE-FISCAL-INDIVIDUAL"),completed),null);
});
test("consulta de avaliações combina compras pagas, serviços concluídos e avaliações antigas sem duplicar",async()=>{
 const rows={
  orders:[{...order("s1","sub"),user_id:"u",status:"paid"},{...order("s2","sub"),user_id:"u",status:"paid"},{...order("e1","enc"),user_id:"u",status:"paid"},{...order("d1","d"),user_id:"u",status:"paid"},{...order("a1","a"),user_id:"u",status:"paid"},{...order("foreign","other"),user_id:"x",status:"paid"},{...order("pending","other"),user_id:"u",status:"pending"}],
  products:[product("sub","ASSINATURA-FISCAL-001"),product("enc","ENC-RT-2027-001"),product("d","diagnostico-expresso-ibs-cbs"),product("a","ANALISE-FISCAL-INDIVIDUAL"),product("other","OUTRO")],
  fiscal_analysis_requests:[{id:"request",protocol:"AFI",user_id:"u",status:"completed",paid_at:"2026-12-01"},{id:"unfinished",protocol:"AFI2",user_id:"u",status:"in_progress",paid_at:"2026-12-01"}],
  fiscal_analysis_quotes:[{request_id:"request",order_id:"a1",status:"accepted"}],
  diagnostics:[{order_id:"d1",code:"D1",user_id:"u",status:"completed"}],
  customer_order_feedback:[{order_id:"s2",scope_key:"product:sub",rating:5,user_id:"u"}],
  fiscal_analysis_feedback:[{request_id:"request",rating:4,user_id:"u"}],
 };
 const insertions=[];
 const db={from(table){
  let values=rows[table].slice();
  const chain={
   select(){return chain;},eq(key,value){values=values.filter(row=>row[key]===value);return chain;},
   not(key,operator,value){assert.equal(operator,"is");values=values.filter(row=>row[key]!==value);return chain;},
   in(key,value){values=values.filter(row=>value.includes(row[key]));return chain;},order(){return chain;},limit(n){values=values.slice(0,n);return chain;},
   then(resolve){return Promise.resolve({data:values,error:null}).then(resolve);},
   insert(value){insertions.push({table,value});return Promise.resolve({error:null});}
  };return chain;
 }};
 const service=load("lib/customer/reviews.ts",module=>module==="@/lib/supabase/admin"?{getSupabaseAdmin:()=>db}:module==="./review-form"?validator:{});
 const result=await service.getCustomerReviews("u");
 assert.deepEqual(Array.from(result.targets,t=>t.key),["order:e1","order:d1"]);
 assert.deepEqual(Array.from(result.receipts,t=>t.key),["analysis:request","order:s1"]);
 assert.equal(await service.insertCustomerReview("u",result.targets[0],validator.parseReviewForm(form())),"obrigada");
 assert.equal(insertions[0].table,"customer_order_feedback");
 assert.equal(insertions[0].value.order_id,"e1");
 assert.equal(insertions[0].value.user_id,"u");
 assert.equal(insertions[0].value.allow_publication,false);
 assert.equal("scope_key" in insertions[0].value,false);
});
test("formulário é compartilhado, cinco radios de estrelas, autorização privada e Torre protegida",()=>{
 const ui=read("app/painel/avaliacoes/review-form.tsx");
 assert.match(ui,/\[1,2,3,4,5\]\.map/);
 assert.match(ui,/type="radio" name="rating"/);
 assert.match(ui,/\(hover\|\|rating\)>=value\?"★":"☆"/);
 assert.match(ui,/value="private" defaultChecked/);
 assert.match(ui,/name="reviewer_name"/);
 assert.match(read("app/painel/page.tsx"),/<CustomerReviewSection uid=\{uid\}/);
 assert.match(read("app/painel/analises-fiscais/[id]/page.tsx"),/<CustomerReviewForm action=\{submitFiscalAnalysisFeedback\}/);
 assert.match(read("app/painel/avaliacoes/actions.ts"),/const target=targets\.find\(item=>item\.key===key\)/);
 assert.match(read("app/torre/avaliacoes/page.tsx"),/await requireAdmin\(\)/);
 const migration=read("supabase/migrations/20261215_customer_order_feedback.sql");
 assert.match(migration,/UNIQUE \(user_id, scope_key\)/);
 assert.match(migration,/o\.user_id=NEW\.user_id AND o\.status='paid'/);
 assert.match(migration,/d\.status='completed'/);
 assert.match(migration,/REVOKE ALL ON public\.customer_order_feedback FROM PUBLIC, anon, authenticated/);
 assert.match(migration,/ENABLE ROW LEVEL SECURITY/);
 assert.match(migration,/ADD COLUMN IF NOT EXISTS reviewer_name/);
 assert.match(migration,/CHECK \(NOT allow_name_publication OR allow_publication\)/);
});
