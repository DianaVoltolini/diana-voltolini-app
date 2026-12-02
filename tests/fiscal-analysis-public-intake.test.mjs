import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const page=read("app/solicitar-analise-fiscal/page.tsx");
const torre=read("app/torre/analises-fiscais/page.tsx");
test("o formulário público foi transferido ao site principal",()=>{
 assert.match(page,/redirect\("https:\/\/dianavoltolini\.com\.br\/solicitar-analise-fiscal"/);
 assert.match(torre,/href="https:\/\/dianavoltolini\.com\.br\/solicitar-analise-fiscal"/);
 assert.match(torre,/Cadastro interno/);
});
test("redirect permite apenas parâmetros da confirmação, sem repassar dados arbitrários",()=>{
 assert.match(page,/\["erro","recebida","protocolo"\]/);
 assert.match(page,/new URLSearchParams\(\)/);
});
