"use client";

import { useState } from "react";
import styles from "../library.module.css";

const code = "1080";
const message = "Rejeição: Total de IBS UF difere da soma dos itens";

const icmsStTitle = "Erro de validação · Alíquota de ICMS-ST esperada";
const icmsStSearchText = [
  icmsStTitle,
  "EspdManNF Validacao Exception",
  "EspdSchemaValidationException",
  "vICMSST pICMSST",
  "Falha ao Validar Lote para Envio",
  "This element is not expected Expected is",
].join(" ");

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
  const matchesIbs = !term || term.split(" ").includes(code) ||
    normalize(code + " " + message).includes(term);

  const matchesIcmsSt = !term || normalize(icmsStSearchText).includes(term) ||
    /\bvicmsst\b.*\bpicmsst\b/.test(term);
  const count = Number(matchesIbs) + Number(matchesIcmsSt);

  return (
    <>
      <label className={styles.searchLabel}>
        Código ou mensagem do ERP
        <input
          type="search"
          placeholder="Ex.: 1080, ICMS-ST ou pICMSST"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <p className={styles.count} role="status">
        {count === 0 ? "Nenhuma ficha encontrada" : count === 1 ? "1 ficha disponível" : `${count} fichas disponíveis`}
      </p>
      {matchesIbs && (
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
      )}
      {matchesIcmsSt && (
        <article className={styles.card}>
          <h3>{icmsStTitle}</h3>
          <details>
            <summary>Ver ficha</summary>
            <h4>O que conferir primeiro</h4>
            <p>
              Abra a nota no seu sistema emissor. Na aba de impostos de cada item
              com ICMS-ST, confira se a alíquota de ICMS-ST (o percentual) está
              preenchida. Confira também se o sistema calculou o valor do imposto
              em reais.
            </p>
            <h4>Por que a nota não foi enviada?</h4>
            <p>
              Na conferência antes do envio, o sistema encontrou o valor do
              ICMS-ST onde esperava encontrar primeiro a alíquota. A mensagem
              é um erro de validação do emissor e não traz um código de rejeição
              da Sefaz.
            </p>
            <h4>Como corrigir</h4>
            <ol>
              <li>Se a operação tem ICMS-ST e a alíquota estiver em branco, confira a alíquota aplicável com o responsável fiscal e preencha o campo de ICMS-ST do item.</li>
              <li>Se a operação não tem ICMS-ST, peça ao responsável fiscal para revisar a tributação do item. Evite preencher uma alíquota só para passar pela validação.</li>
              <li>Salve, recalcule a nota se o sistema tiver essa opção e tente emitir novamente.</li>
            </ol>
            <h4>Quando pedir ajuda ao suporte do emissor</h4>
            <p>
              Se a alíquota já estiver correta na tela, o campo não aparecer ou
              o erro continuar, envie ao suporte a mensagem completa e o número
              do item, se conhecido. Peça que confira no XML gerado se a alíquota
              (<code>pICMSST</code>) saiu antes do valor (<code>vICMSST</code>) e
              indique qual configuração precisa ser ajustada.
            </p>
            <div className={styles.cardFoot}>
              <span>MOC 7.0 · Anexo I · Campos N22 e N23 · Revisão em 02/12/2026</span>
              <a
                href="https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=J%2BI%2Bv4eN00E%3D#page=28"
                target="_blank"
                rel="noopener noreferrer"
              >
                Leiaute oficial da NF-e ↗
              </a>
            </div>
          </details>
        </article>
      )}
      {count === 0 && (
        <div className={styles.empty}>
          <p>Tente pesquisar pelo código ou por um trecho da mensagem do ERP.</p>
        </div>
      )}
    </>
  );
}
