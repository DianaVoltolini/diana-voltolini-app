"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import styles from "./customer-sidebar.module.css";
type Props={diagnostics:boolean;subscriber:boolean;ebooks:boolean;encounters?:boolean;hasFiscalHistory?:boolean};
export default function CustomerSidebar({diagnostics,subscriber,ebooks,encounters=false,hasFiscalHistory=false}:Props){
 const path=usePathname();
 const item=(href:string,label:string,description?:string,sub=false,exact=false)=><Link className={sub?styles.subLink:styles.link} href={href} key={href} aria-current={path===href||(sub&&!exact&&path.startsWith(href+"/"))?"page":undefined}><span>{label}</span>{description&&<small>{description}</small>}</Link>;
 return <aside className={styles.sidebar}><nav className={styles.navigation} aria-label="Navegação da Área do Cliente"><div className={styles.desktop}><p className={styles.intro}>PAINEL DO CLIENTE</p>{item("/painel","Visão Geral")}{item("/painel/meus-dados","Meus Dados","Cadastro e extrato")}<div className={styles.purchaseGroup}>{item("/painel/minhas-compras","Minhas Compras","Produtos adquiridos")}{(diagnostics||ebooks||encounters)&&<div className={styles.purchaseLinks}>{diagnostics&&item("/painel/diagnosticos","Diagnósticos",undefined,true)}{ebooks&&item("/painel/ebooks","E-books",undefined,true)}{encounters&&item("/painel/encontro-online","Encontro Online",undefined,true)}</div>}</div>{(subscriber||hasFiscalHistory)&&<div className={styles.purchaseGroup}>
 <p className={styles.groupHeading}>Minha Assinatura</p>
 <div className={styles.purchaseLinks}>
  {item("/painel/assinatura","Fiscal na Prática",undefined,true,path.startsWith("/painel/assinatura/central-de-rejeicoes")||path.startsWith("/painel/assinatura/gerenciar"))}
  {subscriber&&item("/painel/assinatura/central-de-rejeicoes","Central de Rejeições",undefined,true)}
  {item("/painel/assinatura/gerenciar","Gerenciar assinatura",undefined,true)}
 </div>
 </div>}<div className={styles.otherGroup}>{item("/painel/outros-produtos","Outros Produtos","Conheça nossas soluções")}</div></div></nav></aside>;
}
