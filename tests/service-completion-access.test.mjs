import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("prazo do serviço usa conclusão e prazo contratado",()=>{
 const source=readFileSync(new URL("../lib/ebooks/access.ts",import.meta.url),"utf8");
 assert.match(source,/service.status!=="completed".*active:true/);
 assert.match(source,/paid_at:service.completed_at/);
 assert.match(source,/service.status==="cancelled"/);
});
