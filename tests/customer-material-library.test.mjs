import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const require=createRequire(import.meta.url);
function loadTs(path,override={}) {
  const code=ts.transpileModule(read(path),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,
  }}).outputText;
  const loaded={exports:{}};
  const dependency=name=>Object.hasOwn(override,name)?override[name]:name.endsWith(".module.css")?new Proxy({},{
    get:(_,key)=>typeof key==="string"&&key!=="__esModule"?key:undefined,
  }):require(name);
  new Function("require","module","exports",code)(dependency,loaded,loaded.exports);
  return loaded.exports;
}
const model=loadTs("lib/customer/material-library.ts");
const {studentMaterialEntry}=loadTs("app/painel/material-entry.ts",{"@/lib/customer/material-library":model});
const icon=loadTs("app/painel/customer-icon.tsx");
const card=loadTs("app/painel/material-card.tsx",{"./customer-icon":icon,"@/lib/customer/material-library":model,
  "next/image":()=>React.createElement("span",null,"capa")});
const {default:Library}=loadTs("app/painel/material-library.tsx",{
  "./material-card":card,"./customer-icon":icon,"@/lib/customer/material-library":model
});

const base={id:"1",title:"Material",category:"ebook",mime:"application/pdf",hasCover:true,
 releaseDate:null,publicationDate:null,updatedAt:null,expiresAt:null};
const href="/api/commerce-v2/materials/1/download?pedido=2";
test("material library groups available and scheduled entries by civil date, unknown dates last",()=>{
  const entries=[
    {id:"3",available:false,releaseDate:"2027-01-18"},
    {id:"1",available:true},
    {id:"4",available:false,releaseDate:null},
    {id:"2",available:true,releaseDate:"2026-12-15"},
    {id:"5",available:false,releaseDate:"2027-01-18"},
    {id:"6",available:false,releaseDate:"2027-01-22"},
  ];
  const result=model.groupMaterials(entries);
  assert.deepEqual(result.available.map(e=>e.id),["1","2"]);
  assert.deepEqual(result.scheduled.map(([d,es])=>[d,es.map(e=>e.id)]),[
    ["2027-01-18",["3","5"]],["2027-01-22",["6"]],["",["4"]]
  ]);
  assert.equal(model.materialDateLabel("2027-01-18"),"18/01/2027");
});

test("only released materials get links, PDF preview and authorized cover",()=>{
  const scheduled=studentMaterialEntry({...base,isReleased:false},href);
  assert.equal(scheduled.available,false);
  assert.equal(scheduled.downloadHref,undefined);
  assert.equal(scheduled.previewHref,undefined);
  assert.equal(scheduled.coverHref,undefined);
  const released=studentMaterialEntry({...base,isReleased:true},href);
  assert.equal(released.downloadHref,href);
  assert.equal(released.previewHref,href+"&mode=view");
  assert.equal(released.coverHref,href+"&mode=cover");
  const sheet=studentMaterialEntry({...base,isReleased:true,hasCover:false,mime:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},href);
  assert.equal(sheet.format,"Excel");
  assert.equal(sheet.previewHref,undefined);
  assert.equal(sheet.coverHref,undefined);
});
test("new and updated markers only describe real, recent dates for available items",()=>{
  const now=Date.parse("2026-12-15T12:00:00Z");
  assert.equal(model.materialFreshness({available:true,publicationDate:"2026-12-14"},now),"Novo");
  assert.equal(model.materialFreshness({available:true,publicationDate:"2026-12-14",updatedAt:"2026-12-15T10:00:00Z"},now),"Atualizado");
  assert.equal(model.materialFreshness({available:false,publicationDate:"2026-12-14"},now),undefined);
  assert.equal(model.materialFreshness({available:true,publicationDate:"2026-12-16"},now),undefined);
  assert.equal(model.materialFreshness({available:true,updatedAt:"2026-12-01T12:00:00Z"},now),undefined);
});
test("rendered library shows access, two availability groups, correct total and no action on locked cards",()=>{
  const available=studentMaterialEntry({...base,id:"pdf",title:"E-book PDF",hasCover:false,isReleased:true},href);
  const scheduled=studentMaterialEntry({...base,id:"sheet",title:"Planilha programada",isReleased:false,releaseDate:"2027-01-18"},"/private-dormant");
  const html=renderToStaticMarkup(React.createElement(Library,{title:"Materiais do encontro",accessLabel:"Acesso até 10/02/2027",entries:[scheduled,available]}));
  assert.match(html,/1 de 2 disponíveis/);
  assert.match(html,/Acesso até 10\/02\/2027/);
  assert.ok(html.indexOf("E-book PDF")<html.indexOf("Planilha programada"));
  assert.match(html,/18\/01\/2027/);
  assert.match(html,/Visualizar PDF/);
  assert.match(html,/Baixar material/);
  assert.doesNotMatch(html,/private-dormant|<iframe/);
  const malicious=renderToStaticMarkup(React.createElement(card.default,{entry:{...available,available:false}}));
  assert.doesNotMatch(malicious,/href=|<dialog|capa/);
});
test("desktop/mobile use a responsive grid and all four customer sections reuse the card",()=>{
  const css=read("app/painel/material-library.module.css");
  assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css,/@media\(max-width:760px\)\{\.grid\{grid-template-columns:1fr\}/);
  for(const path of ["encontro-online/page.tsx","ebooks/page.tsx","analises-fiscais/[id]/page.tsx"])
    assert.match(read("app/painel/"+path),/<MaterialLibrary /);
  assert.match(read("app/painel/assinatura/fiscal-library.tsx"),/<MaterialCard /);
  const meeting=read("app/painel/encontro-online/page.tsx");
  assert.ok(meeting.indexOf("<MaterialLibrary")<meeting.indexOf("Orientações e lembretes"));
  const meetingCss=read("app/painel/encontro-online/encounter-page.module.css");
  assert.match(meetingCss,/\.eventBody\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
});
