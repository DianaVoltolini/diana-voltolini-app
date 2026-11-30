"use client";

import { useState } from "react";
import styles from "../library.module.css";

const code = "1080";
const message = "Rejeição: Total de IBS UF difere da soma dos itens";

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export default function RejectionLookup() {
  const [search, setSearch] = useState("");
  const term = normalize(search);
  const matches = !term || term.split(" ").includes(code) ||
    normalize(code + " " + message).includes(term);

  return (
    <>
      <label className={styles.searchLabel}>
        Código ou mensagem do ERP
        <input
          type="search"
          placeholder="Ex.: 1080 ou Total de IBS UF"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <p className={styles.count} role="status">
        {matches ? "1 ficha disponível" : "Nenhuma ficha encontrada"}
      </p>
      {matches ? (
        <article className={styles.card}>
          <h3>{code} · {message}</h3>
          <details>
            <summary>Ver ficha</summary>
            <h4>O que conferir primeiro</h4>
            <p>
              Abra a nota rejeitada no ERP. Confira o valor de IBS da UF (a parte
              estadual do IBS) nos impostos de cada item. Some esses valores e compare
              com o valor de IBS da UF na área de totais da nota.
            </p>
            <h4>Por que a nota foi rejeitada?</h4>
            <p>O total de IBS da UF informado na nota ficou diferente da soma do IBS da UF dos itens.</p>
            <h4>Como corrigir</h4>
            <ol>
              <li>Se o IBS da UF de algum item estiver incorreto na tela da nota, revise os dados fiscais desse item e recalcule a nota.</li>
              <li>Se os valores dos itens estiverem corretos e o total estiver diferente, use a opção de recalcular a nota, se disponível. Confira se a diferença é de centavos e peça ao suporte do ERP para verificar o arredondamento, caso ela persista.</li>
              <li>Confira novamente o total de IBS da UF e tente emitir a nota.</li>
            </ol>
            <h4>Quando pedir ajuda ao suporte do ERP</h4>
            <p>
              Se a rejeição continuar ou se o ERP não mostrar o IBS da UF, informe
              o código 1080, os valores que você consegue ver na nota e o resultado
              do recálculo. Se precisar conferir o XML, peça ao suporte que verifique
              se o valor de IBS da UF saiu nos itens e no total e indique qual campo
              ou parâmetro precisa ser preenchido caso o valor esteja ausente.
            </p>
            <div className={styles.cardFoot}>
              <span>NT 2025.002-RTC v1.53 · Regra W41-10 · Revisão em 30/11/2026</span>
              <a
                href="https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=04BIflQt1aY%3D"
                target="_blank"
                rel="noopener noreferrer"
              >
                Portal Nacional da NF-e ↗
              </a>
            </div>
          </details>
        </article>
      ) : (
        <div className={styles.empty}>
          <p>Tente pesquisar pelo código da rejeição ou por um trecho da mensagem do ERP.</p>
        </div>
      )}
    </>
  );
}
