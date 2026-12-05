"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import styles from "./customer-sidebar.module.css";
type Props={diagnostics:boolean;subscriber:boolean;ebooks:boolean;encounters?:boolean;hasFiscalHistory?:boolean;hasFiscalAnalysis?:boolean};
export default function CustomerSidebar({diagnostics,subscriber,ebooks,encounters=false,hasFiscalHistory=false,hasFiscalAnalysis=false}:Props){
 const path=usePathname();
 const item=(href:string,label:string,description?:string,sub=false)=><Link className={sub?styles.subLink:styles.link} href={href} key={href} aria-current={path===href||(sub&&(path.startsWith(href+"/")||(href==="/painel/minha-assinatura"&&(path==="/painel/assinatura"||path.startsWith("/painel/assinatura/")))))?"page":undefined}><span>{label}</span>{description&&<small>{description}</small>}</Link>;
 return <aside className={styles.sidebar}><nav className={styles.navigation} aria-label="Navegação da Área do Cliente"><div className={styles.desktop}><p className={styles.intro}>PAINEL DO CLIENTE</p>{item("/painel","Visão Geral")}{item("/painel/meus-dados","Meus Dados","Cadastro e extrato")}<div className={styles.purchaseGroup}>{item("/painel/minhas-compras","Minhas Compras","Produtos adquiridos")}{(diagnostics||ebooks||encounters||subscriber||hasFiscalHistory||hasFiscalAnalysis)&&<div className={styles.purchaseLinks}>{diagnostics&&item("/painel/diagnosticos","Diagnósticos",undefined,true)}{hasFiscalAnalysis&&item("/painel/analises-fiscais","Análises Fiscais",undefined,true)}{ebooks&&item("/painel/ebooks","E-books",undefined,true)}{encounters&&item("/painel/encontro-online","Encontro Online",undefined,true)}{(subscriber||hasFiscalHistory)&&item("/painel/minha-assinatura","Minha Assinatura",undefined,true)}</div>}</div><div className={styles.otherGroup}>{item("/painel/outros-produtos","Outros Produtos","Conheça nossas soluções")}</div></div></nav></aside>;
}
