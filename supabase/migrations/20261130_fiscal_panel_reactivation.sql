-- Dia contratual preservado quando o mês tem menos dias.
ALTER TABLE public.fiscal_subscriptions
  ADD COLUMN IF NOT EXISTS billing_day integer CHECK (billing_day BETWEEN 1 AND 31);

CREATE OR REPLACE FUNCTION public.reserve_fiscal_renewal(
  p_subscription_id uuid,
  p_user_id uuid,
  p_payment_method text
)
RETURNS TABLE(invoice_id uuid, reserved_order_id uuid, reference_month date, due_date date)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_sub public.fiscal_subscriptions%ROWTYPE;
  v_invoice public.fiscal_subscription_invoices%ROWTYPE;
  v_original public.orders%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_due date;
  v_reference date;
  v_today date;
  v_order_id uuid;
  v_reactivation boolean;
BEGIN
  IF p_subscription_id IS NULL OR p_user_id IS NULL
    OR p_payment_method IS NULL OR p_payment_method NOT IN ('pix','boleto') THEN
    RAISE EXCEPTION 'Identificação de assinatura inválida';
  END IF;

  -- serializa concorrência, inclusive quando duas abas solicitam renovação
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_subscription_id::text, 733821)
  );
  SELECT * INTO v_sub
  FROM public.fiscal_subscriptions
  WHERE id = p_subscription_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND OR v_sub.status NOT IN ('active','past_due')
    OR v_sub.renewal_enabled IS DISTINCT FROM true
    OR v_sub.cancellation_requested_at IS NOT NULL
    OR v_sub.paid_until IS NULL THEN
    RAISE EXCEPTION 'Assinatura não elegível para renovação';
  END IF;

  v_today := (pg_catalog.now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_due := (v_sub.paid_until AT TIME ZONE 'America/Sao_Paulo')::date;
  IF v_today < v_due - 10 THEN
    RAISE EXCEPTION 'Renovação fora do período permitido';
  END IF;

  v_reactivation := v_today > v_due + 3;
  v_reference := pg_catalog.date_trunc('month',
    (CASE WHEN v_reactivation THEN v_today ELSE v_due END)::timestamp)::date;
  IF v_reactivation THEN
    v_due := v_today;
  END IF;

  SELECT * INTO v_invoice
  FROM public.fiscal_subscription_invoices i
  WHERE i.subscription_id = p_subscription_id
    AND i.reference_month = v_reference
  FOR UPDATE;

  IF FOUND THEN
    IF v_invoice.status = 'pending' AND v_invoice.order_id IS NOT NULL THEN
      -- Não reutilizar reserva se o pedido tiver sido pago, cancelado,
      -- vinculado a outro cliente/produto ou houver cobrança já registrada.
      -- Nesses casos somente conciliação manual pode prosseguir.
      SELECT o.* INTO v_original FROM public.orders o
      JOIN public.products p ON p.id = o.product_id
      WHERE o.id = v_invoice.order_id
        AND o.user_id = p_user_id
        AND p.code = 'ASSINATURA-FISCAL-001'
        AND o.status = 'pending'
        AND o.payment_provider = 'bling'
        AND o.amount_cents = v_invoice.amount_cents
        AND o.metadata->>'fiscal_renewal' = 'true'
        AND o.metadata->>'fiscal_subscription_id' = p_subscription_id::text
        AND o.metadata->>'reference_month' = v_invoice.reference_month::text;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Pedido de mensalidade existente exige conferência';
      END IF;
      RETURN QUERY SELECT v_invoice.id,v_invoice.order_id,v_invoice.reference_month,v_invoice.due_date;
      RETURN;
    END IF;
    RAISE EXCEPTION 'Mensalidade já registrada; verificar situação antes de criar outra';
  END IF;

  -- A cobrança anterior pode ainda ser liquidada. Não abrir outra até
  -- conciliar ou encerrar a cobrança anterior no provedor.
  IF EXISTS (
    SELECT 1 FROM public.fiscal_subscription_invoices
    WHERE subscription_id = p_subscription_id AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Mensalidade anterior exige conferência';
  END IF;

  SELECT * INTO v_product
  FROM public.products
  WHERE code = 'ASSINATURA-FISCAL-001' AND active = true;
  IF NOT FOUND OR v_product.price_cents <= 0 OR v_product.currency <> 'BRL' THEN
    RAISE EXCEPTION 'Produto da assinatura não está disponível';
  END IF;

  -- Reutiliza apenas identidade comprovada no pedido da primeira mensalidade paga.
  SELECT o.* INTO v_original
  FROM public.fiscal_subscription_invoices i
  JOIN public.orders o ON o.id = i.order_id
  WHERE i.subscription_id = p_subscription_id
    AND i.status = 'paid'
    AND o.user_id = p_user_id
    AND o.status = 'paid'
    AND o.product_id = v_product.id
    AND o.customer_document IS NOT NULL
  ORDER BY i.paid_at DESC NULLS LAST
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido anterior não encontrado ou não vinculado ao usuário';
  END IF;

  -- Reserva LOCAL somente; checkout_state=reserved evita afirmar que há cobrança.
  INSERT INTO public.orders (
    user_id,company_id,product_id,customer_name,customer_email,
    customer_phone,customer_document,amount_cents,currency,status,
    payment_provider,provider_order_id,checkout_key,metadata
  ) VALUES (
    p_user_id,v_original.company_id,v_product.id,v_original.customer_name,
    v_original.customer_email,v_original.customer_phone,v_original.customer_document,
    v_product.price_cents,'BRL','pending','bling',NULL,
    pg_catalog.gen_random_uuid(),
    pg_catalog.jsonb_build_object(
      'checkout_state','reserved',
      'product_code','ASSINATURA-FISCAL-001',
      'payment_method',p_payment_method,
      'fiscal_reactivation',v_reactivation,
      'person_type',v_original.metadata->>'person_type',
      'address',v_original.metadata->'address',
      'fiscal_renewal',true,
      'fiscal_subscription_id',p_subscription_id::text,
      'reference_month',v_reference::text
    )
  ) RETURNING id INTO v_order_id;

  INSERT INTO public.fiscal_subscription_invoices (
    subscription_id,order_id,reference_month,amount_cents,status,due_date
  ) VALUES (
    p_subscription_id,v_order_id,v_reference,v_product.price_cents,'pending',v_due
  ) RETURNING id INTO v_invoice.id;

  RETURN QUERY SELECT v_invoice.id,v_order_id,v_reference,v_due;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_fiscal_renewal(uuid,uuid,text)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_fiscal_renewal(uuid,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.activate_fiscal_paid_renewal()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_invoice public.fiscal_subscription_invoices%ROWTYPE;
  v_subscription public.fiscal_subscriptions%ROWTYPE;
  v_product uuid;
  v_now timestamptz;
  v_base date;
  v_next_month date;
  v_billing_day integer;
BEGIN
  IF NEW.status IS DISTINCT FROM 'paid'
     OR NEW.user_id IS NULL
     OR OLD.status = 'paid' THEN
    RETURN NEW;
  END IF;

  SELECT p.id INTO v_product
  FROM public.products p
  WHERE p.code = 'ASSINATURA-FISCAL-001';

  IF v_product IS NULL OR NEW.product_id IS DISTINCT FROM v_product THEN
    RETURN NEW;
  END IF;

  -- Somente pedidos criados explicitamente para renovação podem
  -- prorrogar uma assinatura; pedidos de primeira compra não entram.
  IF NEW.metadata->>'fiscal_renewal' IS DISTINCT FROM 'true' THEN
    RETURN NEW;
  END IF;

  -- Apenas pedidos já vinculados à mensalidade de renovação.
  SELECT * INTO v_invoice
  FROM public.fiscal_subscription_invoices i
  WHERE i.order_id = NEW.id
  LIMIT 1;
  IF NOT FOUND OR v_invoice.status <> 'pending' THEN
    RETURN NEW;
  END IF;

  -- Bloqueia processamentos simultâneos da mesma assinatura.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_invoice.subscription_id::text, 733821)
  );

  SELECT * INTO v_invoice
  FROM public.fiscal_subscription_invoices i
  WHERE i.id = v_invoice.id
  FOR UPDATE;
  IF NOT FOUND OR v_invoice.status <> 'pending' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_subscription
  FROM public.fiscal_subscriptions s
  WHERE s.id = v_invoice.subscription_id
  FOR UPDATE;

  -- Pagamento que chega após cancelamento: registrar o pedido como pago,
  -- mas não reativar o acesso de forma automática. A invoice permanece
  -- pendente para conciliação humana (consulta em sql/fiscal_renewal_paid_review.sql).
  -- Não lançar EXCEPTION aqui: isso reverteria o status pago do pedido.
  IF FOUND AND (
     v_subscription.renewal_enabled IS DISTINCT FROM true
     OR v_subscription.cancellation_requested_at IS NOT NULL
     OR v_subscription.status = 'canceled'
  ) THEN
    RETURN NEW;
  END IF;

  IF NOT FOUND
     OR v_subscription.user_id IS DISTINCT FROM NEW.user_id
     OR v_subscription.status NOT IN ('active','past_due')
     OR v_subscription.paid_until IS NULL
     OR NEW.amount_cents <> v_invoice.amount_cents THEN
    RAISE EXCEPTION
      'Pedido de renovação inconsistente para a assinatura %',
      v_invoice.subscription_id;
  END IF;

  v_now := pg_catalog.now();
  IF (COALESCE(NEW.paid_at,v_now) AT TIME ZONE 'America/Sao_Paulo')::date
      <= (v_subscription.paid_until AT TIME ZONE 'America/Sao_Paulo')::date + 3 THEN
    v_base := (v_subscription.paid_until AT TIME ZONE 'America/Sao_Paulo')::date;
    v_billing_day := COALESCE(v_subscription.billing_day, EXTRACT(DAY FROM v_base)::integer);
  ELSE
    v_base := (v_now AT TIME ZONE 'America/Sao_Paulo')::date;
    v_billing_day := EXTRACT(DAY FROM v_base)::integer;
  END IF;
  v_next_month := (date_trunc('month',v_base::timestamp) + INTERVAL '1 month')::date;

  UPDATE public.fiscal_subscription_invoices
  SET status = 'paid',
      paid_at = v_now,
      updated_at = v_now
  WHERE id = v_invoice.id
    AND status = 'pending';

  UPDATE public.fiscal_subscriptions
  SET status = 'active',
      billing_day = v_billing_day,
      paid_until = ((v_next_month + LEAST(v_billing_day - 1,
        (v_next_month + INTERVAL '1 month - 1 day')::date - v_next_month) + TIME '12:00')
        AT TIME ZONE 'America/Sao_Paulo'),
      updated_at = v_now
  WHERE id = v_subscription.id;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_fiscal_paid_renewal()
FROM PUBLIC, anon, authenticated;
