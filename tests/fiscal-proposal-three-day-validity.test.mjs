import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(file)=>readFileSync(new URL("../"+file,import.meta.url),"utf8");

test("prazo da Proposta é 72 horas corridas a partir da emissão",()=>{
 const source=read("lib/fiscal/proposal-validity.ts");
 assert.match(source,/FISCAL_PROPOSAL_VALIDITY_HOURS=72/);
 assert.match(source,/issuedAt\.getTime\(\)\+FISCAL_PROPOSAL_VALIDITY_HOURS\*60\*60\*1000/);
 assert.match(source,/America\/Sao_Paulo/);
});
test("rascunho não exige validade manual nem inicia prazo comercial",()=>{
 const ui=read("app/torre/analises-fiscais/[id]/page.tsx");
 const draft=read("app/torre/analises-fiscais/actions.ts");
 assert.match(ui,/3 dias corridos \(72 horas\) a partir do envio/);
 assert.doesNotMatch(ui,/name="valid_until"/);
 assert.doesNotMatch(draft,/read\(form,"valid_until"/);
 assert.match(draft,/fiscalProposalExpiresAt\(new Date\(\)\)/);
});
test("envio efetiva prazo e token juntos somente após sucesso SMTP",()=>{
 const action=read("app/torre/analises-fiscais/send-quote-action.ts");
 assert.match(action,/const proposedSentAt=new Date\(\)\.toISOString\(\)/);
 assert.match(action,/const proposedExpiresAt=fiscalProposalExpiresAt\(new Date\(proposedSentAt\)\)/);
 assert.match(action,/valid_until:expiresAt,token_expires_at:expiresAt/);
 assert.match(action,/email_delivery_state:"failed"/);
 assert.doesNotMatch(action,/FISCAL_ANALYSIS_VARIABLE_CHECKOUT_ENABLED/);
 assert.match(action,/Proposta de Análise Fiscal Individual/);
});
test("proposta pública é servida pelo site principal e preserva o prazo comercial",()=>{
 const page=read("app/proposta/analise-fiscal/[token]/page.tsx");
 const validity=read("lib/fiscal/proposal-validity.ts");
 assert.match(page,/redirect\("https:\/\/dianavoltolini\.com\.br\/proposta\/analise-fiscal\//);
 assert.match(validity,/fiscalProposalExpiresLabel/);
 assert.match(validity,/America\/Sao_Paulo/);
});
