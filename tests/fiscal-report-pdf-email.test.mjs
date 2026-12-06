import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
test("PDF somente para o titular e após publicação",()=>{
 const route=read("app/api/fiscal-analysis/reports/[id]/route.ts");
 assert.match(route,/getFiscalClientRequest\(id\)/);
 assert.match(route,/status!=="completed"/);
 assert.match(route,/not\("published_at","is",null\)/);
 assert.match(route,/private, no-store/);
 assert.match(route,/application\/pdf/);
 assert.match(read("app/painel/analises-fiscais/[id]/page.tsx"),/Baixar relatório em PDF/);
});
test("confirmação para o cliente depois da gravação única",()=>{
 const action=read("app/painel/analises-fiscais/complementary-action.ts");
 assert.ok(action.indexOf('notifyFiscalAnalysisService(id,"complementary_received")')>action.indexOf('if(error)'));
 assert.match(read("lib/fiscal/analysis-notifications.ts"),/complementary_received:\{[^\n]+to:"client"/);
});

test("layout editorial e identidade da entrega",()=>{
 const pdf=read("lib/fiscal/analysis-report-pdf.ts");
 assert.match(pdf,/logo-light\.png/);
 assert.match(pdf,/Apresentação/);
 assert.match(pdf,/contextualiza/);
 assert.match(pdf,/pages\.length/);
 assert.match(pdf,/addAnnot/);
 assert.match(pdf,/assinatura-fiscal/);
 const web=read("components/fiscal-analysis-report.tsx");
 assert.match(web,/ANÁLISE FISCAL INDIVIDUAL</);
 assert.match(web,/assinatura-fiscal/);
});

test("checklist PDF usa quadrado vetorial sem duplicar marcador",()=>{
 const pdf=read("lib/fiscal/analysis-report-pdf.ts");
 assert.ok(pdf.includes('text.replace(/^\\s*\\[[ xX]\\]\\s*/,"")'));
 assert.ok(pdf.includes("color:task?pale:cream"));
 assert.ok(pdf.includes("borderColor:gold,borderWidth:1"));
});
test("revisão exige administração, pagamento, publicação e versão vigente",()=>{
 const action=read("app/torre/analises-fiscais/report-actions.ts").split("export async function reviseFiscalReport")[1];
 assert.match(action,/requireAdmin\(\)/);
 assert.match(action,/status!=="completed"/);
 assert.match(action,/!request\.paid_at/);
 assert.match(action,/eq\("updated_at",version\)/);
 assert.match(action,/not\("published_at","is",null\)/);
 assert.match(read("app/torre/analises-fiscais/[id]/page.tsx"),/Editar entrega publicada/);
});

test("PDF administrativo exige administrador e permite conferir a versão salva",()=>{
 const route=read("app/api/fiscal-analysis/reports/[id]/route.ts");
 assert.ok(route.includes('searchParams.get("admin")==="1"'));
 assert.ok(route.includes("try{await requireAdmin();}catch{return new Response(null,{status:404});}"));
 assert.ok(route.includes('admin?query:query.not("published_at","is",null)'));
 assert.ok(route.includes("!record?.paid_at"));
 const torre=read("app/torre/analises-fiscais/[id]/page.tsx");
 assert.match(torre,/Baixar relatório em PDF/);
 assert.match(torre,/Baixar prévia em PDF/);
});
