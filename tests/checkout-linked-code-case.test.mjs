import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("checkout vinculado valida código sem distinção de caixa",()=>{
 const action=read("app/torre/comercio-v2/produtos/actions.ts");
 const sql=read("supabase/migrations/20261211_checkout_linked_code_case.sql");
 assert.match(action,/sale\.code\.toLowerCase\(\)!==product\.code\.toLowerCase\(\)/);
 assert.match(sql,/id=p_sale_id AND lower\(code\)=lower\(c\.code\)/);
 assert.match(sql,/c\.sales_product_id IS DISTINCT FROM p_sale_id/);
 assert.match(sql,/c\.pricing_mode IS DISTINCT FROM 'catalog'/);
 assert.match(sql,/GRANT EXECUTE.*TO service_role/);
});
