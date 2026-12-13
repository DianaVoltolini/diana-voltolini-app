"use client";

import Link from "next/link";
import {usePathname} from "next/navigation";
import {useRef} from "react";
import CustomerIcon, {type CustomerIconName} from "./customer-icon";
import styles from "./customer-sidebar.module.css";

type Props = {
  diagnostics: boolean;
  subscriber: boolean;
  ebooks: boolean;
  encounters?: boolean;
  hasFiscalHistory?: boolean;
  hasFiscalAnalysis?: boolean;
  logoutAction: () => Promise<void>;
};

// The same route and entitlement rules are used on desktop and mobile.
function isCurrentPage(path: string, href: string, sub = false) {
  return path === href || (sub && (
    path.startsWith(href + "/") ||
    (href === "/painel/minha-assinatura" && (path === "/painel/assinatura" || path.startsWith("/painel/assinatura/")))
  ));
}

function CustomerNavigation({
  diagnostics, subscriber, ebooks, encounters = false, hasFiscalHistory = false,
  hasFiscalAnalysis = false, logoutAction, mobile = false, onNavigate,
}: Props & {mobile?: boolean; onNavigate?: () => void}) {
  const path = usePathname();
  const item = (href: string, label: string, icon: CustomerIconName, sub = false, native = false) => {
    const props = {className: styles.link, href, "aria-current": isCurrentPage(path, href, sub) ? "page" as const : undefined, onClick: onNavigate};
    const content = <><CustomerIcon name={icon}/><span>{label}</span></>;
    // Keep native navigation where it was already used by the mobile menu.
    return mobile && native ? <a {...props} key={href}>{content}</a> : <Link {...props} key={href}>{content}</Link>;
  };

  return <>
    <nav aria-label="Navegação da Área do Cliente">
      <p className={styles.intro}>Área do Cliente</p>
      <div className={styles.navGroup}>
        {item("/painel", "Visão Geral", "layout", false, true)}
        {item("/painel/meus-dados", "Meus Dados", "user", false, true)}
        {item("/painel/minhas-compras", "Minhas Compras", "bag", false, true)}
      </div>
      {(subscriber || hasFiscalHistory || ebooks || encounters || hasFiscalAnalysis || diagnostics) && <>
        <p className={styles.intro}>Meus acessos</p>
        <div className={styles.navGroup}>
          {(subscriber || hasFiscalHistory) && item("/painel/minha-assinatura", "Minha Assinatura", "star", true)}
          {ebooks && item("/painel/ebooks", "E-books", "book", true, true)}
          {encounters && item("/painel/encontro-online", "Encontro Online", "calendar", true, true)}
          {hasFiscalAnalysis && item("/painel/analises-fiscais", "Análises Fiscais", "document", true)}
          {diagnostics && item("/painel/diagnosticos", "Diagnósticos", "diagnostic", true)}
        </div>
      </>}
      <p className={styles.intro}>Conheça também</p>
      <div className={styles.navGroup}>
        {item("/painel/outros-produtos", "Outros Produtos", "bag", false, true)}
      </div>
    </nav>
    <div className={styles.menuActions}>
      <a className={styles.link} href="https://dianavoltolini.com.br" target="_blank" rel="noopener noreferrer" onClick={onNavigate}><CustomerIcon name="external"/>Visitar site</a>
      <form action={logoutAction}><button className={styles.link} type="submit"><CustomerIcon name="exit"/>Sair da conta</button></form>
    </div>
    <div className={styles.profileCaption}><strong>Conhecimento Fiscal na Prática</strong>Seu acesso, com segurança e clareza.</div>
  </>;
}

export default function CustomerSidebar(props: Props) {
  return <aside className={styles.sidebar}><div className={styles.navigation}><CustomerNavigation {...props}/></div></aside>;
}

export function CustomerMobileMenu(props: Props) {
  const details = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  function closeMenu(restoreFocus = false) {
    if (details.current) details.current.open = false;
    if (restoreFocus) summary.current?.focus();
  }
  return <details className={styles.mobileTopMenu} ref={details} onKeyDown={event => {
    if (event.key === "Escape" && details.current?.open) {
      event.stopPropagation();
      closeMenu(true);
    }
  }}>
    <summary ref={summary} aria-label="Menu de navegação"><CustomerIcon name="menu"/></summary>
    <button className={styles.backdrop} type="button" tabIndex={-1} aria-label="Fechar menu" onClick={() => closeMenu(true)}/>
    <aside className={styles.mobileDrawer}><CustomerNavigation {...props} mobile onNavigate={() => closeMenu(true)}/></aside>
  </details>;
}
