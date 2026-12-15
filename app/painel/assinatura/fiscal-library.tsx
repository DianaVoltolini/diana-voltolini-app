"use client";

import { useState } from "react";
import Link from "next/link";
import MaterialCard from "../material-card";
import {materialFreshness,type MaterialEntry} from "@/lib/customer/material-library";
import styles from "./library.module.css";

export type FiscalLibraryArticle = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  category: string | null;
  published_at: string | null;
  visibility?: string;
  delivery_type?: string | null;
};

type Props = { articles: FiscalLibraryArticle[]; initialDelivery?: string };

const types = [
  { id: "todos", label: "Todos os tipos" },
  { id: "radar", label: "Radar Fiscal" },
  { id: "oficina", label: "Oficina Fiscal" },
  { id: "biblioteca", label: "Biblioteca exclusiva" },
  { id: "checklist", label: "Checklists" },
];

const dateFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" });
const date = (value: string) => dateFormat.format(new Date(value));
const normalize = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");

export default function FiscalLibrary({ articles, initialDelivery = "todos" }: Props) {
  const [delivery, setDelivery] = useState(types.some(type => type.id === initialDelivery) ? initialDelivery : "todos");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");

  const categories = new Map<string, string>();
  for (const article of articles) {
    const label = article.category?.trim();
    if (label) categories.set(normalize(label), label);
  }

  const terms = normalize(search.trim()).split(/\s+/).filter(Boolean);
  const shown = articles.filter(article => {
    const searchable = normalize([article.title, article.summary, article.category].join(" "));
    return (delivery === "todos" || article.delivery_type === delivery) &&
      (!category || normalize(article.category?.trim() ?? "") === category) &&
      terms.every(term => searchable.includes(term));
  });

  return <div className={styles.library}>
    {articles.length > 0 && <section aria-labelledby="fiscal-recentes">
      <h2 className={styles.libraryTitle} id="fiscal-recentes">Últimas entregas</h2>
      <ul className={styles.recentList}>
        {articles.slice(0, 3).map(article => <li key={article.id}>
          <div className={styles.recentMeta}>
            <span>{types.find(type => type.id === article.delivery_type)?.label ?? article.category ?? "Fiscal na Prática"}</span>
            {article.published_at && <time dateTime={article.published_at}>{date(article.published_at)}</time>}
          </div>
          <h3><Link href={`/painel/assinatura/${article.slug}`}>{article.title}</Link></h3>
          {article.summary && <p>{article.summary}</p>}
        </li>)}
      </ul>
    </section>}

    <section className={styles.catalog} aria-labelledby="fiscal-biblioteca">
      <h2 className={styles.libraryTitle} id="fiscal-biblioteca">Buscar na biblioteca</h2>
      <div className={styles.libraryControls}>
        <label className={styles.searchLabel}>Pesquisar publicações
          <input type="search" value={search} onChange={event => setSearch(event.target.value)}
            placeholder="Ex.: devolução, ICMS-ST, cClassTrib" />
        </label>
        <label className={styles.searchLabel}>Tipo de entrega
          <select value={delivery} onChange={event => setDelivery(event.target.value)}>
            {types.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}
          </select>
        </label>
        <label className={styles.searchLabel}>Categoria
          <select value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">Todas as categorias</option>
            {[...categories].sort(([, a], [, b]) => a.localeCompare(b, "pt-BR")).map(([key, label]) =>
              <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      <p className={styles.resultCount} role="status">
        {shown.length} {shown.length === 1 ? "publicação encontrada" : "publicações encontradas"}
      </p>

      {shown.length > 0 ? <div className={styles.grid}>{shown.map(article => {
        const entry:MaterialEntry={
          id:article.id,title:article.title,category:"content",description:article.summary??undefined,
          detail:[types.find(type=>type.id===article.delivery_type)?.label,article.category,
            article.visibility==="public"?"Gratuito":"Assinante",
            article.published_at?date(article.published_at):null].filter(Boolean).join(" · "),
          available:true,publicationDate:article.published_at,readHref:`/painel/assinatura/${article.slug}`,
        };
        return <MaterialCard key={article.id} entry={entry} freshness={materialFreshness(entry)}/>;
      })}</div> : <div className={styles.empty}>
        <h3>{articles.length ? "Nenhuma publicação encontrada" : "A biblioteca está sendo preparada"}</h3>
        {articles.length > 0 && <p>Experimente outro termo ou ajuste os filtros.</p>}
      </div>}
    </section>
  </div>;
}
