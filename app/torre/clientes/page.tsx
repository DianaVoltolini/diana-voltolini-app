import type {Metadata} from "next";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import ClientDirectory from "./directory";
import styles from "../painel.module.css";
export const metadata:Metadata={title:"Clientes | Torre de Controle"};
export const dynamic="force-dynamic";
type Client={id:string;name:string;email:string;document:string;phone:string;address:string;products:string[];registered:string;paidCount:number;paidCents:number;lastPaid:string;linked:boolean};
async function pages<T>(fetchPage:(from:number,to:number)=>PromiseLike<{data:T[]|null;error:{message:string}|null}>){const rows:T[]=[];for(let from=0;;from+=200){const result=await fetchPage(from,from+199);if(result.error)return {data:rows,error:result.error};const batch=result.data??[];rows.push(...batch);if(batch.length<200)return {data:rows,error:null};}}
const date=(v:string)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo"}).format(new Date(v));
type AddressMetadata = {street?:unknown;number?:unknown;complement?:unknown;neighborhood?:unknown;city?:unknown;state?:unknown;zipCode?:unknown};
function addressFromMetadata(value:unknown):string{
 if(!value||typeof value!=="object"||Array.isArray(value))return "";
 const metadata=value as Record<string,unknown>;
 const raw=metadata.address;
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return "";
 const a=raw as AddressMetadata;
 const get=(v:unknown)=>typeof v==="string"?v.trim():"";
 const street=[get(a.street),get(a.number)].filter(Boolean).join(", ");
 return [street,get(a.complement),get(a.neighborhood),get(a.city)&&get(a.state)?get(a.city)+"/"+get(a.state):get(a.city)||get(a.state),get(a.zipCode)&&"CEP "+get(a.zipCode)].filter(Boolean).join(" · ");
}
export default async function ClientesPage(){
 await requireAdmin();
 const db=getSupabaseAdmin();
 const [profiles,orders,products]=await Promise.all([
 pages((from,to)=>db.from("profiles").select("id,full_name,email,created_at").neq("role","admin").order("id").range(from,to)),
 pages((from,to)=>db.from("orders").select("id,user_id,customer_name,customer_email,customer_document,customer_phone,product_id,status,metadata,created_at,paid_at,amount_cents,currency").order("id").range(from,to)),
 pages((from,to)=>db.from("products").select("id,name").order("id").range(from,to))
 ]);
 const errors=Boolean(profiles.error||orders.error||products.error);
 const productMap=new Map((products.data??[]).map(x=>[x.id,x.name]));
 const customers=new Map<string,Client>();
 for(const p of profiles.data??[]){
 const key=p.id;
 customers.set(key,{id:p.id,name:p.full_name||"Cliente",email:p.email||"",document:"",phone:"",address:"",products:[],registered:date(p.created_at),paidCount:0,paidCents:0,lastPaid:"",linked:true});
 }
 for(const o of [...(orders.data??[])].sort((a,b)=>b.created_at.localeCompare(a.created_at))){
 const key=o.user_id||o.id;
 const item:Client=customers.get(key)??{id:o.user_id||o.id,name:o.customer_name||"Cliente",email:o.customer_email||"",document:"",phone:"",address:"",products:[],registered:date(o.created_at),paidCount:0,paidCents:0,lastPaid:"",linked:Boolean(o.user_id)};
 if(!item.name||item.name==="Cliente")item.name=o.customer_name||item.name;
 if(!item.document)item.document=o.customer_document||"";
 if(!item.phone)item.phone=o.customer_phone||"";
 if(!item.address)item.address=addressFromMetadata(o.metadata);
 if(o.status==="paid"){item.paidCount++;if(o.currency==="BRL")item.paidCents+=o.amount_cents;if(o.paid_at&&o.paid_at>item.lastPaid)item.lastPaid=o.paid_at;const product=productMap.get(o.product_id);if(product&&!item.products.includes(product))item.products.push(product);}
 customers.set(key,item);
 }
 return <main className={styles.page}><section className={styles.content}><div className="container">
 <header className={styles.pageHeader}><div><p className={styles.eyebrow}>ADMINISTRAÇÃO</p><h1>Clientes</h1><p>Consulte cadastros, contatos e produtos adquiridos, com pesquisa e filtros.</p></div></header>
 {errors?<p className={styles.errorMessage}>Não foi possível consultar os clientes.</p>:<section className={styles.diagnosticsSection}><h2>Clientes cadastrados e compradores</h2><p style={{color:"#647381",fontSize:13}}>Consolidação por identificador da conta. Compras sem conta vinculada permanecem separadas até conferência de identidade. Endereço será exibido quando houver cadastro estruturado disponível; não é inferido.</p><ClientDirectory rows={[...customers.values()]} products={(products.data??[]).map(p=>({id:p.id,name:p.name}))}/></section>}
 </div></section></main>;
}