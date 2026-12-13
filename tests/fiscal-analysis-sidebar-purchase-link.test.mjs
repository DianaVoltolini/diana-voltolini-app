import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const sidebar=read("app/painel/customer-sidebar.tsx");
const layout=read("app/painel/layout.tsx");
test("Análises Fiscais aparece apenas a quem possui contratação paga e acesso vigente",()=>{
  assert.match(layout,/admin\.from\("fiscal_analysis_requests"\)\.select\("id,status,completed_at"\)\.eq\("user_id",userId\)\.not\("paid_at","is",null\)/);
  assert.match(layout,/const hasFiscalAnalysis=Boolean\(fiscalAnalysisResult\.data\?\.some/);
  assert.match(layout,/q\.request_id===a\.id&&order&&purchasedServiceAccess\(order,a\)\.active/);
  assert.match(sidebar,/hasFiscalAnalysis\s*&&\s*item\("\/painel\/analises-fiscais",\s*"Análises Fiscais",\s*"document",\s*true\)/);
});
test("navegação móvel e desktop têm o mesmo acesso",()=>{
  assert.match(layout,/encounters: hasEncounter, hasFiscalHistory, hasFiscalAnalysis/);
  assert.match(layout,/<CustomerSidebar \{\.\.\.navigationProps\}/);
  assert.match(layout,/<CustomerMobileMenu \{\.\.\.navigationProps\}/);
  assert.match(sidebar,/hasFiscalAnalysis\?: boolean/);
  assert.match(sidebar,/hasFiscalAnalysis = false/);
  assert.match(sidebar,/<CustomerNavigation \{\.\.\.props\} mobile/);
});
