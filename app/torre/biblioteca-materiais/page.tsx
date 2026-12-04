// app/torre/biblioteca-materiais/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/require-admin";
import css from "../comercio-v2/commercial.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Biblioteca de Materiais | Torre de Controle" };

const steps = [
  {
    number: "01",
    title: "Cadastre o produto",
    description: "Crie o produto ou pacote que será vendido. Informe o nome, o tipo e o que está incluído.",
    primary: { href: "/torre/comercio-v2/produtos/novo", label: "Cadastrar produto" },
    secondary: { href: "/torre/comercio-v2/produtos", label: "Ver produtos cadastrados" },
  },
  {
    number: "02",
    title: "Organize os arquivos",
    description: "Cadastre cada e-book, apresentação, planilha ou checklist uma única vez. Depois, relacione o arquivo aos produtos que o incluem.",
    primary: { href: "/torre/comercio-v2/materiais/novo", label: "Adicionar material" },
    secondary: { href: "/torre/comercio-v2/materiais", label: "Abrir biblioteca de arquivos" },
  },
  {
    number: "03",
    title: "Defina a entrega",
    description: "Escolha quais materiais cada produto entrega e quando ficam disponíveis ao cliente.",
    primary: { href: "/torre/comercio-v2/produtos/materiais", label: "Configurar entregas" },
    secondary: { href: "/torre/comercio-v2/produtos", label: "Escolher um produto" },
  },
] as const;

export default async function MaterialsLibraryHome() {
  await requireAdmin();

  return (
    <main className={css.page}>
      <header className={css.header}>
        <div>
          <p className={css.eyebrow}>TORRE DE CONTROLE · ÁREA COMERCIAL</p>
          <h1 className={css.title}>Biblioteca de Materiais</h1>
          <p className={css.subtitle}>
            Organize seus produtos e arquivos em um só lugar e configure o que cada cliente receberá.
          </p>
        </div>
      </header>

      <div className={css.banner}>
        <strong>Use esta ordem para configurar cada entrega</strong>
        Primeiro cadastre o produto. Depois guarde os arquivos na Biblioteca e relacione-os a ele. Por fim, configure quando cada arquivo será liberado.
      </div>

      <section className={css.section}>
        <h2>Produtos e materiais</h2>
        <div className={css.grid}>
          {steps.map((step) => (
            <article className={css.card} key={step.number}>
              <p className={css.status}>ETAPA {step.number}</p>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
              <div className={css.actions}>
                <Link className={css.button} href={step.primary.href}>{step.primary.label}</Link>
                <Link className={css.secondary} href={step.secondary.href}>{step.secondary.label}</Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className={css.section}>
        <h2>Depois, monte a página de vendas</h2>
        <p className={css.note}>
          A página de vendas é associada a um produto e a uma oferta. A entrega dos arquivos é configurada no produto, nesta biblioteca.
          Salvar uma página como rascunho não publica a página nem ativa vendas ou entregas.
        </p>
        <div className={css.actions}>
          <Link className={css.button} href="/torre/comercio-v2/ofertas">Abrir ofertas e preços</Link>
          <Link className={css.secondary} href="/torre/comercio-v2/paginas">Abrir páginas de vendas</Link>
        </div>
      </section>

      <p className={css.note}>
        Para o arquivo aparecer como opção de entrega, marque “Disponível para aluno” e relacione-o ao produto no cadastro do material.
        A liberação ao cliente ainda exige configuração explícita em “Configurar entregas”.
      </p>
    </main>
  );
}
