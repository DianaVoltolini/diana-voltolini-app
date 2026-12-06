import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
test("relatório privado, publicado exclusivamente após ação administrativa",()=>{
 const sql=read("supabase/migrations/20261206_fiscal_analysis_report.sql");
 assert.match(sql,/enable row level security/);
 assert.match(sql,/r.paid_at is null/);
 assert.match(sql,/report.updated_at is distinct from p_expected_updated_at/);
 assert.match(sql,/set published_at=now\(\)/);
 assert.match(sql,/set status='completed'/);
 const action=read("app/torre/analises-fiscais/report-actions.ts");
 assert.match(action,/await requireAdmin\(\)/);
 assert.match(action,/p_publish:false/);assert.match(action,/p_publish:true/);
 const page=read("app/painel/analises-fiscais/[id]/page.tsx");
 assert.match(page,/getFiscalClientRequest\(id\)/);
 assert.match(page,/\.not\("published_at","is",null\)/);
});
