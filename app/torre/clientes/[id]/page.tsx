import Link from "next/link";
import {notFound} from "next/navigation";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {loadAdminProducts} from "@/lib/torre/admin-data";
import {getFiscalAccess} from "@/lib/fiscal/subscription-access";
import {purchasedEncounterAccess} from "@/lib/encounters/access";
import {getOrderEncounterSchedules} from "@/lib/encounters/classes";
import {purchasedAccess} from "@/lib/ebooks/access";
import {getStudentMaterialsForOrder} from "@/lib/commerce-v2/student-delivery";
import styles from "../../painel.module.css";
export const dynamic="force-dynamic";
const date=(v:string|null)=>v?new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo"}).format(new Date(v)):"—";
type HistoryRow={id:string;status?:string;created_at?:string;[key:string]:unknown};
async function readHistory(fetchPage:(from:number,to:number)=>PromiseLike<{data:HistoryRow[]|null;error:{message:string}|null}>){
 const rows:HistoryRow[]=[];
 for(let from=0;;from+=200){const {data,error}=await fetchPage(from,from+199);if(error)return {rows:[],error:true};rows.push(...(data??[]));if((data??[]).length<200)return {rows,error:false};}
}
function History({title,result,columns}:{title:string;result:{rows:HistoryRow[];error:boolean};columns:{key:string;label:string;format?:(v:unknown)=>string}[]}){
 return <section className={styles.diagnosticsSection}><h2>{title}</h2>{result.error?<p role="alert">Não foi possível consultar este histórico.</p>:result.rows.length===0?<p>Nenhum registro vinculado.</p>:<div style={{overflowX:"auto"}}><table className={styles.table}><thead><tr>{columns.map(c=><th key={c.key}>{c.label}</th>)}</tr></thead><tbody>{result.rows.map(row=><tr key={row.id}>{columns.map(c=><td key={c.key}>{c.format?c.format(row[c.key]):String(row[c.key]??"—")}</td>)}</tr>)}</tbody></table></div>}</section>;
}
const emptyHistory={rows:[] as HistoryRow[],error:false};
const dateValue=(v:unknown)=>typeof v==="string"?date(v.length===10?v+"T12:00:00-03:00":v):"—";
export default async function Page({params}:{params:Promise<{id:string}>}){
 await requireAdmin();
 const {id}=await params;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))notFound();
 const db=getSupabaseAdmin();
 const profile=await db.from("profiles").select("id,full_name,email,created_at").eq("id",id).maybeSingle();
 if(profile.error)throw Error(profile.error.message);
 const orders=[];
 for(let offset=0;;offset+=200){
 const q=db.from("orders").select("id,user_id,customer_name,customer_email,customer_document,customer_phone,product_id,status,amount_cents,currency,created_at,paid_at,access_days,metadata").order("created_at",{ascending:false}).order("id").range(offset,offset+199);
 const {data,error}=await (profile.data?q.eq("user_id",id):q.eq("id",id).is("user_id",null));
 if(error)throw Error(error.message);
 orders.push(...(data??[]));if((data??[]).length<200)break;
 }
 if(!profile.data&&!orders.length)notFound();
 const latest=orders[0],products=await loadAdminProducts(),names=new Map(products.map(p=>[p.id,p.name]));
 const paid=orders.filter(o=>o.status==="paid");
 const address=orders.map(o=>o.metadata?.address).find(a=>a&&typeof a==="object");
 const addressText=address?[address.street,address.number,address.complement,address.neighborhood,address.city,address.state,address.zipCode].filter(x=>typeof x==="string"&&x.trim()).join(" · "):"";
 const lastPayment=paid.map(o=>o.paid_at).filter((v):v is string=>typeof v==="string").sort().at(-1)??null;
 const total=paid.filter(o=>o.currency==="BRL").reduce((s,o)=>s+o.amount_cents,0);
 const money=(v:number,currency:string)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency}).format(v/100);
 const orderIds=orders.map(o=>o.id);
 const payments={rows:[] as HistoryRow[],error:false};
 for(let i=0;i<orderIds.length;i+=100){const batch=await readHistory((from,to)=>db.from("payments").select("id,order_id,payment_method,status,amount_cents,due_date,paid_at,created_at").in("order_id",orderIds.slice(i,i+100)).order("id").range(from,to));if(batch.error){payments.error=true;payments.rows=[];break;}payments.rows.push(...batch.rows);}
 const [subscriptions,diagnostics,analyses]=profile.data?await Promise.all([
 readHistory((from,to)=>db.from("fiscal_subscriptions").select("id,status,paid_until,renewal_enabled,created_at").eq("user_id",id).order("id").range(from,to)),
 readHistory((from,to)=>db.from("diagnostics").select("id,code,status,created_at,completed_at").eq("user_id",id).order("id").range(from,to)),
 readHistory((from,to)=>db.from("fiscal_analysis_requests").select("id,protocol,status,created_at,paid_at,completed_at").eq("user_id",id).order("id").range(from,to))
 ]):[emptyHistory,emptyHistory,emptyHistory];
 const invoices={rows:[] as HistoryRow[],error:subscriptions.error};
 const subscriptionIds=subscriptions.rows.map(s=>s.id);
 for(let i=0;i<subscriptionIds.length;i+=100){const batch=await readHistory((from,to)=>db.from("fiscal_subscription_invoices").select("id,subscription_id,order_id,status,amount_cents,due_date,paid_at,created_at").in("subscription_id",subscriptionIds.slice(i,i+100)).order("id").range(from,to));if(batch.error){invoices.error=true;invoices.rows=[];break;}invoices.rows.push(...batch.rows);}
 const dispatches={rows:[] as HistoryRow[],error:false};
 const resends={rows:[] as HistoryRow[],error:false};
 const deliveries={rows:[] as HistoryRow[],error:false};
 async function collect(target:typeof dispatches,ids:string[],fetchBatch:(ids:string[],from:number,to:number)=>PromiseLike<{data:HistoryRow[]|null;error:{message:string}|null}>){
 for(let i=0;i<ids.length;i+=100){const batch=await readHistory((from,to)=>fetchBatch(ids.slice(i,i+100),from,to));if(batch.error){target.error=true;target.rows=[];return;}target.rows.push(...batch.rows);}
 }
 await Promise.all([
 collect(dispatches,orderIds,(ids,from,to)=>db.from("purchase_email_dispatches").select("id,order_id,event_key,status,recipient_email,reserved_at,sent_at,failed_at").in("order_id",ids).order("id").range(from,to)),
 collect(resends,orderIds,(ids,from,to)=>db.from("ebook_email_resend_audit").select("id,order_id,event_key,status,recipient_email,created_at,sent_at").in("order_id",ids).order("id").range(from,to)),
 collect(deliveries,[...new Set(paid.map(o=>o.product_id))],(ids,from,to)=>db.from("product_delivery_versions").select("id,product_id,version,material_name,published_at").in("product_id",ids).order("id").range(from,to))
 ]);
 const digitalCatalog={rows:[] as HistoryRow[],error:false};
 await collect(digitalCatalog,[...new Set(paid.map(o=>o.product_id))],(ids,from,to)=>db.from("commerce_v2_products").select("id,sales_product_id,product_type").in("sales_product_id",ids).order("id").range(from,to));
 const digitalIds=new Set(digitalCatalog.rows.filter(p=>p.product_type==="ebook"||p.product_type==="online_event").map(p=>p.sales_product_id));
 const encounterIds=new Set(digitalCatalog.rows.filter(p=>p.product_type==="online_event").map(p=>p.sales_product_id));
 const agendas=await getOrderEncounterSchedules(paid.filter(o=>encounterIds.has(o.product_id)),products.filter(p=>encounterIds.has(p.id))).then(({schedules})=>({value:schedules,error:false})).catch(()=>({value:new Map(),error:true}));
 const accessRows:HistoryRow[]=paid.filter(o=>digitalIds.has(o.product_id)).map(o=>{
 const schedule=agendas.value.get(o.id);
 const right=encounterIds.has(o.product_id)?purchasedEncounterAccess(o,schedule):purchasedAccess(o);
 return {id:o.id,product:names.get(o.product_id)||"Produto não identificado",status:!profile.data?"Sem conta vinculada":!o.paid_at?"Pagamento sem data":encounterIds.has(o.product_id)&&!schedule?"Agenda não confirmada":right.active?"Prazo vigente":"Prazo encerrado",until:right.until?.toISOString()??(right.active?"Sem expiração":null)};
 });
 const fiscalResult=profile.data?await getFiscalAccess(id).then(value=>({value,error:false})).catch(()=>({value:null,error:true})):{value:null,error:false};
 const v=fiscalResult.value;
 if(v?.subscriptionId){accessRows.push({id:v.subscriptionId,product:"Fiscal na Prática",status:v.allowed?(v.grace?"Em carência":"Acesso vigente"):"Acesso encerrado",until:v.paidUntil});}
 const materialResults=await Promise.all(paid.filter(o=>profile.data&&digitalIds.has(o.product_id)).map(o=>getStudentMaterialsForOrder(o).then(items=>({rows:items.map(m=>({id:o.id+":"+m.id,product:names.get(o.product_id)||"Produto não identificado",material:m.title,status:m.isReleased?"Liberado":"Não liberado",release:m.releaseDate,until:m.expiresAt?.toISOString()??null})),error:false})).catch(()=>({rows:[],error:true}))));
 const materialRights={rows:materialResults.flatMap(r=>r.rows),error:digitalCatalog.error||materialResults.some(r=>r.error)};
 const paymentMoney=(v:unknown)=>typeof v==="number"?money(v,"BRL"):"—";
 return <main className={styles.page}><section className={styles.content}><div className="container"><header className={styles.pageHeader}><div><Link href="/torre/clientes">Voltar aos clientes</Link><h1>{profile.data?.full_name||latest?.customer_name||"Cliente"}</h1><p>{profile.data?"Conta vinculada":"Compra sem conta vinculada"}</p></div></header><section className={styles.diagnosticsSection}><h2>Dados cadastrais</h2><p>E-mail: {profile.data?.email||latest?.customer_email||"Não informado"}</p><p>CPF/CNPJ: {latest?.customer_document||"Não informado"}</p><p>Telefone: {latest?.customer_phone||"Não informado"}</p><p>Endereço: {addressText||"Não informado"}</p><p>Cadastro: {date(profile.data?.created_at||latest?.created_at||null)}</p></section><section className={styles.diagnosticsSection}><h2>Compras e pagamentos</h2><p>{orders.length} pedidos · {paid.length} pagos · Total confirmado em reais: {money(total,"BRL")} · Último pagamento: {date(lastPayment)}</p><div style={{overflowX:"auto"}}><table className={styles.table}><thead><tr><th>Pedido</th><th>Produto</th><th>Data</th><th>Situação</th><th>Valor</th><th>Pagamento</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td>{o.id}</td><td>{names.get(o.product_id)||"Produto não identificado"}</td><td>{date(o.created_at)}</td><td>{o.status==="paid"?"Pago":o.status==="pending"?"Pendente":o.status==="cancelled"?"Cancelado":o.status}</td><td>{money(o.amount_cents,o.currency)}</td><td>{date(o.paid_at)}</td></tr>)}</tbody></table></div>{!orders.length&&<p>Nenhuma compra registrada.</p>}</section><History title="Cobranças vinculadas aos pedidos" result={payments} columns={[{key:"order_id",label:"Pedido"},{key:"payment_method",label:"Forma"},{key:"status",label:"Situação"},{key:"amount_cents",label:"Valor",format:v=>typeof v==="number"?(v/100).toFixed(2):"—"},{key:"due_date",label:"Vencimento",format:dateValue},{key:"paid_at",label:"Pagamento",format:dateValue}]}/>{profile.data&&<><History title="Assinaturas" result={subscriptions} columns={[{key:"status",label:"Situação"},{key:"paid_until",label:"Período pago até",format:dateValue},{key:"renewal_enabled",label:"Renovação habilitada",format:v=>v===true?"Sim":v===false?"Não":"—"}]}/><History title="Cobranças da assinatura" result={invoices} columns={[{key:"order_id",label:"Pedido"},{key:"status",label:"Situação"},{key:"amount_cents",label:"Valor",format:paymentMoney},{key:"due_date",label:"Vencimento",format:dateValue},{key:"paid_at",label:"Pagamento",format:dateValue}]}/><History title="Diagnósticos" result={diagnostics} columns={[{key:"code",label:"Protocolo"},{key:"status",label:"Situação"},{key:"created_at",label:"Solicitação",format:dateValue},{key:"completed_at",label:"Conclusão",format:dateValue}]}/><History title="Análises fiscais" result={analyses} columns={[{key:"protocol",label:"Protocolo"},{key:"status",label:"Situação"},{key:"created_at",label:"Solicitação",format:dateValue},{key:"completed_at",label:"Conclusão",format:dateValue}]}/></>}<History title="Direitos de acesso — assinatura e prazo dos produtos digitais" result={{rows:accessRows,error:digitalCatalog.error||fiscalResult.error||agendas.error}} columns={[{key:"product",label:"Produto"},{key:"status",label:"Situação"},{key:"until",label:"Prazo",format:v=>v==="Sem expiração"?v:dateValue(v)}]}/><History title="Liberação de materiais digitais por pedido" result={materialRights} columns={[{key:"product",label:"Produto"},{key:"material",label:"Material"},{key:"status",label:"Liberação"},{key:"release",label:"Programação",format:dateValue},{key:"until",label:"Prazo",format:dateValue}]}/><History title="Materiais publicados para produtos pagos — não comprova acesso vigente" result={deliveries} columns={[{key:"product_id",label:"Produto",format:v=>names.get(String(v))||"Produto não identificado"},{key:"material_name",label:"Material"},{key:"version",label:"Versão"},{key:"published_at",label:"Publicação",format:dateValue}]}/><History title="Comunicações comerciais vinculadas aos pedidos" result={dispatches} columns={[{key:"order_id",label:"Pedido"},{key:"event_key",label:"Evento"},{key:"recipient_email",label:"Destinatário"},{key:"status",label:"Situação"},{key:"sent_at",label:"Envio",format:dateValue},{key:"failed_at",label:"Falha",format:dateValue}]}/><History title="Histórico de reenvios de e-books" result={resends} columns={[{key:"order_id",label:"Pedido"},{key:"event_key",label:"Evento"},{key:"recipient_email",label:"Destinatário"},{key:"status",label:"Situação"},{key:"sent_at",label:"Envio",format:dateValue}]}/></div></section></main>;
}
