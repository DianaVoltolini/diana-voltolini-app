import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const page=read("app/torre/comercio-v2/produtos/novo/page.tsx");
const actions=read("app/torre/comercio-v2/produtos/actions.ts");
const material=read("app/torre/biblioteca/materiais/novo/page.tsx");
test("editor usa caixas de seleção no mesmo formulário e mantém entregas",()=>{
 assert.match(page,/action=\{saveCommerceV2Product\}/);
 assert.match(page,/type="checkbox" name="eligible_material_ids"/);
 assert.match(page,/defaultChecked=\{linkedIds.has\(material.id\)\}/);
 assert.match(page,/Configurar entregas/);
 assert.match(page,/Histórico de preços/);
 assert.match(material,/commerce_v2_material_product_eligibility/);
});
test("salvamento usa o vínculo compartilhado e remove somente os desmarcados",()=>{
 assert.match(actions,/originalIds.filter\(value => !materialIds.includes\(value\)\)/);
 assert.match(actions,/commerce_v2_material_product_eligibility/);
 assert.match(actions,/commerce_v2_remove_product_material/);
 assert.match(actions,/materiais_conflito/);
 assert.match(actions,/await saveExtras\(created.id\)/);
 assert.match(actions,/await saveExtras\(id\)/);
});
test("preço preserva versão, metadados e evita revisão sem mudança",()=>{
 for(const field of ["regular_price","promotional_price","promo_starts_on","promo_ends_on"]) assert.ok(page.includes('name="'+field+'"'));
 assert.match(actions,/promo >= normal/);
 assert.match(actions,/Object.entries\(fields\).some/);
 assert.match(actions,/\.eq\("version",offerVersion\)/);
 assert.match(actions,/preco_conflito/);
});
