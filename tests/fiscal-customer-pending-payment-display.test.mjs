import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const page=read("app/painel/analises-fiscais/page.tsx");
const claim=read("app/painel/analises-fiscais/claim-action.ts");
test("listagem de análises não contém cobranças ou vinculação",()=>{
 assert.match(page,/\.eq\("user_id",userId\)\.not\("paid_at","is",null\)/);
 assert.doesNotMatch(page,/loadPendingAnalyses|Minhas contratações aguardando pagamento|Vincular uma contratação paga/);
 assert.doesNotMatch(page,/Verificar pagamento confirmado|payment_url|reserve_fiscal_analysis_quote_order/);
});
test("vinculação segura já existente permanece isolada da listagem",()=>{
 assert.match(claim,/\.eq\("customer_email",email\)\.eq\("status","paid"\)/);
 assert.match(claim,/user\.email_confirmed_at/);
 assert.doesNotMatch(page,/claimPaidFiscalAnalyses/);
});
