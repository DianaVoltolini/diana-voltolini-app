# Administração — fontes e critérios

Auditoria: 6dd7dd9b-1080-4b29-a9a5-959e94b955fd.

- Catálogo editorial: commerce_v2_products; vínculo sales_product_id para products. Catálogo comercial: products, inclusive inativos para histórico.
- Pedidos: orders, chave id, product_id, user_id, company_id. Data comercial created_at; recebimento confirmado paid_at e status paid. Valores em centavos e por moeda. Não confundir com conciliação bancária.
- Cobranças: payments por order_id; payment_method, due_date, paid_at, status, provider_payment_id. Não somar tentativas como vendas.
- Clientes: profiles, companies e snapshots de orders; não fundir por e-mail automaticamente.
- Assinaturas: fiscal_subscriptions (paid_until, status, renewal_enabled), fiscal_subscription_invoices (order_id, subscription_id, paid_at). Vigência e renovação são distintas.
- Serviços: diagnostics e fiscal_analysis_requests; status operacional não equivale a pagamento.
- Entregas: commerce_v2_product_materials, product_delivery_versions e product_delivery_reads; direitos de acesso exigem revisão da rotina existente.
- Consultas administrativas devem exigir autorização no servidor, paginar com ordenação estável, propagar erros e evitar totais truncados. Paginação por offset não é snapshot transacional; agregações SQL e filtros por período serão implementados conforme os painéis.
- Este PR cria a base inicial de produtos e pedidos, sem alterar páginas, checkout, pagamentos ou banco. Demais fontes, critérios detalhados e adoção pelos menus serão entregues em PRs seguintes.
