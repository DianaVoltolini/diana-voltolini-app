import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {saveFiscalAnalysisQuoteDraft} from "../actions";
import {sendFiscalAnalysisQuote} from "../send-quote-action";
import {updateFiscalServiceStatus,uploadFiscalAdminFile,sendFiscalAdminMessage} from "../service-actions";
import {fiscalQuoteTokenReady,quoteUrl,whatsappQuoteUrl} from "@/lib/fiscal/analysis-quote-links";
import {fiscalRequestLabel,fiscalEventLabel} from "@/lib/fiscal/analysis-torre-labels";
import {fiscalAnalysisStage} from "@/lib/fiscal/analysis-operational-stage";
import FiscalAnalysisReport from "@/components/fiscal-analysis-report";
import ReportEditor from "./ReportEditor";
import {publishFiscalReport} from "../report-actions";
import TorreQuoteInline from "./TorreQuoteInline";
import css from "../../comercio-v2/commercial.module.css";
import ui from "../fiscal-operational.module.css";

export const metadata:Metadata={title:"Solicitação de Análise Fiscal | Torre"};
export const dynamic="force-dynamic";
type Props={params:Promise<{id:string}>;searchParams:Promise<{salvo?:string;erro?:string;email?:string;mensagem?:string;arquivo?:string;situacao?:string;revisao?:string;relatorio?:string}>};
type Request={id:string;protocol:string|null;customer_name:string;customer_email:string;customer_phone:string;preferred_contact:string;question:string;status:string;paid_at:string|null;created_at:string};
type Quote={id:string;version:number;status:string;email_sent_at:string|null;amount_cents:number;scope:string;order_id:string|null;notes:string|null;delivery_business_days:number;valid_until:string;created_at:string};
type Attachment={id:string;original_filename:string;size_bytes:number;created_at:string;visible_to_client:boolean;uploaded_by_role:string;media_type:string};
type Event={id:string;event_type:string;created_at:string};
type Message={id:string;sender_role:string;body:string;created_at:string};
type Review={id:string;reviewer_name:string|null;rating:number;comment:string;allow_publication:boolean;allow_name_publication:boolean;created_at:string};
const date=(value:string)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}).format(new Date(value));
const errors:Record<string,string>={
 validacao:"Confira os dados e informe um valor positivo.",situacao:"A situação atual não permite esta operação.",
 proposta_ativa:"Já existe Proposta ativa.",consulta_orcamentos:"Não foi possível consultar versões.",
 salvar:"Não foi possível salvar a Proposta.",atualizar_situacao:"Não foi possível atualizar a situação.",
 conflito:"Outra atualização foi realizada. Atualize a página.",solicitacao:"Solicitação não encontrada.",
 envio_bloqueado:"Envio de e-mail suspenso.",envio_em_andamento:"Esta Proposta já foi enviada ou está sendo enviada.",
 smtp:"Não foi possível enviar o e-mail.",conferencia_envio:"Confira o envio antes de tentar novamente.",
 pdf:"Não foi possível gerar PDF.",prazo:"Validade encerrada.",email:"Confira o e-mail do cliente.",
 nao_encontrado:"Proposta não encontrada.",mensagem:"Confira a mensagem.",salvar_mensagem:"Falha ao salvar mensagem.",
 arquivo:"Selecione um documento de até 15 MB.",tipo:"Envie PDF, Word, JPG ou PNG.",
 storage:"Não foi possível armazenar o arquivo.",salvar_arquivo:"Não foi possível registrar o arquivo.",
 transicao:"Esta mudança de situação não é permitida.",
 entrega_obrigatoria:"Antes de concluir, disponibilize um PDF ou Word ao cliente.",
 conferencia_entrega:"Não foi possível conferir o documento da entrega.",
 relatorio_validacao:"Confira título e conteúdo.",relatorio_salvar:"Não foi possível salvar. Atualize a página e confira se o atendimento está ativo.",relatorio_enviar:"Não foi possível enviar a versão salva. Atualize a página.",
 revisao_bloqueada:"A Proposta já tem pedido ou cobrança, ou não permite revisão."
};
const deliveryMime=["application/pdf","application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
const stages=["Recebida","Proposta enviada","Aprovada","Pagamento","Entrega"];
export default async function FiscalAnalysisDetail({params,searchParams}:Props){
 await requireAdmin();
 const {id}=await params;
 const query=await searchParams;
 if(!/^[a-f\d-]{36}$/i.test(id))notFound();
 const db=getSupabaseAdmin();
 const [req,quotes,files,history,messages,feedback]=await Promise.all([
  db.from("fiscal_analysis_requests").select("id,protocol,customer_name,customer_email,customer_phone,preferred_contact,question,status,paid_at,created_at").eq("id",id).maybeSingle(),
  db.from("fiscal_analysis_quotes").select("id,version,status,email_sent_at,amount_cents,scope,notes,delivery_business_days,valid_until,created_at,order_id").eq("request_id",id).order("version",{ascending:false}).limit(30),
  db.from("fiscal_analysis_attachments").select("id,original_filename,size_bytes,created_at,visible_to_client,uploaded_by_role,media_type").eq("request_id",id).order("created_at",{ascending:false}).limit(100),
  db.from("fiscal_analysis_events").select("id,event_type,created_at").eq("request_id",id).order("created_at",{ascending:false}).limit(50),
  db.from("fiscal_analysis_messages").select("id,sender_role,body,created_at").eq("request_id",id).order("created_at",{ascending:true}).limit(100),
  db.from("fiscal_analysis_feedback").select("id,reviewer_name,rating,comment,allow_publication,allow_name_publication,created_at").eq("request_id",id).maybeSingle()
 ]);
 if(!req.data)notFound();
 const request=req.data as Request;
 const {data:report,error:reportError}=await db.from("fiscal_analysis_reports").select("title,body,updated_at,published_at").eq("request_id",id).maybeSingle();
 const {data:initialInfo,error:initialInfoError}=await db.from("fiscal_analysis_complementary").select("city,uf,tax_regime,details,created_at").eq("request_id",id).maybeSingle();
 const quoteList=(quotes.data??[]) as Quote[];
 const latest=quoteList[0]??null;
 const deliveryReady=Boolean(!files.error&&(files.data as Attachment[]|null)?.some(f=>f.uploaded_by_role==="admin"&&f.visible_to_client&&deliveryMime.includes(f.media_type)));
 const stage=fiscalAnalysisStage({requestStatus:request.status,paidAt:request.paid_at,latestQuote:latest,orderStatus:null,deliveryReady});
 const canDraft=["received","awaiting_details","quoting"].includes(request.status)&&!quoteList.some(q=>["sent","accepted"].includes(q.status));
 const draft=latest?.status==="draft"?latest:null;
 const canSend=Boolean(draft&&process.env.FISCAL_ANALYSIS_QUOTE_EMAIL_ENABLED!=="0"&&fiscalQuoteTokenReady()&&process.env.SMTP_HOST&&process.env.SMTP_USER&&process.env.SMTP_PASS);
 const showDraft=stage.key==="received"||stage.key==="draft";
 const whatsapp=stage.key==="sent"&&latest?.status==="sent"&&latest.email_sent_at&&request.preferred_contact==="whatsapp"?whatsappQuoteUrl(request.customer_phone,request.customer_name,request.protocol??request.id.slice(0,8),quoteUrl(latest.id,latest.version)):null;
 const initialPending=Boolean(request.paid_at&&!deliveryReady&&["paid","in_progress","awaiting_client"].includes(request.status)&&!initialInfo);
 const showDelivery=!initialPending&&!initialInfoError&&["paid","delivery"].includes(stage.key);
 const canComplete=stage.key==="delivery"&&["in_progress","awaiting_client"].includes(request.status);
 return <main className={css.page}>
  <header className={css.header}>
   <div><p className={css.eyebrow}>TORRE DE CONTROLE · ANÁLISES FISCAIS</p>
    <h1 className={css.title}>Solicitação {request.protocol??request.id.slice(0,8)}</h1>
    <p className={css.subtitle}>{request.customer_name} · {request.customer_email}</p>
   </div><Link href="/torre/analises-fiscais" className={css.secondary}>Voltar às solicitações</Link>
  </header>
  {query.email==="aceito"&&<p className={css.message} role="status">Proposta encaminhada ao servidor de e-mail.</p>}
  {(query.arquivo==="1"||query.situacao==="1"||query.mensagem==="1")&&<p className={css.message} role="status">Etapa atualizada.</p>}
  {query.revisao==="1"&&<p className={css.message} role="status">Nova versão preparada. Confira e envie ao cliente.</p>}
  {query.salvo==="1"&&<p className={css.message} role="status">Rascunho salvo; ainda não enviado.</p>}
  {query.erro&&<p className={css.error} role="alert">{errors[query.erro]??"Não foi possível concluir."}</p>}
  <section className={ui.stage} aria-label="Próxima etapa da análise">
   <div className={ui.stageHeader}>
    <div><p className={ui.stageKicker}>Situação atual</p><h2 className={ui.stageTitle}>{initialPending?"Aguardando informações complementares":stage.title}</h2></div>
    <span className={ui.stageBadge}>{fiscalRequestLabel(request.status)}</span>
   </div>
   <div className={ui.progress} aria-label="Etapas do serviço">
    {stages.map((label,index)=><div key={label} className={ui.progressItem}>
     <div className={ui.progressBar+" "+(stage.step>=index?ui.progressDone:"")}/>
     <span>{label}</span>
    </div>)}
   </div>
   <div className={ui.next}>
    <p className={ui.nextLabel}>PRÓXIMA ETAPA</p>
    <h3 className={ui.nextTitle}>{initialPending?"Aguardar formulário do cliente":stage.next}</h3>
    <p className={ui.nextText}>{initialPending?"O formulário está disponível na Área do Cliente após o pagamento.":stage.description}</p>
    {initialInfoError&&<p className={css.error}>Não foi possível consultar as informações complementares.</p>}
    {initialInfo&&<div className={css.form}><h3>Informações recebidas do cliente</h3><p><strong>Cidade/UF:</strong> {initialInfo.city}/{initialInfo.uf} · <strong>Regime:</strong> {initialInfo.tax_regime}</p><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{initialInfo.details}</p></div>}

    {showDraft&&canDraft&&<div id="preparar-proposta" className={css.form}>
     <form action={saveFiscalAnalysisQuoteDraft} className={css.form}>
      <input type="hidden" name="request_id" value={request.id}/>
      <label>Escopo da análise<textarea name="scope" minLength={10} maxLength={10000} rows={5} required defaultValue={draft?.scope??""}/></label>
      <div className={css.formRowTriple}>
       <label>Valor (R$)<input name="amount" inputMode="decimal" required defaultValue={draft?String(draft.amount_cents/100).replace(".",","):""}/></label>
       <label>Prazo (dias úteis)<input name="delivery_business_days" type="number" min="1" max="90" required defaultValue={draft?.delivery_business_days??2}/></label>
       <p className={css.note}>Validade: 72 horas após o envio</p>
      </div>
      <label>Observações<textarea name="notes" rows={3} maxLength={3000} defaultValue={draft?.notes??""}/></label>
      <div className={css.actions}><button className={css.button} type="submit">Salvar rascunho</button><span className={css.note}>Salvar não envia e-mail.</span></div>
     </form>
     {draft&&canSend&&<form action={sendFiscalAnalysisQuote} className={css.actions}>
      <input type="hidden" name="request_id" value={request.id}/>
      <input type="hidden" name="quote_id" value={draft.id}/>
      <button className={css.button} type="submit">Enviar Proposta por e-mail</button>
      <span className={css.note}>Envia o rascunho salvo com PDF e CTA para o checkout.</span>
     </form>}
     {draft&&!canSend&&<p className={css.error}>Envio indisponível: confira a configuração de e-mail na Torre.</p>}
    </div>}
    {stage.key==="sent"&&<p className={css.note}>A versão enviada pode ser consultada e, se ainda não houver pedido, revisada em “Propostas e versões” abaixo.</p>}
    {whatsapp&&<a className={css.secondary} href={whatsapp} target="_blank" rel="noopener noreferrer">Enviar WhatsApp ao cliente</a>}
    {stage.key==="expired"&&<p className={css.note}>Oportunidade encerrada comercialmente por vencimento, sem cancelar ou apagar o cadastro. O futuro contato comercial está registrado na Auditoria.</p>}
    {stage.key==="approved"&&<p className={css.note}>Consulte a cobrança existente no Bling e aguarde a conciliação. A aprovação não autoriza entrega antes do pagamento.</p>}
    {query.relatorio==="salvo"&&<p className={css.message}>Rascunho salvo. Confira a prévia antes de enviar.</p>}
    {query.relatorio==="enviado"&&<p className={css.message}>Análise disponibilizada ao cliente.</p>}
    {query.relatorio==="revisado"&&<p className={css.message}>Entrega revisada. A versão atualizada está disponível ao cliente.</p>}
    {report?.published_at&&request.paid_at&&request.status==="completed"&&<details className={ui.support}><summary>Editar entrega publicada</summary><ReportEditor key={report.updated_at} id={id} title={report.title} body={report.body} version={report.updated_at} revision/></details>}
    {reportError&&<p className={css.error}>Não foi possível consultar o relatório.</p>}
    {showDelivery&&initialInfo&&!reportError&&!report?.published_at&&<div className={css.form}><h3>Elaborar análise fiscal</h3><ReportEditor key={report?.updated_at??"new"} id={id} title={report?.title??"Análise Fiscal Individual"} body={report?.body??""} version={report?.updated_at??""}/></div>}
    {report&&<div className={css.form}><h3>{report.published_at?"Análise enviada":"Prévia da versão salva"}</h3>{request.paid_at&&["paid","in_progress","awaiting_client","completed"].includes(request.status)&&<div className={css.actions}><a className={css.secondary} href={"/api/fiscal-analysis/reports/"+id+"?admin=1"}>{report.published_at?"Baixar relatório em PDF":"Baixar prévia em PDF"}</a></div>}<FiscalAnalysisReport title={report.title} body={report.body} protocol={request.protocol??id.slice(0,8)} publishedAt={report.published_at}/>{showDelivery&&!report.published_at&&<form action={publishFiscalReport} className={css.actions}><input type="hidden" name="request_id" value={id}/><input type="hidden" name="version" value={report.updated_at}/><button className={css.button} type="submit">Enviar versão salva e concluir análise</button></form>}</div>}
    {showDelivery&&<div className={css.form}>
     <form action={uploadFiscalAdminFile} className={css.form} encType="multipart/form-data">
      <input type="hidden" name="request_id" value={request.id}/>
      <label>Documento complementar ou entrega em PDF/Word<input type="file" name="document" accept=".pdf,.docx" required/></label>
      <input type="hidden" name="visible_to_client" value="yes"/>
      <p className={css.note}>Até 15 MB. O documento será disponibilizado ao cliente. Nenhuma cobrança é gerada.</p>
      <div className={css.actions}><button className={css.button} type="submit">{deliveryReady?"Adicionar documento de entrega":"Disponibilizar arquivo"}</button></div>
     </form>
     {deliveryReady&&<p className={css.message}>Documento final já disponível ao cliente.</p>}
     {request.status==="paid"&&<form action={updateFiscalServiceStatus} className={css.actions}>
      <input type="hidden" name="request_id" value={request.id}/>
      <input type="hidden" name="status" value="in_progress"/>
      <button className={css.secondary} type="submit">Iniciar execução da análise</button>
     </form>}
     {canComplete&&<form action={updateFiscalServiceStatus} className={css.actions}>
      <input type="hidden" name="request_id" value={request.id}/>
      <input type="hidden" name="status" value="completed"/>
      <button className={css.button} type="submit">Concluir serviço</button>
     </form>}
    </div>}
   </div>
  </section>

  <details className={ui.support}><summary>Dados da solicitação e dúvida apresentada</summary>
   <div><p><strong>Cliente:</strong> {request.customer_name}</p><p><strong>E-mail:</strong> {request.customer_email}</p>
    <p><strong>WhatsApp:</strong> {request.customer_phone}</p><p><strong>Recebida em:</strong> {date(request.created_at)}</p>
    <h3>Dúvida apresentada</h3><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{request.question}</p>
   </div>
  </details>
  <details className={ui.support}><summary>Propostas e versões ({quoteList.length})</summary>
   <div>{quotes.error?<p className={css.error}>Não foi possível consultar Propostas.</p>:
    !quoteList.length?<p className={css.note}>Nenhuma Proposta preparada.</p>:
    <TorreQuoteInline quotes={quoteList} requestId={request.id} requestStatus={request.status} requestPaid={Boolean(request.paid_at)}/>}
   </div>
  </details>
  <details className={ui.support}><summary>Documentos ({files.data?.length??0})</summary>
   <div>{files.error?<p className={css.error}>Não foi possível consultar documentos.</p>:
    !files.data?.length?<p className={css.note}>Nenhum documento anexado.</p>:
    <ul>{(files.data as Attachment[]).map(file=><li key={file.id}>
     <a className={css.link} href={"/api/fiscal-analysis/files/"+file.id+"?admin=1"}>{file.original_filename}</a>
     {" · "}{file.visible_to_client?"Visível ao cliente":"Uso interno"}
    </li>)}</ul>}</div>
  </details>
  <details className={ui.support}><summary>Atendimento individual — mensagens existentes</summary>
   <div>
    {messages.error?<p className={css.error}>Não foi possível consultar as mensagens.</p>:
     !messages.data?.length?<p className={css.note}>Nenhuma mensagem registrada.</p>:
     <ul>{(messages.data as Message[]).map(message=><li key={message.id}>
      <strong>{message.sender_role==="admin"?"Administração":"Cliente"} · {date(message.created_at)}</strong>
      <p style={{whiteSpace:"pre-wrap"}}>{message.body}</p>
     </li>)}</ul>}
    {request.paid_at&&["paid","in_progress","awaiting_client"].includes(request.status)&&
     <div className={css.actions}>
      {["paid","in_progress"].includes(request.status)&&<form action={updateFiscalServiceStatus}>
       <input type="hidden" name="request_id" value={request.id}/>
       <input type="hidden" name="status" value="awaiting_client"/>
       <button className={css.secondary} type="submit">Aguardar informações do cliente</button>
      </form>}
      {request.status==="awaiting_client"&&<form action={updateFiscalServiceStatus}>
       <input type="hidden" name="request_id" value={request.id}/>
       <input type="hidden" name="status" value="in_progress"/>
       <button className={css.secondary} type="submit">Retomar análise</button>
      </form>}
     </div>}
    {request.paid_at&&["paid","in_progress","awaiting_client"].includes(request.status)&&
     <form action={sendFiscalAdminMessage} className={css.form}>
      <input type="hidden" name="request_id" value={request.id}/>
      <label>Mensagem ao cliente<textarea name="body" rows={3} maxLength={10000} required/></label>
      <div className={css.actions}><button type="submit" className={css.button}>Enviar mensagem</button></div>
     </form>}
    <p className={css.note}>Recursos já existentes, mantidos para consulta. O aprimoramento do atendimento individual ficará para outra etapa.</p>
   </div>
  </details>
  {request.status==="completed"&&<details className={ui.support}>
   <summary>Avaliação do cliente</summary>
   <div>{feedback.error?<p className={css.error}>Não foi possível consultar a avaliação.</p>:
    !feedback.data?<p className={css.note}>O cliente ainda não avaliou o atendimento.</p>:
    <div>
     <p><strong>Nome informado:</strong> {(feedback.data as Review).reviewer_name??"Não informado (avaliação anterior)"}</p>
     <p><strong>Nota:</strong> {(feedback.data as Review).rating} de 5 · <strong>Recebida:</strong> {date((feedback.data as Review).created_at)}</p>
     <p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{(feedback.data as Review).comment}</p>
     <p className={css.note}>{(feedback.data as Review).allow_publication?
       (feedback.data as Review).allow_name_publication?"Divulgação autorizada com identificação.":"Divulgação autorizada sem identificação.":
       "Avaliação privada, sem autorização de divulgação."}</p>
     <p className={css.note}>A autorização não representa publicação automática. Qualquer uso externo exige seleção e revisão editorial.</p>
    </div>}
   </div>
  </details>}
  <details className={ui.support}><summary>Histórico da solicitação</summary>
   <div>{history.error?<p className={css.error}>Histórico indisponível.</p>:
    !history.data?.length?<p className={css.note}>Nenhum evento registrado.</p>:
    <ul>{(history.data as Event[]).map(event=><li key={event.id}>
     {date(event.created_at)} · {fiscalEventLabel(event.event_type)}
    </li>)}</ul>}</div>
  </details>
 </main>;
}
