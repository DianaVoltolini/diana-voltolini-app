import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const list=read("app/painel/analises-fiscais/page.tsx");
const layout=read("app/painel/layout.tsx");
const sidebar=read("app/painel/customer-sidebar.tsx");
const purchases=read("app/painel/minhas-compras/purchases.module.css");
test("menu só aparece para quem possui serviço pago",()=>{
 assert.match(layout,/\.eq\("user_id",userId\)\.not\("paid_at","is",null\)/);
 assert.match(sidebar,/hasFiscalAnalysis\s*&&\s*item\("\/painel\/analises-fiscais",\s*"Análises Fiscais"/);
});
test("listagem mostra apenas contratações pagas do usuário logado",()=>{
 assert.match(list,/auth\.auth\.getClaims\(\)/);
 assert.match(list,/\.eq\("user_id",userId\)\.not\("paid_at","is",null\)/);
 assert.match(list,/if\(!error&&!active\.length\)redirect\("\/painel\/minhas-compras"\)/);
 assert.doesNotMatch(list,/loadPendingAnalyses|claimPaidFiscalAnalyses|customer_email|payment_url/);
});
test("card inteiro é navegável para o histórico e segue o visual de compras",()=>{
 assert.match(list,/href=\{"\/painel\/analises-fiscais\/"\+item\.id\}/);
 assert.match(list,/className=\{styles\.cardLink\}/);
 assert.match(list,/Ver histórico do atendimento/);
 assert.match(list,/Análise Fiscal Individual/);
 assert.match(list,/item\.protocol/);
 assert.match(purchases,/\.cardLink:focus-visible/);
 assert.match(purchases,/\.cardLink:hover \.card/);
});
test("consulta com falha mostra erro em vez de afirmar que não há compras",()=>{
 assert.match(list,/error\?<p className=\{styles\.error\}/);
});

test("listagem consulta prazo contratado do serviço",()=>{
 assert.match(list,/purchasedServiceAccess\(o,a\)/);
});
