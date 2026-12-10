// tests/ebook-civil-expiry.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const path=new URL("../lib/ebooks/access.ts",import.meta.url);
const source=readFileSync(path,"utf8");
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const exports={};
vm.runInNewContext(compiled,{exports,Date,Intl,Object,Math,Number}, {filename:"access.js"});
const {ebookAccessUntil,ebookAccessActive,ebookAccessDateLabel}=exports;
const paid=timestamp=>[{paid_at:timestamp,created_at:"2026-11-12T12:00:00Z"}];

test("90 dias civis desde 12/11 terminam em 10/02, qualquer hora do pagamento",()=>{
 for(const at of ["2026-11-12T03:01:00Z","2026-11-12T23:59:59Z"]){
   const until=ebookAccessUntil(paid(at));
   assert.equal(ebookAccessDateLabel(until),"10/02/2027");
   assert.equal(ebookAccessActive(until,new Date("2027-02-11T02:59:59.999Z")),true);
   assert.equal(ebookAccessActive(until,new Date("2027-02-11T03:00:00.000Z")),false);
 }
});
test("pagamento próximo à meia-noite UTC usa data de Brasília",()=>{
 const until=ebookAccessUntil(paid("2026-11-13T02:50:00Z")); // 12/11 em SP
 assert.equal(ebookAccessDateLabel(until),"10/02/2027");
});
test("sem pagamento confirmado, sem acesso",()=>{
 assert.equal(ebookAccessUntil([{paid_at:null,created_at:"2026-11-12T12:00:00Z"}]),null);
 assert.equal(ebookAccessActive(null),false);
});

test("prazo contratado: 30 dias, ilimitado, legado e pagamento obrigatório",()=>{
 const {purchasedAccess}=exports;
 const order=paid("2026-11-12T12:00:00Z")[0];
 assert.equal(purchasedAccess({...order,access_days:30},new Date("2026-12-13T02:59:59Z")).active,true);
 assert.equal(purchasedAccess({...order,access_days:30},new Date("2026-12-13T03:00:00Z")).active,false);
 assert.equal(purchasedAccess({...order,access_days:0},new Date("2028-01-01")).active,true);
 assert.equal(purchasedAccess({...order,access_days:0},new Date("2028-01-01")).until,null);
 assert.equal(ebookAccessDateLabel(purchasedAccess({...order,access_days:null},new Date("2026-12-01")).until),"10/02/2027");
 assert.equal(purchasedAccess({...order,paid_at:null,access_days:0}).active,false);
 assert.equal(purchasedAccess({...order,access_days:-1}).active,false);
});

test("compras repetidas preservam o maior direito vigente, inclusive ilimitado",()=>{
 const {bestPurchasedOrder}=exports;
 const old={...paid("2026-11-12T12:00:00Z")[0],access_days:90};
 const recent={...paid("2026-12-01T12:00:00Z")[0],access_days:10};
 const now=new Date("2026-12-05T12:00:00Z");
 assert.equal(bestPurchasedOrder([recent,old],now),old);
 const unlimited={...old,access_days:0};
 assert.equal(bestPurchasedOrder([recent,unlimited],now),unlimited);
 assert.equal(bestPurchasedOrder([recent,old],new Date("2027-03-01")),undefined);
 assert.equal(bestPurchasedOrder([{...old,paid_at:null}],now),undefined);
});
