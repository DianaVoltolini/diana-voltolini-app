"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import styles from "./customer-sidebar.module.css";
type Props={diagnostics:boolean;subscriber:boolean;ebooks:boolean;encounters?:boolean;hasFiscalHistory?:boolean;hasFiscalAnalysis?:boolean};
// Desktop and mobile share the same active-route rules, including nested purchases.
function isCurrentPage(path: string, href: string, sub = false) {
  return path === href || (sub && (
    path.startsWith(href + "/") ||
    (href === "/painel/minha-assinatura" && (path === "/painel/assinatura" || path.startsWith("/painel/assinatura/")))
  ));
}

export function CustomerMobileLink({ href, children, sub = false, native = false }: {
  href: string;
  children: string;
  sub?: boolean;
  native?: boolean;
}) {
  const path = usePathname();
  const current = isCurrentPage(path, href, sub) ? "page" : undefined;
  // Preserve existing mobile navigation behavior (native anchors and Next links).
  return native
    ? <a href={href} aria-current={current}>{children}</a>
    : <Link href={href} aria-current={current}>{children}</Link>;
}

export default function CustomerSidebar({diagnostics,subscriber,ebooks,encounters=false,hasFiscalHistory=false,hasFiscalAnalysis=false}:Props){
 const path=usePathname();
 const icons:Record<string,string>={"/painel":"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z","/painel/meus-dados":"M20 21v-2a7 7 0 0 0-14 0v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0","/painel/minhas-compras":"M4 8h16l1 13H3z M8 9V6a4 4 0 0 1 8 0v3","/painel/outros-produtos":"M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z"};
 const item=(href:string,label:string,_description?:string,sub=false)=><Link className={sub?styles.subLink:styles.link} href={href} key={href} aria-current={isCurrentPage(path,href,sub)?"page":undefined}>{!sub&&<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true"><path d={icons[href]}/></svg>}<span>{label}</span></Link>;
 return <aside className={styles.sidebar}><nav className={styles.navigation} aria-label="Navegação da Área do Cliente"><div className={styles.desktop}><p className={styles.intro}>ÁREA DO CLIENTE</p>{item("/painel","Visão Geral")}{item("/painel/meus-dados","Meus Dados","Cadastro e extrato")}<div className={styles.purchaseGroup}>{item("/painel/minhas-compras","Minhas Compras","Produtos adquiridos")}{(diagnostics||ebooks||encounters||subscriber||hasFiscalHistory||hasFiscalAnalysis)&&<div className={styles.purchaseLinks}>{diagnostics&&item("/painel/diagnosticos","Diagnósticos",undefined,true)}{hasFiscalAnalysis&&item("/painel/analises-fiscais","Análises Fiscais",undefined,true)}{ebooks&&item("/painel/ebooks","E-books",undefined,true)}{encounters&&item("/painel/encontro-online","Encontro Online",undefined,true)}{(subscriber||hasFiscalHistory)&&item("/painel/minha-assinatura","Minha Assinatura",undefined,true)}</div>}</div><div className={styles.otherGroup}>{item("/painel/outros-produtos","Outros Produtos","Conheça nossas soluções")}</div></div></nav></aside>;
}
