// tests/fiscal-renewal-payment-method-notice.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const page=read("app/painel/assinatura/gerenciar/page.tsx");
const button=read("app/painel/assinatura/renewal-request.tsx");
test("aviso de renovação ou reativação aparece fora do menu gerenciar",()=>{
 assert.ok(page.indexOf("{(showRenewalNotice||reactivation)&&")>=0);
 assert.ok(page.indexOf("{(showRenewalNotice||reactivation)&&")<page.indexOf("<details className={styles.manageDetails}>"));
 assert.match(page,/Sua assinatura vence em/);
 assert.match(page,/Ver cobrança/);
});
test("clientes podem escolher PIX ou boleto ao solicitar nova cobrança",()=>{
 assert.match(page,/actionLabel=\{reactivation\?"Reativar assinatura":"Quero renovar"\}/);
 assert.match(button,/<option value="pix">PIX<\/option>/);
 assert.match(button,/<option value="boleto">Boleto<\/option>/);
 assert.match(button,/JSON\.stringify\(\{ method \}\)/);
});
