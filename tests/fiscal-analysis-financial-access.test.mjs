import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("a Proposta enviada atualiza todos os estados de entrada permitidos",()=>{
 const code=read("app/torre/analises-fiscais/send-quote-action.ts");
 assert.match(code,/\.in\("status",\["received","awaiting_details","quoting"\]\)/);
 assert.match(code,/fiscalProposalExpiresAt/);
});
test("vínculo financeiro exige autenticação, e-mail confirmado e pagamento efetivo",()=>{
 const code=read("app/painel/analises-fiscais/claim-action.ts");
 assert.match(code,/auth\.auth\.getUser\(\)/);
 assert.match(code,/user\.email_confirmed_at/);
 assert.match(code,/\.eq\("customer_email",email\)\.eq\("status","paid"\)/);
 assert.match(code,/\.not\("paid_at","is",null\)/);
 assert.match(code,/\.is\("user_id",null\)/);
 assert.match(code,/quote\.status!=="accepted"/);
 assert.match(code,/quote\.amount_cents!==order\.amount_cents/);
 assert.match(code,/request\.customer_email\.trim\(\)\.toLowerCase\(\)!==email/);
 assert.match(code,/\.update\(\{user_id:user\.id/);
 assert.doesNotMatch(code,/reserve_fiscal_analysis_quote_order|blingRequest/);
});
test("cliente abre apenas o histórico contratado, sem vinculação financeira na listagem",()=>{
 const code=read("app/painel/analises-fiscais/page.tsx");
 assert.match(code,/\.eq\("user_id",userId\)\.not\("paid_at","is",null\)/);
 assert.match(code,/href=\{"\/painel\/analises-fiscais\/"\+item\.id\}/);
 assert.doesNotMatch(code,/claimPaidFiscalAnalyses|Verificar pagamento confirmado/);
});
test("link antigo da Proposta redireciona ao site principal, mantendo a identidade do token",()=>{
 const code=read("app/proposta/analise-fiscal/[token]/page.tsx");
 assert.match(code,/https:\/\/dianavoltolini\.com\.br\/proposta\/analise-fiscal\//);
 assert.match(code,/^[\s\S]*redirect\(/);
 const payment=read("lib/fiscal/analysis-proposal-payment.ts");
 assert.match(payment,/fiscal_analysis_quote_id/);
 assert.match(payment,/fiscal_analysis_quote_version/);
 assert.match(payment,/fiscal_analysis_request_id/);
 assert.match(payment,/\.eq\("provider","bling"\)/);
 assert.doesNotMatch(payment,/\.insert\(|\.upload\(|blingRequest/);
});
