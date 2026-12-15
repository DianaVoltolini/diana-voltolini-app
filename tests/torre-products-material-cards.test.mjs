import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const route="app/torre/comercio-v2/produtos/";
const edit=read(route+"novo/page.tsx"),list=read(route+"page.tsx"),delivery=read(route+"materiais/page.tsx"),cards=read(route+"material-card.tsx");
test("Código Produto Bling e ID aparecem antes da descrição; operações comerciais continuam explícitas",()=>{
  assert.ok(edit.indexOf("Código Produto Bling")<edit.indexOf('name="description"'));
  assert.ok(edit.indexOf("ID do produto no Bling")<edit.indexOf('name="description"'));
  assert.match(edit,/action=\{sale\?\.data \? saveCommerceBlingId : prepareCommerceSale\}/);
  assert.match(edit,/form="bling-product-form" name="bling_product_id"/);
  assert.match(edit,/action=\{setCommerceCheckout\}/);
  assert.doesNotMatch(edit,/Código interno/);
});
test("listagem e editor mostram materiais elegíveis e programados inclusive os sem liberação",()=>{
  assert.match(list,/new Set\(\[\.\.\.eligible\.map/);
  assert.match(edit,/new Set\(\[\.\.\.linkedIds,\.\.\.scheduleByMaterial.keys/);
  for(const page of [list,edit]){assert.match(page,/MaterialCard/);assert.match(page,/editarMaterial=/);assert.match(page,/Pencil/)}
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
 assert.match(list,/action=\{saveEncounterSchedule\}/);
 assert.match(list,/action=\{saveEncounterAccessLink\}/);
});
