// app/painel/encontro-online/page.tsx
import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {purchasedAccess,ebookAccessDateLabel} from "@/lib/ebooks/access";
import {confirmEncounterAttendance} from "./actions";
import {getStudentMaterialsForOrder} from "@/lib/commerce-v2/student-delivery";
import {parseEncounterLink} from "@/lib/commerce-v2/encounter-link";
import ProductPage from "../product-page";
import MaterialLibrary from "../material-library";
import {studentMaterialEntry} from "../material-entry";
import type {MaterialEntry} from "@/lib/customer/material-library";
import styles from "./encounter-page.module.css";

export const metadata:Metadata={title:"Meus Encontros Online | Diana Voltolini",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
type Props={searchParams:Promise<{salvo?:string;erro?:string}>};
type Product={id:string;code:string;name:string;checkout_description:string|null};
type PaidOrder={id:string;product_id:string;customer_name:string;paid_at:string;created_at:string;access_days?:number|null};

const knownEncounterCode="ENC-RT-2027-001";
const materials=[
  "Apresentação em PDF",
  "Exercícios e documentos fiscais simulados",
  "Planilha de simulação",
  "Checklists operacionais",
];

export default async function EncounterPage({searchParams}:Props){
  const auth=await createClient();
  const {data:verified,error:authError}=await auth.auth.getUser();
  if(authError||!verified.user?.id) redirect("/login?retorno=%2Fpainel%2Fencontro-online");
  const uid=verified.user.id;
  const db=getSupabaseAdmin();
  const {data:linked,error:linkError}=await db.from("commerce_v2_products").select("sales_product_id").eq("product_type","online_event").not("sales_product_id","is",null);
  if(linkError) throw new Error("Não foi possível consultar os vínculos comerciais dos encontros.");
  const linkedIds=(linked??[]).map(p=>p.sales_product_id);
  const {data:products,error:productError}=linkedIds.length?await db.from("products")
    .select("id,code,name,checkout_description").in("id",linkedIds):{data:[],error:null};
  if(productError) throw new Error("Não foi possível consultar o catálogo de encontros.");
  const catalog=(products??[]) as Product[];
  const ids=catalog.map(p=>p.id);
  const {data:orders,error:ordersError}=ids.length
    ? await db.from("orders")
        .select("id,product_id,customer_name,paid_at,created_at,access_days")
        .eq("user_id",uid).in("product_id",ids)
        .eq("status","paid").not("paid_at","is",null)
        .order("paid_at",{ascending:false}).limit(100)
    : {data:[] as PaidOrder[],error:null};
  if(ordersError) throw new Error("Não foi possível consultar suas inscrições.");
  const purchases=((orders??[]) as PaidOrder[]).filter(order=>purchasedAccess(order).active);
  const confirmationResult= purchases.length
    ? await db.from("encounter_attendance_confirmations")
       .select("order_id,attendee_name,attendance_status,terms_acknowledged_at,reminder_opt_in")
       .eq("user_id",uid).in("order_id",purchases.map(o=>o.id))
    : {data:[],error:null};
  if(confirmationResult.error) throw new Error("Não foi possível consultar suas confirmações.");
  const confirmations=new Map((confirmationResult.data??[]).map(row=>[row.order_id,row]));
  const {data:availableMaterials,error:materialsError}=purchases.length
    ? await db.from("encounter_materials").select("id,product_id,title,display_order,storage_path,published_at")
      .in("product_id",ids).eq("active",true)
      .lte("published_at",new Date().toISOString())
      .order("display_order",{ascending:true})
    : {data:[],error:null};
  if(materialsError) throw new Error("Não foi possível consultar os materiais do encontro.");
  const studentMaterialsByOrder=new Map(await Promise.all(purchases.map(async order=>
    [order.id,await getStudentMaterialsForOrder(order)] as const
  )));
  const search=await searchParams;
  const purchasedProductIds=[...new Set(purchases.map(order=>order.product_id))];
  const accessLinks=purchasedProductIds.length
    ? await db.from("encounter_access_links").select("product_id,url").in("product_id",purchasedProductIds)
    : {data:[],error:null};
  if(accessLinks.error) console.error("Encounter access links:",accessLinks.error.code);
  const linksByProduct=new Map((accessLinks.data??[]).map(link=>[link.product_id,parseEncounterLink(link.url)]));

  return <ProductPage title="Meus Encontros Online" description="Suas inscrições, materiais e orientações, organizados por encontro.">
    <div className={styles.stack}>
    {!purchases.length && <section className={`${styles.encounterCard} ${styles.empty}`}>
      <h2 className={styles.productTitle}>Você não possui encontros com acesso vigente</h2>
      <p>Consulte suas inscrições anteriores em Minhas Compras. Novas inscrições aparecem após a confirmação do pagamento.</p>
      <Link className={styles.primaryButton} href="/painel/outros-produtos">Conhecer os encontros →</Link>
    </section>}
    {purchases.map(order=>{
      const product=catalog.find(item=>item.id===order.product_id);
      if(!product)return null;
      const isFirstEncounter=product.code===knownEncounterCode;
      const {active:inAccessPeriod,until:expiresAt}=purchasedAccess(order);
      const confirmation=confirmations.get(order.id);
      const publishedMaterials=(availableMaterials??[]).filter(item=>item.product_id===order.product_id);
      const studentMaterials=studentMaterialsByOrder.get(order.id)??[];
      const v2EbookReady=studentMaterials.some(item=>item.category==="ebook" && item.isReleased);
      const accessLink=linksByProduct.get(order.product_id);
      const confirmed=Boolean(confirmation?.terms_acknowledged_at);
      const entries:MaterialEntry[]=[
        ...(isFirstEncounter&&!v2EbookReady?[{
          id:"legacy-ebook",title:"IBS e CBS na Prática",category:"ebook",format:"PDF",
          available:inAccessPeriod,
          ...(inAccessPeriod?{downloadHref:"/api/ebooks/ibs-cbs-na-pratica/download?origem=encontro",previewHref:"/api/ebooks/ibs-cbs-na-pratica/download?origem=encontro&mode=view"}:{}),
        }]:[]),
        ...studentMaterials.map(item=>studentMaterialEntry(item,`/api/commerce-v2/materials/${item.id}/download?pedido=${order.id}`)),
        ...publishedMaterials.map(material=>{
          const href=`/api/encounters/materials/${material.id}/download?pedido=${order.id}`;
          const ext=material.storage_path.split(".").pop()?.toLowerCase();
          return {id:material.id,title:material.title,category:"support",format:ext?.toUpperCase(),
            publicationDate:material.published_at,available:inAccessPeriod,
            ...(inAccessPeriod?{downloadHref:href,...(ext==="pdf"?{previewHref:href+"&mode=view"}:{})}:{})};
        }),
        ...(isFirstEncounter&&inAccessPeriod&&publishedMaterials.length===0&&studentMaterials.length===0
          ?materials.map((name,i)=>({id:"planned-"+i,title:name,category:"support",available:false,pendingLabel:"Previsto para janeiro de 2027"})):[]),
      ];
      return <section className={styles.encounterCard} key={order.id}>
        <header className={styles.eventHeader}>
          <span className={styles.paidBadge}>Inscrição confirmada</span>
          <h2 className={styles.productTitle}>
            {isFirstEncounter?"Reforma Tributária na Prática: Compras e Faturamento em 2027":product.name}
          </h2>
          {isFirstEncounter ? <>
            <p className={styles.eventDate}><strong>21 de janeiro de 2027 · 19h30 às 21h</strong></p>
            <p className={styles.eventNotice}>Horário de Brasília · Google Meet</p>
          </> : <p className={styles.eventNotice}>{product.checkout_description??"Os detalhes e orientações deste encontro serão comunicados pela organização."}</p>}
          {accessLink ? <a className={styles.primaryButton} href={accessLink.href} target="_blank" rel="noopener noreferrer">
            {accessLink.label} ↗
          </a> : <p className={styles.eventNotice}>O link de participação será disponibilizado aqui.</p>}
        </header>

        <div className={styles.eventBody}>
          <MaterialLibrary title="Materiais do encontro"
            entries={entries}
            accessLabel={expiresAt?(inAccessPeriod?"Acesso até ":"Acesso encerrado em ")+ebookAccessDateLabel(expiresAt):undefined}
            emptyMessage="Nenhum material publicado para este encontro."/>

          <section className={styles.panel}>
            <h3 className={styles.sectionTitle}>Orientações e lembretes</h3>
            <p className={styles.preferencesStatus}>{confirmed
              ? confirmation?.reminder_opt_in ? "Lembrete por e-mail ativado." : "Preferências registradas. Lembrete por e-mail desativado."
              : "Registre sua ciência das condições e escolha se deseja receber um lembrete por e-mail."}</p>
            {search.salvo==="1"&&<p role="status" className={styles.successText}>Informações registradas com sucesso.</p>}
            {search.erro&&<p role="alert" className={styles.errorText}>Confira os campos obrigatórios e tente novamente.</p>}
            <details className={styles.preferences} open={search.erro ? true : undefined}>
              <summary>{confirmed ? "Editar preferências" : "Configurar lembrete"}</summary>
              <p>Sua inscrição já está garantida pelo pagamento. Registre a ciência da data e das condições de participação.</p>
              <p>O encontro será realizado ao vivo e <strong>não está prevista reposição individual ou disponibilização de gravação</strong>.
                A ausência não gera, por si só, reembolso automático, sem prejuízo do direito de arrependimento e dos demais direitos previstos na legislação aplicável.</p>
              <form action={confirmEncounterAttendance} className={styles.preferencesForm}>
                <input type="hidden" name="orderId" value={order.id}/>
                <label htmlFor={`attendee-${order.id}`} className={styles.inputLabel}>Nome completo do participante</label>
                <input id={`attendee-${order.id}`} name="attendeeName" autoComplete="name" required
                  minLength={3} maxLength={150} defaultValue={confirmation?.attendee_name||order.customer_name||""} className={styles.textInput}/>
                <label className={styles.checkLabel}>
                  <input type="checkbox" name="termsAcknowledged" value="yes" required defaultChecked={confirmed} />
                  <span>Li e estou ciente da data, do horário e das condições de realização do encontro ao vivo.</span>
                </label>
                <label className={styles.checkLabel}>
                  <input type="checkbox" name="reminderOptIn" value="yes" defaultChecked={confirmation?.reminder_opt_in===true} />
                  <span>Desejo receber um lembrete sobre este encontro no e-mail cadastrado, próximo à data do evento.</span>
                </label>
                <button type="submit" className={styles.primaryButton}>Salvar minhas preferências</button>
              </form>
            </details>
          </section>
        </div>
      </section>;
    })}
    </div>
  </ProductPage>;
}
