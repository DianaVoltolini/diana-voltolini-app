// app/painel/encontro-online/page.tsx
import type {Metadata} from "next";
import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {ebookAccessDateLabel} from "@/lib/ebooks/access";
import {purchasedEncounterAccess,encounterHours,encounterDetailHref,FIRST_ENCOUNTER_CODE,type EncounterSchedule} from "@/lib/encounters/access";
import {getOrderEncounterSchedules,usesLegacyConfiguration} from "@/lib/encounters/classes";
import CustomerIcon from "../customer-icon";
import {confirmEncounterAttendance} from "./actions";
import {brasiliaCivilDay,getStudentMaterialsForOrder} from "@/lib/commerce-v2/student-delivery";
import {parseEncounterLink} from "@/lib/commerce-v2/encounter-link";
import ProductPage from "../product-page";
import MaterialLibrary from "../material-library";
import {studentMaterialEntry} from "../material-entry";
import type {MaterialEntry} from "@/lib/customer/material-library";
import styles from "./encounter-page.module.css";

export const metadata:Metadata={title:"Meus Encontros Online | Diana Voltolini",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
type Props={searchParams:Promise<{pedido?:string;salvo?:string;erro?:string}>};
type Product={id:string;code:string;name:string;checkout_description:string|null};
type PaidOrder={id:string;product_id:string;customer_name:string;paid_at:string;created_at:string;access_days?:number|null};

function eventTitle(product:Product){return product.code===FIRST_ENCOUNTER_CODE?"Reforma Tributária na Prática: Compras e Faturamento em 2027":product.name;}
function Calendar({schedule}:{schedule:EncounterSchedule|undefined}){
 if(!schedule)return <div className={styles.unscheduled}><CustomerIcon name="calendar"/> Data a confirmar</div>;
 const date=new Date(schedule.event_date+"T12:00:00Z");
 const format=(options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",...options}).format(date);
 return <div className={styles.calendarGroup}>
   <div className={styles.calendar} aria-hidden="true">
     <span className={styles.calendarMonth}>{format({month:"long"})}</span>
     <strong className={styles.calendarDay}>{format({day:"2-digit"})}</strong>
     <span className={styles.calendarYear}>{format({year:"numeric"})}</span>
   </div>
   <div className={styles.calendarInfo}>
     <span className={styles.calendarWeek}>{format({weekday:"long"})}</span>
     <strong className={styles.calendarHours}>{encounterHours(schedule)}</strong>
     <span className={styles.eventNotice}>Horário de Brasília · Encontro ao vivo</span>
     <span className={styles.srOnly}>{format({dateStyle:"full"})}</span>
   </div>
 </div>;
}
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
  const {schedules,classes}=await getOrderEncounterSchedules(orders??[],catalog);
  const today=brasiliaCivilDay();
  const purchases=((orders??[]) as PaidOrder[]).sort((a,b)=>{
    const aDate=schedules.get(a.id)?.event_date??"9999";
    const bDate=schedules.get(b.id)?.event_date??"9999";
    const aUpcoming=aDate>=today,bUpcoming=bDate>=today;
    if(aUpcoming!==bUpcoming)return aUpcoming?-1:1;
    return aUpcoming?aDate.localeCompare(bDate):bDate.localeCompare(aDate);
  });
  const search=await searchParams;
  const selected=purchases.find(order=>order.id===search.pedido);
  if(search.pedido&&!selected)redirect("/painel/encontro-online");
  if(!selected)return <ProductPage title="Meus Encontros Online" description="Suas inscrições, materiais e orientações, organizados por encontro.">
    <div className={styles.stack}>
      {!purchases.length&&<section className={`${styles.encounterCard} ${styles.empty}`}>
        <h2 className={styles.productTitle}>Você ainda não possui inscrições</h2>
        <p>Novas inscrições aparecem após a confirmação do pagamento.</p>
        <Link className={styles.primaryButton} href="/painel/outros-produtos">Conhecer os encontros →</Link>
      </section>}
      {purchases.map(order=>{
        const product=catalog.find(item=>item.id===order.product_id);
        if(!product)return null;
        const schedule=schedules.get(order.id);
        const {active,until}=purchasedEncounterAccess(order,schedule);
        return <article key={order.id} className={`${styles.encounterCard} ${styles.listCard}`}>
          <Calendar schedule={schedule}/>
          <div className={styles.listInfo}>
            <span className={active?styles.paidBadge:styles.neutralBadge}>{!schedule?"Data a confirmar":active?"Inscrição confirmada":"Acesso encerrado"}</span>
            <h2 className={styles.productTitle}>{eventTitle(product)}{classes.get(order.id)?" · Turma "+String(classes.get(order.id)!.class_number).padStart(2,"0"):""}</h2>
            {until&&<p className={styles.eventNotice}>{active?"Acesso aos materiais até ":"Acesso encerrado em "}{ebookAccessDateLabel(until)}</p>}
          </div>
          <Link className={styles.primaryButton} href={encounterDetailHref(order.id)}>{active?"Acessar encontro":"Ver detalhes"} →</Link>
        </article>;
      })}
    </div>
  </ProductPage>;

  const order=selected;
  const product=catalog.find(item=>item.id===order.product_id)!;
  const schedule=schedules.get(order.id);
  const {active:inAccessPeriod,until:expiresAt}=purchasedEncounterAccess(order,schedule);
  const turma=classes.get(order.id);
  const isFirstEncounter=product.code===FIRST_ENCOUNTER_CODE&&(!turma||turma.class_number===1);
  // Carregar somente a inscrição selecionada, sempre vinculada ao usuário autenticado.
  const [confirmationResult,materialsResult,studentMaterials,accessLinks]=inAccessPeriod?await Promise.all([
    db.from("encounter_attendance_confirmations").select("order_id,attendee_name,attendance_status,terms_acknowledged_at,reminder_opt_in")
      .eq("user_id",uid).eq("order_id",order.id).maybeSingle(),
    (!turma||turma.class_number===1)?db.from("encounter_materials").select("id,product_id,title,display_order,storage_path,published_at")
      .eq("product_id",order.product_id).eq("active",true).lte("published_at",new Date().toISOString()).order("display_order",{ascending:true}):Promise.resolve({data:[],error:null}),
    getStudentMaterialsForOrder(order),
    usesLegacyConfiguration(turma)?db.from("encounter_access_links").select("url").eq("product_id",order.product_id).maybeSingle():Promise.resolve({data:{url:turma?.meeting_url},error:null}),
  ]):[{data:null,error:null},{data:[],error:null},[],{data:null,error:null}] as const;
  if(confirmationResult.error||materialsResult.error)throw new Error("Não foi possível consultar os dados deste encontro.");
  if(accessLinks.error)console.error("Encounter access links:",accessLinks.error.code);
  const confirmation=confirmationResult.data;
  const publishedMaterials=materialsResult.data??[];
  const accessLink=parseEncounterLink(accessLinks.data?.url??"");
      const v2EbookReady=studentMaterials.some(item=>item.category==="ebook" && item.isReleased);
      const confirmed=Boolean(confirmation?.terms_acknowledged_at);
      const entries:MaterialEntry[]=[
        ...(isFirstEncounter&&inAccessPeriod&&!v2EbookReady?[{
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
  return <ProductPage title="Detalhes do encontro" description="Consulte sua inscrição, materiais e preferências.">
    <Link className={styles.backLink} href="/painel/encontro-online">← Meus Encontros Online</Link>
    <div className={styles.stack}>
      <section className={styles.encounterCard} key={order.id}>
        <header className={styles.eventHeader}>
          <Calendar schedule={schedule}/>
          <div className={styles.listInfo}>
            <span className={inAccessPeriod?styles.paidBadge:styles.neutralBadge}>{!schedule?"Data a confirmar":inAccessPeriod?"Inscrição confirmada":"Acesso encerrado"}</span>
            <h2 className={styles.productTitle}>{eventTitle(product)}{classes.get(order.id)?" · Turma "+String(classes.get(order.id)!.class_number).padStart(2,"0"):""}</h2>
            {inAccessPeriod&&(accessLink ? <a className={styles.primaryButton} href={accessLink.href} target="_blank" rel="noopener noreferrer">
              {accessLink.label} ↗
            </a> : <p className={styles.eventNotice}>O link de participação será disponibilizado aqui.</p>)}
          </div>
        </header>
        {!inAccessPeriod?<p className={styles.closedNote}>{schedule?"O período de acesso aos materiais deste encontro foi encerrado.":"A programação deste encontro ainda será confirmada pela organização."}</p>:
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
        </div>}
      </section>
    </div>
  </ProductPage>;
}
