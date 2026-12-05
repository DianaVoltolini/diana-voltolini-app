import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const page=readFileSync(new URL("../app/painel/analises-fiscais/page.tsx",import.meta.url),"utf8");
const claim=readFileSync(new URL("../app/painel/analises-fiscais/claim-action.ts",import.meta.url),"utf8");
test("cobrança pendente visível apenas ao usuário com email verificado",()=>{
 assert.match(page,/auth\.auth\.getUser\(\)/);
 assert.match(page,/user\.email_confirmed_at&&user\.email/);
 assert.match(page,/\.eq\("customer_email",email\)\.eq\("status","pending"\)/);
 assert.match(page,/row\.user_id===null\|\|row\.user_id===uid/);
 assert.match(page,/mail\(request\.customer_email\)!==email/);
 assert.match(page,/quote\.order_id|quoteByOrder/);
 assert.match(page,/meta\.fiscal_analysis_quote_version!==quote\.version/);
});
test("link do PIX é o existente, tem protocolo HTTPS e não gera cobrança",()=>{
 assert.match(page,/\.from\("payments"\)/);
 assert.match(page,/\.eq\("provider","bling"\)/);
 assert.match(page,/securePaymentUrl\(payment\?\.payment_url\?\?null\)/);
 assert.match(page,/url\.protocol==="https:"/);
 assert.match(page,/Abrir \{item\.paymentMethod==="boleto"/);
 assert.doesNotMatch(page,/blingRequest|reserve_fiscal_analysis_quote_order|\.insert\(|\.update\(/);
});
test("pagamento pendente não libera atendimento, e vinculação continua apenas para pago",()=>{
 assert.match(page,/\.not\("paid_at","is",null\)/);
 assert.match(page,/Minhas contratações aguardando pagamento/);
 assert.match(page,/Meus atendimentos/);
 assert.match(claim,/\.eq\("customer_email",email\)\.eq\("status","paid"\)/);
 assert.match(claim,/user\.email_confirmed_at/);
});
