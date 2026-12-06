-- Executar somente depois de publicar o site e a Torre com suporte ao modelo compartilhado.
insert into public.marketing_email_templates
 (name,description,subject,body,kind,active,audience_kind,event_key,cta_label,auto_enabled)
 values ('Entrega de material gratuito','Modelo padrão para todas as landing pages.',
 'Seu material gratuito: {{material}}',
 E'Olá, {{nome}}!\n\nObrigada pelo seu interesse. O material {{material}} está disponível para download.\n\nClique no botão abaixo para acessar e aproveite o conteúdo na sua rotina fiscal.',
 'transactional',true,'leads','free_material_delivery','Baixar material gratuito',false)
 on conflict (event_key) where event_key is not null do nothing;
