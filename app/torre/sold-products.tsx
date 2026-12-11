import Link from "next/link";
import {loadAdminProducts,loadAdminOrders} from "@/lib/torre/admin-data";
import styles from "./painel.module.css";
export default async function SoldProducts(){
 const result=await Promise.all([loadAdminProducts(),loadAdminOrders()]).catch(()=>null);
 if(!result)return <p className={styles.errorMessage}>Não foi possível consultar o portfólio comercial.</p>;
 const [products,orders]=result;
 const grouped=new Map<string,{total:number;paid:number;pending:number}>();
 for(const o of orders){const x=grouped.get(o.product_id)??{total:0,paid:0,pending:0};x.total++;if(o.status==="paid")x.paid++;if(o.status==="pending")x.pending++;grouped.set(o.product_id,x);}
 const rows=products.filter(p=>p.active||grouped.has(p.id)).map(p=>({id:p.id,name:p.name,active:p.active,...(grouped.get(p.id)??{total:0,paid:0,pending:0})}));
 for(const [id,x] of grouped)if(!products.some(p=>p.id===id))rows.push({id,name:"Produto não identificado",active:false,...x});
 return <section className={styles.diagnosticsSection}><header className={styles.sectionHeader}><div><p className={styles.eyebrow}>PORTFÓLIO</p><h2>Produtos e serviços comercializados</h2></div></header><div className={styles.tableWrapper}><table className={styles.table}><thead><tr><th>Produto / Serviço</th><th>Pedidos</th><th>Pagos</th><th>Pendentes</th><th>Ação</th></tr></thead><tbody>{rows.map(x=><tr key={x.id}><td><strong>{x.name}</strong>{!x.active&&<small>Inativo / histórico</small>}</td><td>{x.total}</td><td>{x.paid}</td><td>{x.pending}</td><td><Link href="/torre/financeiro" className={styles.openLink}>Financeiro</Link></td></tr>)}{!rows.length&&<tr><td colSpan={5}>Nenhum produto comercial cadastrado.</td></tr>}</tbody></table></div><p>Histórico completo de pedidos registrados, inclusive produtos ativos sem vendas.</p></section>;

}
