import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const preview=read("app/torre/analises-fiscais/[id]/proposta/[quoteId]/visualizar/page.tsx");
const detail=read("app/torre/analises-fiscais/[id]/page.tsx");
const inline=read("app/torre/analises-fiscais/[id]/TorreQuoteInline.tsx");
const redirect=read("app/proposta/analise-fiscal/[token]/page.tsx");
const proxy=read("lib/supabase/proxy.ts");
const links=read("lib/fiscal/analysis-quote-links.ts");
test("Torre exibe proposta original sem PDF ou edição",()=>{
 assert.match(preview,/await requireAdmin\(\)/);
 assert.match(preview,/q\.scope/);
 assert.match(preview,/q\.notes/);
 assert.match(preview,/whiteSpace:"pre-wrap"/);
 assert.match(preview,/Acesso|Voltar à solicitação|Voltar/);
 assert.match(detail,/TorreQuoteInline/);
 assert.match(inline,/Ver Proposta/);
 assert.match(inline,/PDF/);
 assert.doesNotMatch(preview,/<form|saveFiscalAnalysisQuoteDraft/);
});
test("Torre oferece link público apenas para versão emitida e token hash correspondente",()=>{
 assert.match(preview,/\["sent","accepted"\]/);
 assert.match(preview,/quoteTokenHash\(token\)===q\.access_token_hash/);
 assert.match(preview,/https:\/\/dianavoltolini\.com\.br\/proposta\/analise-fiscal\//);
 assert.match(preview,/Abrir link enviado ao cliente/);
});
test("link antigo redireciona sem exigir cadastro no aplicativo",()=>{
 assert.match(redirect,/redirect\("https:\/\/dianavoltolini\.com\.br\/proposta\/analise-fiscal\//);
 assert.match(proxy,/pathname === "\/solicitar-analise-fiscal"/);
 assert.match(proxy,/proposta\\\/analise-fiscal/);
 assert.match(links,/const SITE="https:\/\/dianavoltolini\.com\.br"/);
});
