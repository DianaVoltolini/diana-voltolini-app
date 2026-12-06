"use client";

import { useState, type ReactNode } from "react";
import css from "../../commercial.module.css";

export default function PricingModeFields({ initialMode, individualOnly, catalogOnly, children }: {
  initialMode: "catalog" | "individual";
  individualOnly: boolean;
  catalogOnly: boolean;
  children: ReactNode;
}) {
  const [mode, setMode] = useState(initialMode);
  return <>
    <label>Forma de precificação
      <select name="pricing_mode" value={mode} onChange={e=>setMode(e.target.value==="individual"?"individual":"catalog")}>
        <option value="catalog" disabled={individualOnly}>Preço definido neste cadastro</option>
        <option value="individual" disabled={catalogOnly}>Proposta individual por cliente</option>
      </select>
    </label>
    {mode==="individual" && <p className={css.note}>O valor é informado na proposta de cada cliente. Os preços e o histórico existentes serão preservados. Novos serviços individuais precisam de um fluxo de proposta configurado antes da venda.</p>}
    <fieldset disabled={mode==="individual"} hidden={mode==="individual"} style={{border:0,padding:0,margin:0,minWidth:0}}>
      {children}
    </fieldset>
  </>;
}
