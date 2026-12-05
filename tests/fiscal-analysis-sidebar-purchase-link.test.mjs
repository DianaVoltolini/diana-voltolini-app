import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const sidebar=read("app/painel/customer-sidebar.tsx");
const layout=read("app/painel/layout.tsx");
test("subitem Análises Fiscais aparece apenas a quem possui contratação paga",()=>{
 assert.match(layout,/admin\.from\("fiscal_analysis_requests"\)\.select\("id"\)\.eq\("user_id",userId\)\.not\("paid_at","is",null\)/);
 assert.match(layout,/const hasFiscalAnalysis = Boolean\(fiscalAnalysisResult\.data\?\.length\)/);
 assert.match(layout,/hasFiscalAnalysis=\{hasFiscalAnalysis\}/);
 assert.match(sidebar,/hasFiscalAnalysis&&item\("\/painel\/analises-fiscais","Análises Fiscais",undefined,true\)/);
});
test("navegação móvel e desktop têm o mesmo acesso",()=>{
 assert.match(layout,/hasFiscalAnalysis&&<Link href="\/painel\/analises-fiscais">Análises Fiscais<\/Link>/);
 assert.match(sidebar,/hasFiscalAnalysis\?:boolean/);
 assert.match(sidebar,/hasFiscalAnalysis=false/);
});
