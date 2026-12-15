// tests/encounter-page-visual-parity.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const page=read("app/painel/encontro-online/page.tsx");
const css=read("app/painel/encontro-online/encounter-page.module.css");
const shared=read("app/painel/product-page.module.css");
const shell=read("app/painel/customer-sidebar.module.css");
const ebook=read("app/painel/ebooks/page.tsx");

test("encontro usa o mesmo cabeçalho e fundo dos produtos do cliente",()=>{
 assert.match(page,/import ProductPage from "\.\.\/product-page"/);
 assert.match(page,/<ProductPage title="Meus Encontros Online"/);
 assert.match(shared,/\.page\{[^}]*background:\s*var\(--dv-soft\)/);
 assert.match(shell,/--dv-soft:\s*#FFFFFF\b/i);
 assert.match(shell,/\.shell\{[^}]*background:\s*var\(--dv-soft\)/);
 assert.doesNotMatch(page,/\.\.\/outros-produtos\/page\.module\.css/);
});
test("encontros e e-books compartilham superfícies neutras, tipografia e ações da Visão Geral",()=>{
 assert.match(css,/border:1px solid var\(--dv-border\)/);
 assert.match(css,/background:var\(--dv-soft\)/);
 assert.match(css,/font:700 var\(--dv-card-title-size\)\/1\.24 var\(--dv-title\)/);
 assert.match(css,/composes:primaryAction from "\.\.\/product-page\.module\.css"/);
 assert.doesNotMatch(css,/border-top:\s*[34]px solid/);
 assert.match(page,/className=\{styles\.encounterCard\}/);
 assert.match(page,/className=\{styles\.primaryButton\}/);
 assert.match(ebook,/className=\{shared\.surface\}/);
 assert.match(ebook,/className=\{shared\.primaryAction\}/);
});
test("alterações visuais preservam materiais, download e preferências",()=>{
 assert.match(page,/purchases\.map\(order/);
 assert.match(page,/origem=encontro/);
 assert.match(page,/publishedMaterials\.map\(material/);
 assert.match(page,/confirmEncounterAttendance/);
 assert.match(page,/termsAcknowledged/);
 assert.match(page,/reminderOptIn/);
});
