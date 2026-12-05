"use client";

import {useEffect} from "react";

export default function LegacyBillingLink() {
  useEffect(() => {
    function moveToBilling() {
      const {hash, search} = window.location;
      if (hash === "#renovacao" || hash === "#cobrancas") {
        window.location.replace("/painel/assinatura/gerenciar" + search + hash);
      }
    }

    moveToBilling();
    window.addEventListener("hashchange", moveToBilling);
    return () => window.removeEventListener("hashchange", moveToBilling);
  }, []);
  return null;
}
