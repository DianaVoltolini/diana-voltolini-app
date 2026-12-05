import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const purchases=read("app/painel/minhas-compras/page.tsx");
const service=read("app/painel/analises-fiscais/[id]/page.tsx");
const scope=read("app/painel/analises-fiscais/FiscalContractScope.tsx");
const access=read("lib/fiscal/analysis-service.ts");
test("Minhas Compras inclui Análises Fiscais pagas apenas da conta autenticada",()=>{
 assert.match(purchases,/db\.from\("fiscal_analysis_requests"\)/);
 assert.match(purchases,/\.eq\("user_id",userId\)\.not\("paid_at","is",null\)/);
 assert.match(purchases,/\.map\(item=>\(\{/);
 assert.match(purchases,/name:"Análise Fiscal Individual"/);
 assert.match(purchases,/reference:item.protocol/);
 assert.match(purchases,/\/painel\/analises-fiscais\/\x22\+item\.id/);
 assert.match(purchases,/Acompanhar análise/);
});
test("Detalhe exibe o escopo da Proposta efetivamente contratada, preservando pergunta",()=>{
 assert.match(access,/\.eq\("user_id",uid\)\.not\("paid_at","is",null\)/);
 assert.match(service,/fiscal_analysis_quotes/);
 assert.match(service,/\.eq\("request_id",id\)\.in\("status",\["accepted","sent"\]\)\.not\("order_id","is",null\)/);
 assert.match(service,/contractedQuote\.scope/);
 assert.match(service,/contractedQuote\.amount_cents/);
 assert.match(service,/contractedQuote\.delivery_business_days/);
 assert.match(service,/contractedQuote\.notes/);
 assert.match(service,/Minha dúvida inicial/);
});
test("Escopo apresenta negritos e lista sem HTML não confiável",()=>{
 assert.match(scope,/textWithBold/);
 assert.match(scope,/<strong key=\{i\}>/);
 assert.match(scope,/<ol key=\{i\}/);
 assert.match(scope,/overflowWrap:"anywhere"/);
 assert.doesNotMatch(scope,/dangerouslySetInnerHTML/);
});
