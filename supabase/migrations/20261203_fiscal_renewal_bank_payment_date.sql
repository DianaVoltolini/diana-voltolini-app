-- Usa a data do recebimento confirmada pelo Bling para a vigência fiscal.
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
  v_paid_on date;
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
  IF NEW.paid_at IS NULL THEN
    RAISE EXCEPTION 'A data de pagamento da mensalidade precisa ser confirmada';
  END IF;
  v_paid_on := (NEW.paid_at AT TIME ZONE 'America/Sao_Paulo')::date;
  IF v_paid_on
      <= (v_subscription.paid_until AT TIME ZONE 'America/Sao_Paulo')::date + 3 THEN
    v_base := (v_subscription.paid_until AT TIME ZONE 'America/Sao_Paulo')::date;
    v_billing_day := COALESCE(v_subscription.billing_day, EXTRACT(DAY FROM v_base)::integer);
  ELSE
    v_base := v_paid_on;
    v_billing_day := EXTRACT(DAY FROM v_base)::integer;
  END IF;
  v_next_month := (date_trunc('month',v_base::timestamp) + INTERVAL '1 month')::date;

  UPDATE public.fiscal_subscription_invoices
  SET status = 'paid',
      paid_at = NEW.paid_at,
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
