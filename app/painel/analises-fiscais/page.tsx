import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import styles from "../minhas-compras/purchases.module.css";

export const metadata:Metadata={
 title:"Minhas Análises Fiscais | Diana Voltolini",
 robots:{index:false,follow:false}
};
export const dynamic="force-dynamic";

type ContractedAnalysis={
 id:string;protocol:string|null;status:string;paid_at:string
};
const statusLabels:Record<string,string>={
 paid:"Pagamento confirmado",
 in_progress:"Em análise",
 awaiting_client:"Informações complementares",
 completed:"Concluída",
 cancelled:"Cancelada"
};

/**
 * Listagem exclusiva de serviços contratados e pagos.
 * Consultas/cobranças pendentes e vínculo financeiro não pertencem a esta página.
 * O submenu somente é exibido pelo layout após detectar uma contratação paga.
 */
export default async function FiscalAnalysisCustomerPage(){
 const auth=await createClient();
 const {data,error:authError}=await auth.auth.getClaims();
 const userId=typeof data?.claims?.sub==="string"?data.claims.sub:null;
 if(authError||!userId)redirect("/login");

 const db=getSupabaseAdmin();
 const {data:analyses,error}=await db.from("fiscal_analysis_requests")
  .select("id,protocol,status,paid_at")
  .eq("user_id",userId).not("paid_at","is",null)
  .order("paid_at",{ascending:false}).limit(100);

 // Nunca tratar falha de consulta como ausência de contratação.
 if(!error&&!analyses?.length)redirect("/painel/minhas-compras");

 return <main className={styles.page}>
  <div className={styles.container}>
   <header>
    <p className={styles.eyebrow}>ÁREA DO CLIENTE · SERVIÇOS</p>
    <h1 className={styles.title}>Minhas Análises Fiscais</h1>
    <p className={styles.subtitle}>Consulte as análises contratadas e acompanhe o histórico de cada atendimento.</p>
   </header>
   {error?<p className={styles.error} role="alert">Não foi possível consultar seus atendimentos. Atualize a página.</p>:
    <section className={styles.grid} aria-label="Análises fiscais contratadas">
     {((analyses??[]) as ContractedAnalysis[]).map(item=>(
      <Link
       href={"/painel/analises-fiscais/"+item.id}
       className={styles.cardLink}
       key={item.id}
       aria-label={"Ver histórico da Análise Fiscal Individual "+(item.protocol??"")}
      >
       <article className={styles.card}>
        <div className={styles.top}>
         <span className={styles.tag}>SERVIÇO CONTRATADO</span>
         <span className={styles.status}>{statusLabels[item.status]??"Em acompanhamento"}</span>
        </div>
        <h2>Análise Fiscal Individual</h2>
        <p className={styles.reference}>{item.protocol??item.id.slice(0,8)}</p>
        <p className={styles.desc}>Consulte o escopo contratado, as informações compartilhadas, o andamento e os documentos da análise.</p>
        <div className={styles.footer}>
         <span/>
         <span className={styles.cardAction}>Ver histórico do atendimento →</span>
        </div>
       </article>
      </Link>
     ))}
    </section>}
  </div>
 </main>;
}
