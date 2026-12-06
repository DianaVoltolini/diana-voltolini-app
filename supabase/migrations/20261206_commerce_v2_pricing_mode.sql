-- Forma de precificação do cadastro comercial. Preserva todas as ofertas existentes.
alter table public.commerce_v2_products
  add column if not exists pricing_mode text not null default 'catalog';
update public.commerce_v2_products
  set pricing_mode = 'individual'
  where code = 'ANALISE-FISCAL-INDIVIDUAL';
alter table public.commerce_v2_products
  add constraint commerce_v2_products_pricing_mode_check
  check (
    (pricing_mode = 'catalog' and code <> 'ANALISE-FISCAL-INDIVIDUAL')
    or (pricing_mode = 'individual' and product_type = 'service'
      and (sales_product_id is null or code = 'ANALISE-FISCAL-INDIVIDUAL'))
  );
comment on column public.commerce_v2_products.pricing_mode is
  'catalog: valor definido no cadastro; individual: proposta específica por cliente; novos serviços individuais não podem ser conectados ao checkout genérico.';
