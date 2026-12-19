-- Modelos transacionais: não alteram propostas, pedidos nem disparam e-mails.
insert into public.marketing_email_templates (name,description,subject,body,kind,active,audience_kind,event_key,cta_label,auto_enabled) values
 ('Análise Fiscal — Nova mensagem no seu atendimento', 'Comunicação automática da Análise Fiscal Individual', 'Análise Fiscal Individual · Nova mensagem no seu atendimento · {{protocolo}}', 'Olá, {{nome}}.

A equipe enviou uma nova mensagem sobre sua Análise Fiscal Individual.', 'transactional', true, 'buyers', 'fiscal_analysis_admin_message', 'Acessar atendimento', false),
 ('Análise Fiscal — Nova resposta do cliente', 'Comunicação automática da Análise Fiscal Individual', 'Análise Fiscal Individual · Nova resposta do cliente · {{protocolo}}', 'Olá.

O cliente respondeu no atendimento da Análise Fiscal Individual.', 'transactional', true, 'buyers', 'fiscal_analysis_client_message', 'Acessar atendimento', false),
 ('Análise Fiscal — Documento recebido do cliente', 'Comunicação automática da Análise Fiscal Individual', 'Análise Fiscal Individual · Documento recebido do cliente · {{protocolo}}', 'Olá.

O cliente anexou um documento ao atendimento.', 'transactional', true, 'buyers', 'fiscal_analysis_client_file', 'Acessar atendimento', false),
 ('Análise Fiscal — Novo documento no seu atendimento', 'Comunicação automática da Análise Fiscal Individual', 'Análise Fiscal Individual · Novo documento no seu atendimento · {{protocolo}}', 'Olá, {{nome}}.

Um novo documento foi disponibilizado para consulta na sua Área do Cliente.', 'transactional', true, 'buyers', 'fiscal_analysis_admin_file', 'Acessar atendimento', false),
 ('Análise Fiscal — Informações necessárias para sua análise', 'Comunicação automática da Análise Fiscal Individual', 'Análise Fiscal Individual · Informações necessárias para sua análise · {{protocolo}}', 'Olá, {{nome}}.

Seu atendimento aguarda informações complementares. Acesse a Área do Cliente para conferir os detalhes.', 'transactional', true, 'buyers', 'fiscal_analysis_status_awaiting_client', 'Acessar atendimento', false),
 ('Análise Fiscal — Sua análise fiscal está em andamento', 'Comunicação automática da Análise Fiscal Individual', 'Análise Fiscal Individual · Sua análise fiscal está em andamento · {{protocolo}}', 'Olá, {{nome}}.

Seu atendimento está em análise. Você pode acompanhar o andamento pela Área do Cliente.', 'transactional', true, 'buyers', 'fiscal_analysis_status_in_progress', 'Acessar atendimento', false),
 ('Análise Fiscal — Recebemos suas informações complementares', 'Comunicação automática da Análise Fiscal Individual', 'Análise Fiscal Individual · Recebemos suas informações complementares · {{protocolo}}', 'Olá, {{nome}}.

O formulário complementar foi recebido com sucesso. Agora sua análise fiscal será preparada com base nas informações enviadas. Acompanhe o andamento pela Área do Cliente.', 'transactional', true, 'buyers', 'fiscal_analysis_complementary_received', 'Acessar atendimento', false),
 ('Análise Fiscal — Sua análise fiscal foi concluída', 'Comunicação automática da Análise Fiscal Individual', 'Análise Fiscal Individual · Sua análise fiscal foi concluída · {{protocolo}}', 'Olá, {{nome}}.

Seu atendimento foi concluído. Acesse a Área do Cliente para consultar o relatório e baixar o PDF disponibilizado.', 'transactional', true, 'buyers', 'fiscal_analysis_status_completed', 'Acessar atendimento', false),
 ('Análise Fiscal — Proposta enviada', 'Comunicação automática da Análise Fiscal Individual', 'Proposta de Análise Fiscal Individual · {{protocolo}}', 'Olá, {{nome}}.

Sua proposta está disponível.

Serviço: Análise Fiscal Individual
Escopo: {{escopo}}
Valor: {{valor}}
Prazo: {{prazo}} dia(s) útil(eis)
Validade: 3 dias corridos a partir deste envio.

A proposta completa segue anexa em PDF.', 'transactional', true, 'buyers', 'fiscal_analysis_quote_sent', 'Aprovar Proposta e contratar', false)
on conflict (event_key) where event_key is not null do nothing;
