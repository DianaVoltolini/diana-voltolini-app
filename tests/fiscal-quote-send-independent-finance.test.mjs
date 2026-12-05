import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const send=read("app/torre/analises-fiscais/send-quote-action.ts");
const detail=read("app/torre/analises-fiscais/[id]/page.tsx");
const listing=read("app/torre/analises-fiscais/page.tsx");
const proposal=read("app/proposta/analise-fiscal/[token]/page.tsx");
test("server action envia a Proposta sem depender da integração financeira",()=>{
 assert.match(send,/await requireAdmin\(\)/);
 assert.match(send,/FISCAL_ANALYSIS_QUOTE_EMAIL_ENABLED==="0"/);
 assert.doesNotMatch(send,/FISCAL_ANALYSIS_VARIABLE_CHECKOUT_ENABLED/);
 assert.match(send,/status:"sent"/);
 assert.match(send,/fiscalProposalExpiresAt\(new Date\(sentAt\)\)/);
 assert.match(send,/\.in\("email_delivery_state",\["idle","failed"\]\)/);
 assert.match(send,/\.eq\("email_send_claim",claim\)/);
 assert.doesNotMatch(send,/\.from\("orders"\)|blingRequest|reserve_fiscal_analysis_quote_order/);
});
test("Torre só oferece envio no estágio de rascunho, sem acoplar ao checkout",()=>{
 assert.match(detail,/const canSend=Boolean\(draft/);
 assert.match(detail,/fiscalQuoteTokenReady\(\)/);
 assert.match(detail,/process\.env\.SMTP_HOST/);
 assert.match(detail,/Enviar Proposta por e-mail/);
 assert.doesNotMatch(detail,/FISCAL_ANALYSIS_VARIABLE_CHECKOUT_ENABLED/);
 assert.doesNotMatch(listing,/Preparação para operação/);
});
test("link público da Proposta sai do aplicativo, mas envio segue independente do financeiro",()=>{
 assert.match(proposal,/redirect\("https:\/\/dianavoltolini\.com\.br\/proposta\/analise-fiscal\//);
 assert.doesNotMatch(send,/FISCAL_ANALYSIS_VARIABLE_CHECKOUT_ENABLED/);
});
