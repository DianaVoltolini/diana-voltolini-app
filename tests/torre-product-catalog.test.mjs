import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const folder="app/torre/comercio-v2/produtos/";
const exports={};vm.runInNewContext(ts.transpileModule(read(folder+"catalog-filter.ts"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports});
const {filterCatalog,catalogPage,validCatalogType}=exports;
const rows=Array.from({length:30},(_,i)=>({id:String(i),name:i%2?"Análise Fiscal "+i:"E-book IBS "+i,code:"SKU-"+i,product_type:i%2?"service":"ebook",checkout:i%2?"proposal":"enabled"}));
test("30 cadastros são paginados sem repetição nem perda",()=>{
 const first=catalogPage(rows,1),second=catalogPage(rows,2);
 assert.equal(first.items.length,15);assert.equal(second.items.length,15);assert.equal(first.pages,2);
 assert.equal(new Set([...first.items,...second.items].map(p=>p.id)).size,30);
 assert.equal(catalogPage(rows,100).page,2);
 assert.equal(catalogPage([],3).page,1);
});
test("pesquisa sem acento por nome ou código, tipo e situação cumulativos",()=>{
 assert.equal(filterCatalog(rows,{search:"analise fiscal",type:"service",checkout:"proposal"}).length,15);
 assert.equal(filterCatalog(rows,{search:"SKU-13",type:"",checkout:""}).length,1);
 assert.equal(filterCatalog(rows,{search:"IBS",type:"produtos",checkout:"enabled"}).length,15);
 assert.equal(filterCatalog(rows,{search:"IBS",type:"service",checkout:""}).length,0);
 assert.equal(validCatalogType("servicos"),"service");assert.equal(validCatalogType("invalid"),"");
});
test("lista não consulta materiais, preços, agenda ou links e aponta ao cadastro individual",()=>{
 const page=read(folder+"page.tsx"),table=read(folder+"products-table.tsx"),editor=read(folder+"novo/page.tsx");
 assert.match(page,/await requireAdmin\(\)/);
 assert.doesNotMatch(page,/commerce_v2_materials|commerce_v2_product_materials|commerce_v2_offers|encounter_access_links|encounter_schedules|MaterialCard/);
 assert.match(table,/Limpar filtros/);
 assert.match(table,/catalogPage\(filtered,requestedPage\)/);
 assert.match(table,/produtos\/novo\?editar=/);
 assert.doesNotMatch(table,/Excluir|Configurar entregas|MaterialCard/);
 assert.match(editor,/Excluir cadastro/);
 assert.match(editor,/Configurar entregas/);
 assert.match(editor,/EncounterClasses/);
});
test("agenda e link pertencem ao produto selecionado; programação de turmas existentes é preservada",()=>{
 const config=read(folder+"encounter-configuration.tsx"),actions=read(folder+"actions.ts"),tower=read("app/torre/encontro-online/page.tsx");
 assert.match(config,/classes\?\.some\(t=>t.class_number>1\)/);
 assert.match(config,/name="product_id" value=\{salesId\}/);
 assert.match(actions,/\.eq\("sales_product_id",id\)\.eq\("product_type","online_event"\)/);
 assert.match(actions,/encounterConfigurationDestination\(product.id,\{agendaSalva:"1"\}\)/);
 assert.match(actions,/encounterConfigurationDestination\(product.id,\{linkSalvo:"1"\}\)/);
 assert.match(actions,/classes\?\.some\(t=>t.class_number>1\)/);
 assert.match(tower,/encodeURIComponent\(event.catalog.id\)\+"#links-encontros"/);
});
