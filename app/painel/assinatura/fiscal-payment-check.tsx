// app/painel/assinatura/fiscal-payment-check.tsx
"use client";

import { useActionState } from "react";
import styles from "./subscription-layout.module.css";

const messages: Record<string, string> = {
  pendente: "Pagamento ainda não confirmado pela instituição bancária. Aguarde até o próximo dia útil.",
  conferencia: "Pagamento confirmado. O acesso ainda está em conferência.",
  aguarde: "Aguarde um instante antes de consultar novamente.",
  erro: "Não foi possível verificar o pagamento agora.",
};

export default function FiscalPaymentCheck({
  orderId,
  verifyPaymentAction,
}: {
  orderId: string;
  verifyPaymentAction: (formData: FormData) => Promise<string>;
}) {
  const [result, action, checking] = useActionState(
    async (_previous: string | null, formData: FormData) => verifyPaymentAction(formData),
    null,
  );
  const message = checking ? "Consultando o pagamento no Bling…" : result ? messages[result] : null;

  return (
    <form action={action}>
      <input type="hidden" name="orderId" value={orderId} />
      <button type="submit" className={styles.billingAction} disabled={checking}>
        {checking ? "Verificando…" : "Já paguei"}
      </button>
      <p role="status" aria-atomic="true" hidden={!message}>{message}</p>
    </form>
  );
}
