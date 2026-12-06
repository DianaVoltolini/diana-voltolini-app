import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const actions=read("app/torre/comercio-v2/produtos/actions.ts");
const fields=read("app/torre/comercio-v2/produtos/novo/PricingModeFields.tsx");
const sql=read("supabase/migrations/20261206_commerce_v2_pricing_mode.sql");
test("modo individual não altera ofertas e mantém análise por proposta",()=>{
 assert.match(actions,/pricingMode === "catalog" && form.get\("manage_price"\) === "yes"/);
 assert.match(actions,/code === "ANALISE-FISCAL-INDIVIDUAL" && pricingMode !== "individual"/);
 assert.match(actions,/existing.sales_product_id && code !== "ANALISE-FISCAL-INDIVIDUAL"/);
 assert.match(fields,/disabled=\{mode==="individual"\}/);
 assert.match(sql,/set pricing_mode = 'individual'/);
 assert.doesNotMatch(sql,/delete from|update public\.commerce_v2_offers/i);
});
