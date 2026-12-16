import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const route="app/torre/comercio-v2/produtos/";
const edit=read(route+"novo/page.tsx"),list=read(route+"page.tsx"),delivery=read(route+"materiais/page.tsx"),cards=read(route+"material-card.tsx"),config=read(route+"encounter-configuration.tsx");
test("Código Produto Bling e ID aparecem antes da descrição; operações comerciais continuam explícitas",()=>{
  assert.ok(edit.indexOf("Código Produto Bling")<edit.indexOf('name="description"'));
  assert.ok(edit.indexOf("ID do produto no Bling")<edit.indexOf('name="description"'));
  assert.match(edit,/action=\{sale\?\.data \? saveCommerceBlingId : prepareCommerceSale\}/);
  assert.match(edit,/form="bling-product-form" name="bling_product_id"/);
  assert.match(edit,/action=\{setCommerceCheckout\}/);
  assert.doesNotMatch(edit,/Código interno/);
});
test("materiais elegíveis e programados aparecem no cadastro, não na lista compacta",()=>{
  assert.doesNotMatch(list,/MaterialCard|commerce_v2_product_materials|commerce_v2_materials|commerce_v2_material_product_eligibility/);
  assert.match(edit,/new Set\(\[\.\.\.linkedIds,\.\.\.scheduleByMaterial.keys/);
  assert.match(edit,/MaterialCard/);assert.match(edit,/editarMaterial=/);assert.match(edit,/Pencil/);
  assert.match(cards,/Após confirmação do pagamento/);
  assert.match(cards,/release_date.split\("-"\).reverse\(\).join\("\/"\)/);
  assert.match(cards,/Sem data de liberação definida/);
});
test("editor da liberação abre o material correto e mantém modo/data existentes",()=>{
  assert.match(delivery,/open=\{query.editarMaterial===id\}/);
  assert.match(delivery,/name="materialId" value=\{id\}/);
  assert.match(delivery,/name="releaseMode" defaultValue=\{schedule\?\.release_mode/);
  assert.match(delivery,/name="releaseDate" defaultValue=\{schedule\?\.release_date/);
  assert.match(delivery,/action=\{saveStudentDelivery\}/);
  assert.match(delivery,/action=\{removeStudentDelivery\}/);
  assert.match(delivery,/eligible.some\(m=>m.id===id\)/);
});
test("a melhoria visual não cria turmas ou produtos comerciais adicionais",()=>{
 assert.doesNotMatch(list,/novo\?turma=1|encontro-online\/turmas/);
 assert.doesNotMatch(edit,/Cadastrar turma|turma===/);
 assert.match(config,/action=\{saveEncounterSchedule\}/);
 assert.match(edit,/EncounterConfiguration/);
 assert.match(config,/action=\{saveEncounterAccessLink\}/);
 assert.doesNotMatch(list,/saveEncounterSchedule|saveEncounterAccessLink/);
});
