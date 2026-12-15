import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const customer=read("app/painel/analises-fiscais/[id]/page.tsx");
const form=read("app/painel/analises-fiscais/feedback-action.ts");
const sharedForm=read("app/painel/avaliacoes/review-form.tsx");
const validation=read("lib/customer/review-form.ts");
const db=read("supabase/migrations/20261205_fiscal_analysis_feedback.sql");
const torre=read("app/torre/analises-fiscais/[id]/page.tsx");
const purchases=read("app/painel/minhas-compras/page.tsx");
const css=read("app/painel/minhas-compras/purchases.module.css");
test("etapa informações complementares só se destaca quando cliente precisa responder",()=>{
 assert.match(customer,/statusLabel.*awaiting_client:"Informações complementares"/);
 assert.match(customer,/const initialPending=canReply&&!initialInfo&&!initialInfoError/);
 assert.match(customer,/const needsInfo=initialPending\|\|item.status==="awaiting_client"/);
 assert.match(customer,/steps=\["Contratação","Pagamento","Análise","Informações complementares","Entrega","Avaliação"\]/);
 assert.match(customer,/Precisamos de informações complementares/);
 assert.match(customer,/sendFiscalClientMessage/);
 assert.match(customer,/uploadFiscalClientFile/);
});
test("cliente vê entrega e escopo contratado sem duplicar acesso ou criar cobrança",()=>{
 assert.match(customer,/await getFiscalClientRequest\(id\)/);
 assert.match(customer,/const deliveries=/);
 assert.match(customer,/uploaded_by_role==="admin"/);
 assert.match(customer,/fiscal_analysis_quotes/);
 assert.match(customer,/contractedQuote\.scope/);
 assert.doesNotMatch(customer,/reserve_fiscal_analysis_quote_order|blingRequest/);
});
test("feedback depende de conclusão e da identidade do cliente, uma por contratação",()=>{
 assert.match(form,/await getFiscalClientRequest\(id\)/);
 assert.match(form,/found\.request\.status!=="completed"/);
 assert.match(form,/!found\.request\.paid_at/);
 assert.match(form,/request_id:id,user_id:found\.uid/);
 assert.match(form,/parseReviewForm\(form\)/);
 assert.match(validation,/allow_publication:consent!=="private",allow_name_publication:consent==="named"/);
 assert.match(db,/request_id uuid not null unique/);
 assert.match(db,/rating between 1 and 5/);
 assert.match(db,/r\.user_id=new\.user_id and r\.status='completed' and r\.paid_at is not null/);
 assert.match(db,/enable row level security/);
 assert.match(db,/revoke all on public\.fiscal_analysis_feedback from public, anon, authenticated/);
});
test("nenhum depoimento publicado automaticamente e Torre mostra consentimento",()=>{
 assert.match(customer,/allow_publication/);
 assert.match(sharedForm,/value="private" defaultChecked/);
 assert.match(sharedForm,/value="named"/);
 assert.match(torre,/Avaliação do cliente/);
 assert.match(torre,/allow_publication/);
 assert.match(torre,/revisão editorial/);
 assert.doesNotMatch(form,/publish|site\.|social_post|instagram|facebook/);
});
test("Minhas Compras usa cartões compactos, título e protocolo separados",()=>{
 assert.match(purchases,/name:"Análise Fiscal Individual"/);
 assert.match(purchases,/reference:item\.protocol/);
 assert.match(purchases,/className=\{styles\.reference\}/);
 assert.match(css,/\.grid\{display:grid;grid-template-columns:repeat\(2/);
 assert.match(css,/@media\(max-width:800px\)/);
});

test("entrega aparece apenas quando existe documento final disponível",()=>{
 assert.match(customer,/\{delivered&&!fileError&&<section/);
 assert.doesNotMatch(customer,/Aguardando entrega/);
});
