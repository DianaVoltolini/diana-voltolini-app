"use client";
import Link from "next/link";
import styles from "../painel.module.css";
import local from "./directory.module.css";
import {useMemo,useState} from "react";
type Row={id:string;name:string;email:string;document:string;phone:string;address:string;products:string[];registered:string;paidCount:number;paidCents:number;lastPaid:string;linked:boolean};
export default function ClientDirectory({rows}:{rows:Row[];products:{id:string;name:string}[]}){
 const [q,setQ]=useState(""),[purchase,setPurchase]=useState("all"),[page,setPage]=useState(1);
 const offers=useMemo(()=>Array.from(new Set(rows.flatMap(r=>r.products))).sort(),[rows]);
 const results=rows.filter(r=>(purchase==="all"||r.products.includes(purchase))&&[r.name,r.email,r.document,r.phone,r.address,...r.products].join(" ").toLocaleLowerCase("pt-BR").includes(q.trim().toLocaleLowerCase("pt-BR")));
 const pageSize=25,totalPages=Math.max(1,Math.ceil(results.length/pageSize)),currentPage=Math.min(page,totalPages);
 const visible=results.slice((currentPage-1)*pageSize,currentPage*pageSize);
 const money=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v/100);
 return <>
 <div className={local.filters}>
 <label style={{fontWeight:700,fontSize:13}}>Pesquisar cliente<input type="search" className={local.field} value={q} onChange={e=>{setQ(e.target.value);setPage(1);}} placeholder="Nome, e-mail, CPF/CNPJ, WhatsApp, cidade"/></label>
 <label style={{fontWeight:700,fontSize:13}}>Produto adquirido<select className={local.field} value={purchase} onChange={e=>{setPurchase(e.target.value);setPage(1);}}><option value="all">Todos</option>{offers.map(o=><option key={o}>{o}</option>)}</select></label>
 </div>
 <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:14,flexWrap:"wrap",marginBottom:12}}><p style={{fontSize:12,color:"#68788a"}}>{results.length} clientes encontrados. Dados ausentes aparecem como não informados.</p></div>
 <div className={local.wrapper}><table className={styles.table+" "+local.table}>
 <thead><tr>{["Cadastro","Cliente / E-mail","CPF/CNPJ","WhatsApp","Total pago","Ação"].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{visible.map(r=><tr key={r.id}><td data-label="Cadastro">{r.registered}</td><td data-label="Cliente / E-mail"><strong>{r.name}</strong><small>{r.email||"Não informado"}</small>{!r.linked&&<small>Sem conta vinculada</small>}</td><td data-label="CPF/CNPJ">{r.document||"—"}</td><td data-label="WhatsApp">{r.phone||"—"}</td><td data-label="Total pago">{money(r.paidCents)}</td><td data-label="Ação"><Link className={styles.openLink} href={"/torre/clientes/"+encodeURIComponent(r.id)}>Ver</Link></td></tr>)}{!results.length&&<tr><td colSpan={6}>Nenhum cadastro encontrado.</td></tr>}</tbody></table></div>
 <div className={local.pagination}><button type="button" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>Anterior</button><span>Página {currentPage} de {totalPages}</span><button type="button" disabled={currentPage>=totalPages} onClick={()=>setPage(currentPage+1)}>Próxima</button></div>
 </>;
}