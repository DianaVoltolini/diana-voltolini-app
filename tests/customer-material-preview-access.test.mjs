import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import {NextRequest} from "next/server.js";
const require=createRequire(import.meta.url);
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const materialId="11111111-1111-1111-1111-111111111111";
const orderId="22222222-2222-2222-2222-222222222222";
const file={storage_path:"private/document.pdf",file_mime:"application/pdf",original_filename:"document.pdf",cover_path:"covers/33333333-3333-3333-3333-333333333333.webp"};
const path="app/api/commerce-v2/materials/[id]/download/route.ts";
const code=ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function mock(options={}) {
  const signs=[],filters=[];
  const client={auth:{getUser:async()=>({data:{user:options.auth===false?null:{id:"customer"}}})}};
  const order={id:orderId,product_id:"p",paid_at:"2026-12-10",created_at:"2026-12-10",access_days:90};
  const db={from(table){
    const chain={select(){return chain},eq(k,v){filters.push([table,k,v]);return chain},not(){return chain},maybeSingle:async()=>({data:table==="orders"?(options.order===false?null:order):{...file,...options.file}})};
    return chain;
  },storage:{from(bucket){return {createSignedUrl:async(storagePath,ttl,opts)=>{
    signs.push({bucket,storagePath,ttl,opts});
    return {data:{signedUrl:"https://storage.example.test/signed"}};
  }}}}};
  const mocks={"@/lib/supabase/server":{createClient:async()=>client},"@/lib/supabase/admin":{getSupabaseAdmin:()=>db},
    "@/lib/commerce-v2/student-delivery":{getStudentMaterialsForOrder:async()=>[{id:materialId,title:"Document",isReleased:options.released!==false}]}};
  const loaded={exports:{}};
  new Function("require","module","exports",code)(x=>mocks[x]??require(x),loaded,loaded.exports);
  const request=mode=>new NextRequest("https://example.test/api/material?pedido="+orderId+(mode?"&mode="+mode:""));
  return {signs,filters,get:mode=>loaded.exports.GET(request(mode),{params:Promise.resolve({id:materialId})})};
}
test("all three modes deny missing owner, payment eligibility or release before signing",async()=>{
  for(const mode of ["","view","cover"]){
    for(const [options,status] of [[{auth:false},401],[{order:false},403],[{released:false},403]]){
      const route=mock(options);
      const response=await route.get(mode);
      assert.equal(response.status,status);
      assert.equal(route.signs.length,0);
    }
  }
});
test("eligible owner may download, view PDF inline or view the registered image cover with short private URLs",async()=>{
  for(const mode of ["","view","cover"]){
    const route=mock();
    const response=await route.get(mode);
    assert.equal(response.status,303);
    assert.equal(response.headers.get("cache-control"),"private,no-store");
    assert.deepEqual(route.signs.map(r=>[r.bucket,r.storagePath,r.ttl]),[
      ["commerce-v2-materials",mode==="cover"?file.cover_path:file.storage_path,60]
    ]);
    assert.equal(route.signs[0].opts?.download,mode===""?"document.pdf":undefined);
    assert.ok(route.filters.some(f=>f[0]==="orders"&&f[1]==="user_id"&&f[2]==="customer"));
    assert.ok(route.filters.some(f=>f[0]==="orders"&&f[1]==="status"&&f[2]==="paid"));
  }
});
test("non-PDF preview and missing or invalid cover are rejected without creating a link",async()=>{
  for(const [mode,override,status] of [
    ["view",{file_mime:"application/zip"},415],
    ["cover",{cover_path:null},404],
    ["cover",{cover_path:"private/document.pdf"},404],
    ["cover",{cover_path:"covers/33333333.html"},404],
  ]){
    const route=mock({file:override});
    assert.equal((await route.get(mode)).status,status);
    assert.equal(route.signs.length,0);
  }
});
test("legacy and fiscal preview keep existing authorization and do not change default download",()=>{
  const encounter=read("app/api/encounters/materials/[id]/download/route.ts");
  assert.match(encounter,/if\(!purchasedEncounterAccess\(order,await getEncounterSchedule\(order\.product_id\)\)\.active\)/);
  assert.ok(encounter.indexOf('if(!purchasedEncounterAccess')<encounter.indexOf('const view='));
  assert.match(encounter,/view&&extension!=="pdf"/);
  assert.match(encounter,/download:view\?undefined:safeName/);
  const fiscal=read("app/api/fiscal-analysis/files/[id]/route.ts");
  assert.ok(fiscal.indexOf("if(!canRead)")<fiscal.indexOf("const view="));
  assert.match(fiscal, /attachment\.media_type!=="application\/pdf"/);
  assert.match(fiscal, /"%PDF-"/);
  assert.match(fiscal, /view\?"inline":"attachment"/);
});
