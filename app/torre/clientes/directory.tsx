"use client";
import Link from "next/link";
import {useMemo,useState} from "react";
type Row={id:string;name:string;email:string;document:string;phone:string;address:string;products:string[];registered:string;paidCount:number;paidCents:number;lastPaid:string;linked:boolean};
const field={background:"#fff",border:"1px solid #d4dfe8",borderRadius:8,padding:"11px 12px",fontSize:13,width:"100%"};
export default function ClientDirectory({rows}:{rows:Row[];products:{id:string;name:string}[]}){
 const [q,setQ]=useState(""),[purchase,setPurchase]=useState("all"),[page,setPage]=useState(1);
 const offers=useMemo(()=>Array.from(new Set(rows.flatMap(r=>r.products))).sort(),[rows]);
 const results=rows.filter(r=>(purchase==="all"||r.products.includes(purchase))&&[r.name,r.email,r.document,r.phone,r.address,...r.products].join(" ").toLocaleLowerCase("pt-BR").includes(q.trim().toLocaleLowerCase("pt-BR")));
 const pageSize=25,totalPages=Math.max(1,Math.ceil(results.length/pageSize)),currentPage=Math.min(page,totalPages);
 const visible=results.slice((currentPage-1)*pageSize,currentPage*pageSize);
 const money=(v:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v/100);
 const date=(v:string)=>v?new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo"}).format(new Date(v)):"—";
 return <>
 <div style={{display:"grid",gridTemplateColumns:"minmax(230px,2fr) minmax(200px,1fr)",gap:12,marginBottom:14}}>
 <label style={{fontWeight:700,fontSize:13}}>Pesquisar cliente<input type="search" style={field} value={q} onChange={e=>{setQ(e.target.value);setPage(1);}} placeholder="Nome, e-mail, CPF/CNPJ, WhatsApp, cidade"/></label>
 <label style={{fontWeight:700,fontSize:13}}>Produto adquirido<select style={field} value={purchase} onChange={e=>{setPurchase(e.target.value);setPage(1);}}><option value="all">Todos</option>{offers.map(o=><option key={o}>{o}</option>)}</select></label>
 </div>
 <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:14,flexWrap:"wrap",marginBottom:12}}><p style={{fontSize:12,color:"#68788a"}}>{results.length} clientes encontrados. Dados ausentes aparecem como não informados.</p></div>
 <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
 <thead><tr style={{textAlign:"left",background:"#f1f5f9"}}>{["Cadastro","Cliente / E-mail","CPF/CNPJ","WhatsApp","Endereço","Produtos adquiridos","Compras pagas","Total pago (BRL)","Último pagamento","Vínculo","Ação"].map(h=><th key={h} style={{padding:13,borderBottom:"1px solid #dce4ec"}}>{h}</th>)}</tr></thead>
 <tbody>{visible.map(r=><tr key={r.id}>{[r.registered,r.name+"\n"+r.email,r.document,r.phone,r.address,r.products.join(", ")||"Nenhuma compra confirmada",String(r.paidCount),money(r.paidCents),date(r.lastPaid),r.linked?"Conta vinculada":"Sem conta"].map((v,i)=><td key={i} style={{padding:13,borderBottom:"1px solid #e4eaf0",verticalAlign:"top",whiteSpace:"pre-line",minWidth:i===4?180:undefined}}>{v||"Não informado"}</td>)}<td style={{padding:13}}><Link href={"/torre/clientes/"+encodeURIComponent(r.id)}>Ver</Link></td></tr>)}{results.length===0&&<tr><td colSpan={11} style={{padding:20}}>Nenhum cadastro encontrado.</td></tr>}</tbody></table></div>
 <div style={{display:"flex",gap:12,alignItems:"center",marginTop:16}}><button type="button" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>Anterior</button><span>Página {currentPage} de {totalPages}</span><button type="button" disabled={currentPage>=totalPages} onClick={()=>setPage(currentPage+1)}>Próxima</button></div>
 </>;
}