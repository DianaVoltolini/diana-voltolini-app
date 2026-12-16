import type {Metadata} from "next";
import Link from "next/link";
import css from "../comercio-v2/commercial.module.css";
import styles from "./encounters.module.css";
import {encounterHours} from "@/lib/encounters/access";
import {ebookAccessDateLabel} from "@/lib/ebooks/access";
import {loadTowerEvents,loadTowerEventDetails,participantState,summarizeEncounterOrders,reminderDate,brasiliaDateTime,type EncounterOrder,type TowerEvent} from "@/lib/encounters/tower-data";

export const metadata:Metadata={title:"Encontro Online | Torre de Controle",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
const money=(cents:number,currency="BRL")=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:/^[A-Z]{3}$/.test(currency)?currency:"BRL"}).format(cents/100);
const date=(value:string)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short"}).format(new Date(value));
const civilDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split("-").reverse().join("/"):"Data a confirmar";
const label:Record<string,string>={paid:"Pago",pending:"Aguardando pagamento",cancelled:"Cancelado"};
const categories:Record<string,string>={ebook:"E-book",slides:"Apresentação",exercises:"Exercícios",worksheet:"Planilha",checklist:"Checklist",support:"Material complementar"};
const PAGE_SIZE=25;
const filters=[["todos","Todas"],["pagos","Pagas"],["pendentes","Aguardando pagamento"],["canceladas","Canceladas"],["lembretes","Atenção nos lembretes"]] as const;
type Filter=(typeof filters)[number][0];
function href(productId:string,filtro:Filter="todos",pagina=1){
 return "/torre/encontro-online?"+new URLSearchParams({turma:productId,filtro,pagina:String(pagina)}).toString()+"#inscricoes";
}
function feedbackDraft(order:EncounterOrder,event:TowerEvent){
 const subject="Sua experiência no encontro online";
 const destination="https://app.dianavoltolini.com.br/login?retorno="+encodeURIComponent("/painel#avaliacao");
 const body="Olá!\n\nGostaria de conhecer sua experiência com "+event.name+". Caso já tenha acompanhado o encontro ou consultado os materiais, sua avaliação será muito bem-vinda.\n\nAvalie pela Área do Cliente: "+destination+"\n\nObrigada!\nDiana Voltolini";
 const [local,domain]=order.customer_email!.split("@");
 return "mailto:"+encodeURIComponent(local)+"@"+encodeURIComponent(domain)+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
}

function ManagementLinks({event}:{event?:TowerEvent}){
 return <div className={styles.actions}>
  <Link href={event?"/torre/comercio-v2/produtos/novo?editar="+encodeURIComponent(event.catalog.id)+"#links-encontros":"/torre/comercio-v2/produtos?tipo=online_event"} className={css.secondary}>Agenda e links</Link>
  <Link href="/torre/comercio-v2/produtos" className={css.secondary}>Produtos e materiais</Link>
  <Link href="/torre/comercio-v2/ofertas" className={css.secondary}>Ofertas e preços</Link>
  <Link href="/torre/comercio-v2/paginas" className={css.secondary}>Páginas de vendas</Link>
  <Link href="/torre/financeiro" className={css.secondary}>Financeiro</Link>
 </div>;
}
const attentionReminder=(value:string)=>["Falha no envio","Envio sem conclusão","Sem envio registrado"].includes(value);
function Metric({title,value,detail}:{title:string;value:string|number;detail:string}){
 return <article className={styles.metric}><span>{title}</span><strong>{value}</strong><small>{detail}</small></article>;
}

export default async function EncontroOnlineTorre({searchParams}:{searchParams:Promise<{turma?:string;filtro?:string;pagina?:string}>}){
 const query=await searchParams;
 const result=await loadTowerEvents();
 const event=result?.events.find(e=>e.id===query.turma)??result?.events.find(e=>e.turma?.is_open)??result?.events[0];
 if(!event)return <main className={css.page}><header className={css.header}><div><h1 className={css.title}>Encontro Online</h1><p className={css.subtitle}>Acompanhe suas turmas e inscrições.</p></div></header>
  {result===null?<p role="alert" className={css.error}>Não foi possível consultar o catálogo de encontros. Tente novamente.</p>:<section className={styles.panel}><h2>Nenhuma turma vinculada à venda</h2><p>Cadastre ou vincule um produto do tipo Encontro online na área comercial.</p></section>}
  <ManagementLinks/>
 </main>;
 const data=await loadTowerEventDetails(event);
 const now=new Date();const clock=brasiliaDateTime(now);const schedule=event.schedule;
 const accessDays=event.turma&&(event.turma.class_number>1||!event.turma.is_open)?event.turma.access_days:event.catalog.access_days;
 const currentFilter=filters.find(([value])=>value===query.filtro)?.[0]??"todos";
 const metrics=data.orders===null?null:summarizeEncounterOrders(data.orders,now);
 const participants=(data.orders??[]).map(order=>({order,state:participantState(order,event,data.confirmations,data.dispatches,data.reviews,now)}));
 const paid=participants.filter(p=>p.state.paid);
 const acknowledged=data.confirmations===null?null:paid.filter(p=>p.state.acknowledged).length;
 const optIn=data.confirmations===null?null:paid.filter(p=>p.state.optIn).length;
 const remindersAvailable=Boolean(schedule)&&data.confirmations!==null&&data.dispatches!==null;
 const reminderCounts=remindersAvailable?{sent:paid.filter(p=>p.state.reminder==="Enviado").length,attention:paid.filter(p=>attentionReminder(p.state.reminder)).length}:null;
 const score=data.reviews?.length?new Intl.NumberFormat("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1}).format(data.reviews.reduce((sum,r)=>sum+r.rating,0)/data.reviews.length):null;
 const availableMaterials=data.materials?.filter(m=>m.status==="ready").length??null;
 const scheduledMaterials=data.materials?.filter(m=>m.status==="scheduled").length??null;
 const materialAttention=data.materials?.filter(m=>m.status==="attention").length??null;
 const filtered=participants.filter(({order,state})=>currentFilter==="todos"||currentFilter==="pagos"&&state.paid||currentFilter==="pendentes"&&order.status==="pending"||currentFilter==="canceladas"&&order.status==="cancelled"||currentFilter==="lembretes"&&attentionReminder(state.reminder));
 const pages=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
 const requestedPage=Number(query.pagina);
 const page=Number.isSafeInteger(requestedPage)&&requestedPage>0?Math.min(requestedPage,pages):1;
 const visible=filtered.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE);
 const hasErrors=data.orders===null||data.confirmations===null||data.dispatches===null||data.reviews===null||data.materials===null||data.meeting==="unknown"||result?.scheduleError;
 return <main className={css.page}>
  <header className={css.header}><div><h1 className={css.title}>Encontro Online</h1><p className={css.subtitle}>Inscrições, materiais e comunicações de cada turma.</p></div><Link className={css.secondary} href={"/torre/comercio-v2/produtos/novo?editar="+encodeURIComponent(event.catalog.id)+"#turmas"}>Gerenciar turmas</Link></header>
  <form className={styles.selector} method="get">
   <label htmlFor="turma">Selecione a turma</label>
   <div><select id="turma" name="turma" defaultValue={event.id}>{result!.events.map(e=><option key={e.id} value={e.id}>{e.schedule?civilDate(e.schedule.event_date)+" — ":""}{e.name}</option>)}</select>
   <button className={css.button} type="submit">Ver turma</button></div>
  </form>
  {query.turma&&query.turma!==event.id&&<p role="status" className={styles.notice}>Turma não localizada. Exibindo uma turma disponível.</p>}
  {hasErrors&&<p role="alert" className={css.error}>Alguns dados não puderam ser consultados. Indicadores indisponíveis são exibidos com “—”; não são considerados zero.</p>}
  {Boolean(result?.missingProducts)&&<p role="alert" className={styles.notice}>Há vínculos comerciais sem produto de venda correspondente. Revise os cadastros.</p>}
  <section className={styles.hero} aria-label="Turma selecionada">
   {schedule&&<div className={styles.calendar}><span>{new Intl.DateTimeFormat("pt-BR",{month:"short",timeZone:"America/Sao_Paulo"}).format(new Date(schedule.event_date+"T12:00:00Z"))}</span><strong>{schedule.event_date.slice(8)}</strong><span>{schedule.event_date.slice(0,4)}</span></div>}
   <div className={styles.heroInfo}><span className={styles.code}>{event.code}</span><h2>{event.name}</h2>
    <p>{schedule?<>{civilDate(schedule.event_date)} · {encounterHours(schedule)} · Horário de Brasília</>:"Data e horário a confirmar"}</p>
    <div className={styles.tags}><span className={event.active&&event.checkout_enabled?styles.good:styles.neutral}>{event.turma&&!event.turma.is_open?"Inscrições encerradas":event.active&&event.checkout_enabled?"Inscrições abertas no cadastro":"Checkout desabilitado no cadastro"}</span>
    <span className={data.meeting==="configured"?styles.good:styles.warn}>{data.meeting==="configured"?"Link de participação cadastrado":data.meeting==="unknown"?"Link indisponível para consulta":"Link de participação pendente"}</span>
    <span className={styles.neutral}>{accessDays===0?"Acesso sem expiração":accessDays!==null?accessDays+" dias a partir do encontro":"Prazo conforme pedido"}</span></div>
   </div>
  </section>
  {(!schedule||data.meeting==="missing"||Boolean(materialAttention)||Boolean(metrics?.unlinked)||Boolean(metrics?.inconsistent))&&<section className={styles.notice} aria-label="Pontos de atenção"><strong>Pontos de atenção</strong><ul>
   {!schedule&&<li>Cadastre a data e o horário da turma.</li>}{data.meeting==="missing"&&<li>Confira o link de participação.</li>}{Boolean(materialAttention)&&<li>{materialAttention} material(is) com cadastro ou liberação a verificar.</li>}{Boolean(metrics?.unlinked)&&<li>{metrics!.unlinked} inscrição(ões) paga(s) sem conta vinculada.</li>}{Boolean(metrics?.inconsistent)&&<li>{metrics!.inconsistent} pedido(s) marcado(s) como pago sem data válida de pagamento. Confira o Financeiro.</li>}
  </ul><ManagementLinks event={event}/></section>}
  <section className={styles.metrics} aria-label="Resumo da turma">
   <Metric title="Inscrições pagas" value={metrics?.paid??"—"} detail="Pagamento confirmado"/>
   <Metric title="Aguardando pagamento" value={metrics?.pending??"—"} detail={metrics?metrics.cancelled+" cancelada(s)":"Consulta indisponível"}/>
   <Metric title="Receita confirmada" value={metrics?money(metrics.paidAmount):"—"} detail={metrics?.otherCurrencies?"Somente valores em BRL":"Valor dos pedidos pagos em BRL"}/>
   <Metric title="Ciência registrada" value={acknowledged===null?"—":acknowledged+" / "+paid.length} detail="Não registra presença efetiva"/>
  </section>
  <div className={styles.twoColumns}>
   <section className={styles.panel} aria-labelledby="materiais-title">
    <header className={styles.panelHeader}><div><h2 id="materiais-title">Materiais do encontro</h2><p>{data.materials===null?"Consulta indisponível":data.materials.length+" materiais cadastrados"}</p></div><Link href={"/torre/comercio-v2/produtos/novo?editar="+encodeURIComponent(event.catalog.id)+"#materiais-selecionados"} className={css.link}>Gerenciar materiais →</Link></header>
    {data.materials!==null&&<div className={styles.tags}><span className={styles.good}>{availableMaterials} liberado(s) conforme compra</span><span className={styles.neutral}>{scheduledMaterials} programado(s)</span>{Boolean(materialAttention)&&<span className={styles.warn}>{materialAttention} a verificar</span>}</div>}
    {data.materials===null?<p className={css.note}>Não foi possível verificar o vínculo e a programação.</p>:<ul className={styles.materials}>{data.materials.map(m=><li key={m.id}><div><strong>{m.title}</strong><small>{categories[m.category]??m.category} · {m.detail}</small></div><span className={m.status==="ready"?styles.good:m.status==="scheduled"?styles.neutral:styles.warn}>{m.status==="attention"?"Verificar":m.status==="scheduled"&&m.release?civilDate(m.release):m.release?"Liberado desde "+civilDate(m.release):"Após pagamento"}</span></li>)}{!data.materials.length&&<li>Nenhum material cadastrado para esta turma.</li>}</ul>}
    <p className={css.note}>Situação da programação e do cadastro; não comprova download, existência física do arquivo ou acesso individual.</p>
   </section>
   <div className={styles.stack}>
    <section className={styles.panel} aria-labelledby="lembretes-title">
     <header className={styles.panelHeader}><div><h2 id="lembretes-title">Lembretes</h2><p>{schedule?"Envio previsto em "+civilDate(reminderDate(schedule))+", às 8h (Brasília).":"Cadastre a agenda para definir o lembrete."}</p></div></header>
     <div className={styles.statList}>
      <div><span>Solicitaram lembrete</span><strong>{optIn??"—"}</strong></div>
      <div><span>Envios registrados</span><strong>{reminderCounts?.sent??"—"}</strong></div>
      <div><span>Envios a verificar</span><strong className={reminderCounts?.attention?styles.dangerText:undefined}>{reminderCounts?.attention??"—"}</strong></div>
     </div>
     {Boolean(reminderCounts?.attention)&&<Link href={href(event.id,"lembretes")} className={css.secondary}>Ver inscrições com atenção</Link>}
     <p className={css.note}>Somente inscrições pagas com confirmação e autorização. “Enviado” significa aceito pelo serviço de e-mail, não leitura. Nenhum reenvio automático nesta tela.</p>
    </section>
    <section className={styles.panel} aria-labelledby="avaliacoes-title">
     <header className={styles.panelHeader}><div><h2 id="avaliacoes-title">Avaliações de clientes</h2><p>Recebidas na Área do Cliente para esta turma.</p></div></header>
     <div className={styles.statList}><div><span>Avaliações recebidas</span><strong>{data.reviews?.length??"—"}</strong></div><div><span>Nota média</span><strong>{score!==null?"★ "+score+" / 5":"—"}</strong></div></div>
     <Link href="/torre/avaliacoes" className={css.secondary}>Gerenciar avaliações e depoimentos</Link>
     <p className={css.note}>{schedule&&(clock.date>schedule.event_date||clock.date===schedule.event_date&&clock.time>=schedule.ends_at.slice(0,5))?"Abra o convite manual nas inscrições pagas ainda sem avaliação.":"O convite manual fica disponível após o término do encontro."} A divulgação continua dependendo de autorização e aprovação na Torre.</p>
    </section>
   </div>
  </div>
  <section className={styles.panel} id="inscricoes" aria-labelledby="inscricoes-title">
   <header className={styles.panelHeader}><div><h2 id="inscricoes-title">Inscrições</h2><p>Compras, ciência das condições, lembretes e avaliações.</p></div><Link href="/torre/financeiro" className={css.link}>Abrir Financeiro →</Link></header>
   <nav className={styles.filters} aria-label="Filtrar inscrições">{filters.map(([value,title])=><Link key={value} href={href(event.id,value)} aria-current={value===currentFilter?"page":undefined} className={value===currentFilter?styles.activeFilter:css.secondary}>{title}</Link>)}</nav>
   {data.orders===null?<p role="alert" className={css.error}>Não foi possível consultar as inscrições.</p>:<>
    <p className={css.note}>{filtered.length} inscrição(ões) neste filtro · página {page} de {pages}.</p>
    <div className={styles.orders}>{visible.map(({order,state})=><article className={styles.order} key={order.id}>
     <div className={styles.orderIdentity}><strong>{order.customer_name??"Nome não informado"}</strong><small>{order.customer_email??"E-mail não informado"}</small><small>{date(order.created_at)} · {order.id.slice(0,8)}</small>
      {state.attendee&&<small>Participante: {state.attendee}</small>}
      {order.user_id&&<Link href={"/torre/clientes/"+encodeURIComponent(order.user_id)} className={css.link}>Ver cliente →</Link>}
     </div>
     <div className={styles.orderField}><span>Pagamento</span><strong>{money(order.amount_cents,order.currency)}</strong><span className={state.paid?styles.good:order.status==="paid"?styles.warn:styles.neutral}>{order.status==="paid"&&!state.paid?"Verificar pagamento":label[order.status]??order.status}</span>
      {state.access?.until&&<small>Acesso até {ebookAccessDateLabel(state.access.until)}</small>}
      {state.paid&&!order.user_id&&<span className={styles.warn}>Cadastro não vinculado</span>}
     </div>
     <div className={styles.orderField}><span>Ciência e lembrete</span><strong>{!state.paid?"Não se aplica":data.confirmations===null?"Indisponível":state.acknowledged?"Ciência registrada":"Ciência pendente"}</strong><span className={attentionReminder(state.reminder)?styles.warn:state.reminder==="Enviado"?styles.good:styles.neutral}>{state.reminder}</span>{state.sentAt&&<small>{date(state.sentAt)}</small>}</div>
     <div className={styles.orderField}><span>Avaliação</span><strong>{!state.paid?"Não se aplica":data.reviews===null?"Indisponível":state.review?"★ "+state.review.rating+" / 5":"Não registrada"}</strong>{state.canInvite&&<a className={css.link} href={feedbackDraft(order,event)}>Abrir convite por e-mail →</a>}</div>
    </article>)}{!visible.length&&<p className={css.note}>Nenhuma inscrição encontrada neste filtro.</p>}</div>
    {pages>1&&<nav className={styles.pagination} aria-label="Páginas de inscrições">{page>1&&<Link href={href(event.id,currentFilter,page-1)} className={css.secondary}>Anterior</Link>}<span>Página {page} de {pages}</span>{page<pages&&<Link href={href(event.id,currentFilter,page+1)} className={css.secondary}>Próxima</Link>}</nav>}
    <p className={css.note}>Ciência registrada não comprova presença. O convite abre um rascunho de e-mail; nenhum envio ou histórico de convite é criado automaticamente.</p>
   </>}
  </section>
  <section className={styles.panel}><h2>Gestão da turma</h2><ManagementLinks event={event}/></section>
 </main>;
}
