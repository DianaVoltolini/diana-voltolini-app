import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("publicação usa o modelo compartilhado e registra identidade por landing",()=>{
 const s=read("app/torre/landings/actions.ts");
 assert.match(s,/free_material_delivery/);
 assert.match(s,/free_material_scope_/);
 assert.match(s,/!id&&!shared/);
});
test("cron não reenviará os e-mails de entrega como newsletter",()=>{
 const s=read("lib/marketing/automatic-send.ts");
 assert.match(s,/if\(shared&&model.kind==="manual"&&model.landing_id&&model.audience_kind==="leads"&&!model.interest\)continue/);
});
test("modelo central editável e protegido",()=>{
 assert.match(read("app/torre/modelos-email/transacionais/actions.ts"),/current.event_key!=="free_material_delivery"/);
 assert.match(read("app/torre/modelos-email/actions.ts"),/model.event_key==="free_material_delivery"/);
});
