import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
test("formulário privado vinculado à compra paga",()=>{
 const action=read("app/painel/analises-fiscais/complementary-action.ts");
 assert.match(action,/getFiscalClientRequest\(id\)/);
 assert.match(action,/user_id:found.uid/);
 assert.match(action,/23505/);
 const sql=read("supabase/migrations/20261205_fiscal_analysis_complementary.sql");
 assert.match(sql,/request_id uuid primary key/);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all .* anon, authenticated/);
});
test("Torre e cliente consultam resposta e entrega depende dela",()=>{
 assert.match(read("app/painel/analises-fiscais/[id]/page.tsx"),/action=\{submitFiscalComplementary\}/);
 assert.match(read("app/torre/analises-fiscais/[id]/page.tsx"),/Aguardar formulário do cliente/);
 assert.match(read("app/torre/analises-fiscais/service-actions.ts"),/complemento_pendente/);
});
