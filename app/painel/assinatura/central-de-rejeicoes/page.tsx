import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getFiscalAccess } from "@/lib/fiscal/subscription-access";
import ProductPage from "../../product-page";
import styles from "../library.module.css";
import RejectionLookup from "./rejection-lookup";

export const metadata: Metadata = {
  title: "Central de Rejeições da NF-e | Fiscal na Prática",
  robots: { index: false, follow: false },
};

export default async function RejectionsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || typeof userId !== "string" || !userId) {
    redirect("/login?retorno=%2Fpainel%2Fassinatura%2Fcentral-de-rejeicoes");
  }

  const access = await getFiscalAccess(userId);
  if (!access.allowed) redirect("/painel/assinatura");

  return (
    <ProductPage
      title="Central de Rejeições da NF-e"
      description="Consulte rejeições da NF-e modelo 55 e saiba o que conferir na nota antes de tentar emitir novamente."
    >
      <div className={styles.library}>
        <div>
          <Link className={styles.featureLink} href="/painel/assinatura">
            ← Voltar ao Fiscal na Prática
          </Link>
        </div>
        <RejectionLookup />
      </div>
    </ProductPage>
  );
}
