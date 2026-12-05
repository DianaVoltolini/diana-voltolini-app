import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const compiledModule={exports:{}};
const transpiled=ts.transpileModule(read("lib/fiscal/analysis-operational-stage.ts"),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText;
vm.runInNewContext(transpiled,{exports:compiledModule.exports,module:compiledModule,Date});
const stage=compiledModule.exports.fiscalAnalysisStage;
const time=Date.parse("2026-12-05T13:00:00.000Z");
const base={requestStatus:"received",paidAt:null,latestQuote:null,orderStatus:null,deliveryReady:false,now:time};
const q=(valid_until,order_id=null,status="sent")=>({valid_until,order_id,status});

test("solicitação recebida -> preparar Proposta; rascunho -> enviar",()=>{
 assert.equal(stage(base).key,"received");
 assert.equal(stage({...base,requestStatus:"quoting",latestQuote:q("2026-12-06T15:00:00Z",null,"draft")}).key,"draft");
});
test("Proposta enviada vigente e expirada sem pedido",()=>{
 assert.equal(stage({...base,requestStatus:"quote_sent",latestQuote:q("2026-12-06T15:00:00Z")}).key,"sent");
 assert.equal(stage({...base,requestStatus:"quote_sent",latestQuote:q("2026-12-04T15:00:00Z")}).key,"expired");
});
test("pedido existente nunca será Proposta vencida, mesmo após 72h",()=>{
 assert.equal(stage({...base,requestStatus:"awaiting_payment",latestQuote:q("2026-12-04T15:00:00Z","order-id","accepted")}).key,"approved");
});
test("pedido pago avança à entrega e conclusão sem liberar antes do pagamento",()=>{
 const paid={...base,requestStatus:"in_progress",paidAt:"2026-12-05T12:00:00Z",latestQuote:q("2026-12-04T15:00:00Z","order-id","accepted")};
 assert.equal(stage({...paid,deliveryReady:false}).key,"paid");
 assert.equal(stage({...paid,deliveryReady:true}).key,"delivery");
 assert.equal(stage({...paid,requestStatus:"completed",deliveryReady:true}).key,"completed");
});
test("painel prioriza ação única e não expõe formulários desnecessários",()=>{
 const detail=read("app/torre/analises-fiscais/[id]/page.tsx");
 const listing=read("app/torre/analises-fiscais/page.tsx");
 assert.match(detail,/fiscalAnalysisStage\(/);
 assert.match(detail,/PRÓXIMA ETAPA/);
 assert.match(detail,/showDraft&&canDraft/);
 assert.match(detail,/showDelivery&&/);
 assert.match(detail,/canComplete&&/);
 assert.match(detail,/name="visible_to_client" value="yes"/);
 assert.match(detail,/<details className=\{ui\.support\}>/);
 assert.doesNotMatch(detail,/Proposta e contratação são etapas separadas/);
 assert.match(detail,/Atendimento individual — mensagens existentes/);
 assert.match(detail,/sendFiscalAdminMessage/);
 assert.doesNotMatch(listing,/Implantação controlada|Preparação para operação|Visualizar telas demonstrativas/);
 assert.match(listing,/className=\{styles\.summary\}/);
});
