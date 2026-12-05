/**
 * Etapa operacional da Análise Fiscal Individual.
 * Só indica "Proposta vencida" se o prazo acabou e não há pedido registrado.
 * Nunca confundir aprovação/geração da cobrança com pagamento confirmado.
 */
export type FiscalStageInput={
 requestStatus:string;paidAt:string|null;latestQuote:{
  status:string;valid_until:string;order_id:string|null
 }|null;orderStatus:string|null;deliveryReady:boolean;now?:number;
};
export type FiscalStage={
 key:"received"|"draft"|"sent"|"expired"|"approved"|"paid"|"delivery"|"completed"|"cancelled";
 title:string;next:string;description:string;step:number
};
export function fiscalAnalysisStage(input:FiscalStageInput):FiscalStage{
 const {requestStatus,paidAt,latestQuote:quote,orderStatus,deliveryReady}=input;
 const paid=Boolean(paidAt)||orderStatus==="paid"||["paid","in_progress","awaiting_client","completed"].includes(requestStatus);
 if(requestStatus==="completed")return {key:"completed",title:"Serviço concluído",next:"Atendimento finalizado",description:"O documento final permanece disponível ao cliente.",step:5};
 if(requestStatus==="cancelled")return {key:"cancelled",title:"Encerrada",next:"Solicitação encerrada",description:"Histórico preservado para consulta.",step:0};
 if(paid)return {key:deliveryReady?"delivery":"paid",title:deliveryReady?"Entrega disponibilizada":"Pagamento confirmado",next:deliveryReady?"Concluir serviço":"Realizar a entrega",description:deliveryReady?"O arquivo final está disponível ao cliente. Confirme a conclusão do serviço.":"Prepare o documento final e disponibilize-o ao cliente. O serviço não pode ser concluído sem entrega.",step:4};
 if(quote?.order_id||requestStatus==="awaiting_payment"||requestStatus==="quote_accepted"||quote?.status==="accepted")
  return {key:"approved",title:"Proposta aprovada",next:"Aguardar pagamento",description:"O pedido já foi registrado. Acompanhe a cobrança existente; não gere outra.",step:3};
 if(quote?.status==="sent"&&Number.isFinite(new Date(quote.valid_until).getTime())&&new Date(quote.valid_until).getTime()<=(input.now??Date.now()))
  return {key:"expired",title:"Proposta vencida",next:"Oportunidade comercial encerrada por enquanto",description:"Prazo encerrado sem pedido. Preserve o histórico; o contato comercial futuro está registrado na Auditoria.",step:2};
 if(quote?.status==="sent"||requestStatus==="quote_sent")
  return {key:"sent",title:"Proposta enviada",next:"Aguardar aprovação do cliente",description:"Acompanhe a validade. Sem pedido, ainda é possível revisar a Proposta para reenvio.",step:2};
 if(quote?.status==="draft")return {key:"draft",title:"Preparando Proposta",next:"Conferir e enviar a Proposta",description:"Revise valor, escopo e prazo e envie ao cliente por e-mail.",step:1};
 return {key:"received",title:"Solicitação recebida",next:"Preparar Proposta",description:"Analise a dúvida recebida e prepare a primeira versão da Proposta.",step:0};
}
