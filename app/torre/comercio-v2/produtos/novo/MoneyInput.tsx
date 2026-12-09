"use client";

import { useState } from "react";

const formatter = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export default function MoneyInput({ name, initialCents }: {
  name: string;
  initialCents?: number | null;
}) {
  const [digits, setDigits] = useState(
    initialCents == null ? "" : String(initialCents)
  );
  const cents = Number(digits);
  const display = digits === "" ? "" : formatter.format(cents / 100);
  const canonical = digits === "" ? "" :
    String(Math.floor(cents / 100)) + "." + String(cents % 100).padStart(2, "0");

  function update(raw: string) {
    const next = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
    // Preserve the server's existing maximum of R$ 10.000.000,00.
    if (next.length <= 10 && Number(next) <= 1000000000) setDigits(next);
  }

  return <>
    <input type="text" inputMode="numeric" placeholder="0,00"
      value={display} onChange={event => update(event.target.value)}
      onPaste={event => {
        const raw = event.clipboardData.getData("text").trim().replace(/^R\$\s*/, "");
        const match = raw.match(/^(\d{1,3}(?:\.\d{3})+|\d+)[,.](\d{1,2})$/);
        if (match) {
          event.preventDefault();
          update(match[1].replace(/\./g, "") + match[2].padEnd(2, "0"));
        }
      }}
      autoComplete="off"/>
    <input type="hidden" name={name} value={canonical}/>
  </>;
}
