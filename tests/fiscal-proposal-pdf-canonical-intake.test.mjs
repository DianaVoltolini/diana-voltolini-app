import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const pdf=read("lib/fiscal/analysis-proposal-pdf.ts");
const send=read("app/torre/analises-fiscais/send-quote-action.ts");
const admin=read("app/torre/analises-fiscais/[id]/proposta/[quoteId]/route.ts");
const detail=read("app/torre/analises-fiscais/[id]/page.tsx");
const inline=read("app/torre/analises-fiscais/[id]/TorreQuoteInline.tsx");
const landing=read("app/solicitar-analise-fiscal/page.tsx");
const dashboard=read("app/torre/analises-fiscais/page.tsx");
test("PDF da Proposta inclui escopo, valor, prazo, validade, observações e marca",()=>{
 assert.match(pdf,/PDFDocument\.create/);
 assert.match(pdf,/DIANA VOLTOLINI/);
 assert.match(pdf,/Escopo da análise/);
 assert.match(pdf,/Condições comerciais/);
 assert.match(pdf,/data\.notes/);
 assert.match(pdf,/data\.validUntil/);
 assert.match(pdf,/ensure\(lineHeight\)/);
});
test("envio mantém modelo de email e troca somente CTA, com PDF anexado",()=>{
 assert.match(send,/Aprovar Proposta e contratar/);
 assert.match(send,/https:\/\/dianavoltolini\.com\.br\/checkout\/ANALISE-FISCAL-INDIVIDUAL/);
 assert.match(send,/attachments:\[\{filename:/);
 assert.match(send,/buildFiscalProposalPdf/);
 assert.match(send,/email_delivery_state:"accepted"/);
 assert.match(send,/fiscalProposalExpiresAt\(new Date\(proposedSentAt\)\)/);
 assert.doesNotMatch(send,/blingRequest|reserve_fiscal_analysis_quote_order/);
});
test("Torre visualiza PDF enviado com autorização administrativa",()=>{
 assert.match(admin,/await requireAdmin\(\)/);
 assert.match(admin,/buildFiscalProposalPdf/);
 assert.match(admin,/Cache-Control":"private, no-store/);
 assert.match(detail,/TorreQuoteInline/);
 assert.match(inline,/Ver Proposta/);
 assert.match(inline,/PDF/);
});
test("endereço antigo aponta para o novo site público",()=>{
 assert.match(landing,/redirect\("https:\/\/dianavoltolini\.com\.br\/solicitar-analise-fiscal"/);
 assert.match(dashboard,/href="https:\/\/dianavoltolini\.com\.br\/solicitar-analise-fiscal"/);
});
