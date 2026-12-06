import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const editor=read("app/torre/biblioteca/materiais/novo/MaterialTypeLanding.tsx"),save=read("app/torre/biblioteca/materiais/salvar/route.ts"),list=read("app/torre/biblioteca/materiais/materials-table.tsx");
test("seleção e filtro aparecem somente no tipo gratuito",()=>{
 assert.match(editor,/category==="material_gratuito"/);
 assert.match(editor,/name="landing_ids"/);
 assert.match(editor,/defaultChecked=\{linked\}/);
 assert.match(list,/category==="material_gratuito"/);
 assert.match(list,/Landing Pages relacionadas/);
});
test("vínculo único, PDF obrigatório e proteção de publicação",()=>{
 assert.match(save,/category==="material_gratuito"/);
 assert.match(save,/mime!=="application\/pdf"/);
 assert.match(save,/\.update\(\{material_id:materialId\}\)/);
 assert.match(save,/\.is\("material_id",null\)/);
 assert.match(save,/\.neq\("status","published"\)/);
 assert.match(editor,/disabled=\{locked\|\|occupied\}/);
});
