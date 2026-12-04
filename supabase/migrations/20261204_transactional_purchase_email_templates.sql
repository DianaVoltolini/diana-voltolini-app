-- Modelos transacionais editáveis na Torre para Diagnóstico e Fiscal na Prática.
-- Os destinos dos botões são resolvidos pelo sistema conforme o pedido; o rótulo é editável.
insert into public.marketing_email_templates
(id,name,description,subject,body,kind,event_key,active,auto_enabled,auto_include_existing,cta_label,cta_url)
values
('eb0c0000-0000-4000-8000-000000000021','Diagnóstico — Cobrança gerada','E-mail de cobrança do Diagnóstico Expresso IBS/CBS.','Sua cobrança do {{produto}} está disponível','Olá, {{nome}}!

Recebemos seu pedido de {{produto}}.

Valor: {{valor}}
Forma de pagamento: {{forma_pagamento}}
Vencimento: {{vencimento}}

A cobrança está disponível no botão abaixo. O diagnóstico será iniciado após a confirmação do pagamento.

Diana Voltolini
Especialista em Faturamento e Inteligência Fiscal.','transactional','diagnostic_charge_generated',true,false,false,'Ver cobrança','https://dianavoltolini.com.br'),
('eb0c0000-0000-4000-8000-000000000022','Diagnóstico — Pagamento confirmado','Confirmação de pagamento do Diagnóstico Expresso IBS/CBS.','Pagamento confirmado — {{produto}}','Olá, {{nome}}!

Seu pagamento de {{produto}} foi confirmado.

Valor: {{valor}}
Forma de pagamento: {{forma_pagamento}}

Acesse a Área do Cliente para acompanhar o diagnóstico e as próximas orientações. Entre com o mesmo e-mail utilizado na compra.

Diana Voltolini
Especialista em Faturamento e Inteligência Fiscal.','transactional','diagnostic_payment_confirmed',true,false,false,'Acessar meu diagnóstico','https://app.dianavoltolini.com.br/painel'),
('eb0c0000-0000-4000-8000-000000000031','Fiscal na Prática — Cobrança da assinatura','Cobrança da primeira contratação da assinatura Fiscal na Prática.','Sua assinatura {{produto}} está aguardando pagamento','Olá, {{nome}}!

Sua cobrança da assinatura {{produto}} foi gerada.

Valor: {{valor}}
Forma de pagamento: {{forma_pagamento}}
Vencimento: {{vencimento}}

Use o botão abaixo para acessar a cobrança. Seu acesso será liberado após a confirmação do pagamento.

Diana Voltolini
Especialista em Faturamento e Inteligência Fiscal.','transactional','fiscal_charge_generated',true,false,false,'Ver cobrança','https://dianavoltolini.com.br'),
('eb0c0000-0000-4000-8000-000000000032','Fiscal na Prática — Pagamento confirmado','Confirmação da primeira contratação da assinatura Fiscal na Prática.','Pagamento confirmado — {{produto}}','Olá, {{nome}}!

Seu pagamento da assinatura {{produto}} foi confirmado.

Valor: {{valor}}
Forma de pagamento: {{forma_pagamento}}

Crie seu acesso ou entre na Área do Cliente com o mesmo e-mail informado no checkout para consultar os conteúdos da assinatura.

Diana Voltolini
Especialista em Faturamento e Inteligência Fiscal.','transactional','fiscal_payment_confirmed',true,false,false,'Acessar Fiscal na Prática','https://app.dianavoltolini.com.br/painel/assinatura'),
('eb0c0000-0000-4000-8000-000000000041','Renovação Fiscal — Cobrança gerada','Cobrança de renovação da assinatura Fiscal na Prática.','Sua renovação de {{produto}} está disponível','Olá, {{nome}}!

A cobrança para renovar sua assinatura {{produto}} foi gerada.

Valor: {{valor}}
Forma de pagamento: {{forma_pagamento}}
Vencimento: {{vencimento}}

Acesse a cobrança pelo botão abaixo. Após a confirmação, sua assinatura será atualizada.

Diana Voltolini
Especialista em Faturamento e Inteligência Fiscal.','transactional','fiscal_renewal_charge_generated',true,false,false,'Pagar renovação','https://dianavoltolini.com.br'),
('eb0c0000-0000-4000-8000-000000000042','Renovação Fiscal — Pagamento confirmado','Confirmação de pagamento de renovação da assinatura Fiscal na Prática.','Renovação confirmada — {{produto}}','Olá, {{nome}}!

O pagamento da renovação de {{produto}} foi confirmado.

Valor: {{valor}}
Forma de pagamento: {{forma_pagamento}}

Acesse sua assinatura na Área do Cliente para continuar estudando.

Diana Voltolini
Especialista em Faturamento e Inteligência Fiscal.','transactional','fiscal_renewal_payment_confirmed',true,false,false,'Acessar minha assinatura','https://app.dianavoltolini.com.br/painel/assinatura')
on conflict (id) do nothing;
