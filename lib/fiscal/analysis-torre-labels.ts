/** Textos da Torre; identificadores técnicos permanecem inalterados no banco. */
const requestLabels:Record<string,string>={
 received:"Solicitação recebida",
 awaiting_details:"Aguardando informações",
 quoting:"Preparando Proposta",
 quote_sent:"Proposta enviada",
 quote_accepted:"Proposta aprovada",
 awaiting_payment:"Aguardando pagamento",
 paid:"Pagamento confirmado",
 in_progress:"Em análise",
 awaiting_client:"Aguardando informações do cliente",
 completed:"Concluída",
 expired:"Prazo encerrado",
 cancelled:"Cancelada"
};
const proposalLabels:Record<string,string>={
 draft:"Rascunho",sent:"Enviada",accepted:"Aceita — contratação iniciada",
 expired:"Prazo encerrado",revoked:"Substituída por revisão"
};
const eventLabels:Record<string,string>={
 request_received_public:"Solicitação recebida pelo formulário",
 request_created_admin:"Solicitação cadastrada pela administração",
 quote_draft_saved:"Rascunho da Proposta salvo",
 quote_email_accepted:"Proposta enviada por e-mail",
 quote_revision_created:"Nova versão da Proposta preparada para reenvio",
 quote_order_reserved:"Proposta aprovada — pedido reservado",
 service_notification_sent:"Aviso por e-mail enviado",
 service_notification_failed:"Falha no aviso por e-mail",
 service_notification_not_configured:"Aviso por e-mail sem configuração",
 service_message_sent:"Mensagem registrada no atendimento",
 service_file_uploaded:"Documento anexado",
 service_status_changed:"Situação do atendimento atualizada",
 service_payment_confirmed:"Pagamento confirmado"
};
export function fiscalRequestLabel(code:string){return requestLabels[code]??"Situação não identificada";}
export function fiscalQuoteLabel(code:string){return proposalLabels[code]??"Situação não identificada";}
export function fiscalEventLabel(code:string){return eventLabels[code]??"Evento registrado";}
