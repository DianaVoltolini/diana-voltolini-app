import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {getFiscalClientRequest} from "@/lib/fiscal/analysis-service";
import {sendFiscalClientMessage,uploadFiscalClientFile} from "@/app/torre/analises-fiscais/service-actions";
import {submitFiscalAnalysisFeedback} from "../feedback-action";
import {FiscalContractScope} from "../FiscalContractScope";
import {submitFiscalComplementary} from "../complementary-action";
import {FISCAL_UFS,FISCAL_REGIMES} from "@/lib/fiscal/analysis-complementary";
import FiscalAnalysisReport from "@/components/fiscal-analysis-report";
import styles from "./service.module.css";

export const metadata:Metadata={title:"Análise Fiscal Individual | Diana Voltolini",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
const statusLabel:Record<string,string>={paid:"Pagamento confirmado",in_progress:"Em análise",awaiting_client:"Informações complementares",completed:"Concluída",cancelled:"Cancelada"};
const date=(value:string)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}).format(new Date(value));
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
const steps=["Contratação","Pagamento","Análise","Informações complementares","Entrega","Avaliação"];
const deliveryTypes=["application/pdf","application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
type Props={params:Promise<{id:string}>;searchParams:Promise<{erro?:string;mensagem?:string;arquivo?:string;avaliacao?:string;complemento?:string}>};
type Attachment={id:string;original_filename:string;size_bytes:number;created_at:string;uploaded_by_role:string;media_type:string};
type Message={id:string;sender_role:string;body:string;created_at:string};
type Review={rating:number;comment:string;allow_publication:boolean;created_at:string};
export default async function FiscalClientService({params,searchParams}:Props){
 const {id}=await params,{erro,mensagem,arquivo,avaliacao,complemento}=await searchParams;
 const found=await getFiscalClientRequest(id);
 if(!found)notFound();
 const db=getSupabaseAdmin();
 const [{data:messages,error:messageError},{data:files,error:fileError},{data:quotes,error:quoteError},{data:feedback,error:feedbackError}]=await Promise.all([
  db.from("fiscal_analysis_messages").select("id,sender_role,body,created_at").eq("request_id",id).eq("visible_to_client",true).order("created_at",{ascending:true}).limit(200),
  db.from("fiscal_analysis_attachments").select("id,original_filename,size_bytes,created_at,uploaded_by_role,media_type").eq("request_id",id).eq("visible_to_client",true).order("created_at",{ascending:false}).limit(100),
  db.from("fiscal_analysis_quotes").select("id,version,scope,notes,amount_cents,delivery_business_days,status,order_id").eq("request_id",id).in("status",["accepted","sent"]).not("order_id","is",null).order("version",{ascending:false}).limit(5),
  db.from("fiscal_analysis_feedback").select("rating,comment,allow_publication,created_at").eq("request_id",id).eq("user_id",found.uid).maybeSingle()
 ]);
 const {data:initialInfo,error:initialInfoError}=await db.from("fiscal_analysis_complementary").select("city,uf,tax_regime,details").eq("request_id",id).eq("user_id",found.uid).maybeSingle();
 const {data:report,error:reportError}=await db.from("fiscal_analysis_reports").select("title,body,published_at").eq("request_id",id).not("published_at","is",null).maybeSingle();
 const item=found.request;
 const contractedQuote=quotes?.find(q=>q.status==="accepted")??quotes?.[0]??null;
 const canReply=["paid","in_progress","awaiting_client"].includes(item.status);
 const completed=item.status==="completed";
 const initialPending=canReply&&!initialInfo&&!initialInfoError&&!(files??[]).some(f=>f.uploaded_by_role==="admin"&&deliveryTypes.includes(f.media_type));
 const needsInfo=initialPending||item.status==="awaiting_client";
 const deliveries=(files??[] as Attachment[]).filter(x=>x.uploaded_by_role==="admin"&&deliveryTypes.includes(x.media_type));
 const extras=(files??[] as Attachment[]).filter(x=>!(x.uploaded_by_role==="admin"&&deliveryTypes.includes(x.media_type)));
 const delivered=deliveries.length>0;
 const current=completed?feedback?6:5:delivered?4:needsInfo?3:2;
 const explanation=completed?(delivered||report)?"Sua análise foi concluída e está disponível para consulta e download.":"Serviço concluído. Consulte os documentos compartilhados.":
   initialPending?"Preencha as informações complementares para iniciarmos a análise.":needsInfo?"Precisamos de informações complementares para continuar a análise. Consulte a mensagem da equipe e envie sua resposta ou documentos abaixo.":
   delivered?"A análise foi disponibilizada. Você pode consultar o documento na seção de entrega.":
   "Sua análise está sendo preparada. Se precisarmos de informações adicionais, você verá a solicitação nesta página.";
 const errors:Record<string,string>={
  complemento:"Confira os campos obrigatórios.",complemento_salvar:"Não foi possível salvar as informações.",mensagem:"Confira a mensagem antes de enviar.",salvar_mensagem:"Não foi possível enviar a mensagem.",
  arquivo:"Selecione um documento de até 15 MB.",tipo:"Use PDF, Word, XML, Excel, JPG ou PNG.",
  storage:"Não foi possível armazenar o arquivo.",salvar_arquivo:"Não foi possível registrar o arquivo.",
  situacao:"Este atendimento não permite novas mensagens ou arquivos."
 };
 const feedbackErrors:Record<string,string>={
  validacao:"Escolha uma nota de 1 a 5 e escreva um comentário com pelo menos 10 caracteres.",
  existente:"Sua avaliação já foi registrada.",
  erro:"Não foi possível salvar sua avaliação. Tente novamente.",
  indisponivel:"A avaliação fica disponível após a conclusão do serviço."
 };
 return <main className={styles.page}><div className={styles.container}>
  <header className={styles.head}>
   <div><p className={styles.eyebrow}>ÁREA DO CLIENTE · SERVIÇOS</p>
    <h1 className={styles.title}>Análise Fiscal Individual</h1>
    <p className={styles.protocol}>{item.protocol??id.slice(0,8)}</p>
   </div>
   <Link className={styles.back} href="/painel/analises-fiscais">Meus atendimentos</Link>
  </header>
  {(mensagem==="1"||arquivo==="1")&&<div className={styles.success} role="status">Informação enviada com sucesso.</div>}
  {erro&&<div className={styles.error} role="alert">{errors[erro]??"Não foi possível concluir a operação."}</div>}
  {avaliacao==="obrigada"&&<div className={styles.success} role="status">Obrigado pela avaliação. Sua autorização de divulgação foi registrada conforme sua escolha.</div>}
  {avaliacao&&feedbackErrors[avaliacao]&&<div className={styles.error} role="alert">{feedbackErrors[avaliacao]}</div>}

  <section className={styles.panel} aria-label="Andamento do serviço">
   <div className={styles.statusHead}><h2>Andamento do serviço</h2>
    <span className={styles.status+" "+(needsInfo?styles.statusAttention:"")}>{initialPending?"Aguardando informações":statusLabel[item.status]??"Em acompanhamento"}</span>
   </div>
   <div className={styles.steps}>
    {steps.map((step,index)=>{
     const done=index===3?!needsInfo&&index<current:index<current;
     const active=index===current;
     return <div className={styles.step} key={step}>
      <div className={styles.bar+" "+(done?styles.done:active?styles.current:"")}/>
      {step}
     </div>;
    })}
   </div>
   <p className={styles.lead}>{explanation}</p>
  </section>

  {complemento==="1"&&<p className={styles.success}>Informações recebidas! Você pode anexar documentos complementares abaixo, se necessário.</p>}
  {initialInfoError&&<p className={styles.error}>Não foi possível consultar o formulário complementar. Atualize a página.</p>}
  {initialPending&&<section className={styles.panel}><h2>Informações complementares para sua análise fiscal</h2><p className={styles.muted}>Para realizar uma análise direcionada à sua realidade, preciso conhecer melhor suas operações.</p><form action={submitFiscalComplementary} className={styles.form}>
   <input type="hidden" name="request_id" value={id}/><div className={styles.grid}><label>Sua cidade<input name="city" minLength={2} maxLength={120} required/></label><label>UF<select name="uf" defaultValue="" required><option value="" disabled>Selecione</option>{FISCAL_UFS.map(uf=><option key={uf}>{uf}</option>)}</select></label></div>
   <label>Regime tributário<select name="tax_regime" defaultValue="" required><option value="" disabled>Selecione</option>{FISCAL_REGIMES.map(regime=><option key={regime}>{regime}</option>)}</select></label>
   <label>Informações solicitadas para a análise<p className={styles.muted}>Informe os estados envolvidos nas operações, a finalidade das compras, o perfil dos destinatários nas vendas e outras situações relacionadas à sua solicitação, quando aplicável. Descreva suas operações e dúvidas com o máximo de detalhes possível. Quanto mais completas as informações, mais precisa e direcionada será a orientação para sua rotina fiscal.</p><textarea name="details" rows={6} maxLength={10000} required/></label><div><button className={styles.primary} type="submit">Enviar informações</button></div></form></section>}
  {initialInfo&&<details className={styles.details}><summary>Informações enviadas</summary><div className={styles.detailsContent}><p>{initialInfo.city}/{initialInfo.uf} · {initialInfo.tax_regime}</p><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{initialInfo.details}</p></div></details>}
  {needsInfo&&!initialPending&&<section className={styles.notice} role="status">
   <strong>Precisamos de informações complementares</strong>
   <p>Verifique a mensagem da equipe e utilize o formulário abaixo. O atendimento poderá continuar após o recebimento das informações.</p>
  </section>}

  <section className={styles.panel}>
   <div className={styles.sectionHead}><h2>Entrega da análise</h2>
    <span className={styles.soft}>{delivered?"Documento disponível":"Aguardando entrega"}</span>
   </div>
   {fileError?<p className={styles.muted}>Não foi possível consultar os documentos.</p>:
    !delivered?<p className={styles.muted}>O relatório técnico será disponibilizado aqui quando a análise estiver pronta.</p>:
    <ul className={styles.list}>{deliveries.map(file=><li className={styles.fileRow} key={file.id}>
     <div><a href={"/api/fiscal-analysis/files/"+file.id}>{file.original_filename}</a>
      <span className={styles.meta}>{date(file.created_at)} · {Math.ceil(file.size_bytes/1024)} KB</span></div>
     <a className={styles.secondary} href={"/api/fiscal-analysis/files/"+file.id}>Abrir documento</a>
    </li>)}</ul>}
  </section>

  {reportError&&completed&&<p className={styles.error}>Não foi possível consultar a análise publicada.</p>}
  {report&&<section className={styles.panel}><h2>Relatório técnico individualizado</h2><FiscalAnalysisReport title={report.title} body={report.body} protocol={item.protocol??id.slice(0,8)} publishedAt={report.published_at}/></section>}
  <details className={styles.details}>
   <summary>O que foi contratado</summary>
   <div className={styles.detailsContent}>
    {quoteError?<p className={styles.muted}>Não foi possível consultar o escopo contratado.</p>:
     !contractedQuote?<p className={styles.muted}>Consulte o atendimento para confirmar o escopo.</p>:
     <div>
      <p className={styles.small}><strong>Valor:</strong> {money(contractedQuote.amount_cents)} · <strong>Prazo previsto na Proposta:</strong> {contractedQuote.delivery_business_days} dias úteis</p>
      <h3>Escopo da análise</h3><FiscalContractScope scope={contractedQuote.scope}/>
      {contractedQuote.notes&&<><h3>Observações</h3><FiscalContractScope scope={contractedQuote.notes}/></>}
     </div>}
   </div>
  </details>
  <details className={styles.details}><summary>Minha dúvida inicial</summary><div className={styles.detailsContent}>
   <p className={styles.muted} style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{item.question}</p>
  </div></details>

  <section className={styles.panel} id="informacoes-complementares">
   <div className={styles.sectionHead}><h2>Mensagens e informações complementares</h2>
    {needsInfo&&<span className={styles.status+" "+styles.statusAttention}>Sua resposta é necessária</span>}
   </div>
   {messageError?<p className={styles.muted}>Não foi possível consultar as mensagens.</p>:
    !messages?.length?<p className={styles.muted}>Nenhuma mensagem registrada até o momento.</p>:
    <div>{(messages as Message[]).map(m=><div className={styles.message} key={m.id}>
     <strong>{m.sender_role==="admin"?"Equipe Diana Voltolini":"Você"} · {date(m.created_at)}</strong>
     <p>{m.body}</p>
    </div>)}</div>}
   {canReply&&!initialPending&&<form action={sendFiscalClientMessage} className={styles.form}>
    <input type="hidden" name="request_id" value={id}/>
    <label>{needsInfo?"Enviar informações solicitadas":"Enviar mensagem"}
     <textarea name="body" rows={4} maxLength={10000} required placeholder="Descreva as informações solicitadas ou sua dúvida."/></label>
    <div><button className={styles.primary} type="submit">Enviar mensagem</button></div>
   </form>}
   {canReply&&<form action={uploadFiscalClientFile} className={styles.form} encType="multipart/form-data">
    <input type="hidden" name="request_id" value={id}/>
    <label>Anexar documento complementar<input type="file" name="document" accept=".pdf,.docx,.jpg,.jpeg,.png,.xml,.xlsx" required/></label>
    <p className={styles.small}>PDF, Word, XML, Excel, JPG ou PNG · até 15 MB por arquivo. Você pode enviar mais de um arquivo, um por vez.</p>
    <div><button className={styles.secondary} type="submit">Enviar documento</button></div>
   </form>}
   {extras.length>0&&<details style={{marginTop:22}}><summary className={styles.small}>Ver outros documentos ({extras.length})</summary>
    <ul className={styles.list}>{extras.map(file=><li className={styles.fileRow} key={file.id}><div>
     <a href={"/api/fiscal-analysis/files/"+file.id}>{file.original_filename}</a>
     <span className={styles.meta}>{date(file.created_at)}</span></div></li>)}</ul>
   </details>}
  </section>

  {completed&&<section className={styles.panel} id="avaliacao">
   <h2>Avaliação do atendimento</h2>
   <p className={styles.muted}>Sua opinião ajuda a aprimorar o serviço. A avaliação é privada; a divulgação como depoimento só poderá ocorrer com sua autorização.</p>
   {feedbackError?<p className={styles.error}>Não foi possível consultar a avaliação neste momento.</p>:
    feedback?<div className={styles.feedbackSubmitted}>
     <strong>Avaliação registrada · {feedback.rating} de 5</strong>
     <p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{(feedback as Review).comment}</p>
     <p className={styles.small}>{feedback.allow_publication?"Autorização para divulgação registrada; a publicação depende de revisão.":"Depoimento privado, sem autorização de publicação."}</p>
    </div>:
    <form action={submitFiscalAnalysisFeedback} className={styles.form}>
     <input type="hidden" name="request_id" value={id}/>
     <label>Como você avalia o atendimento?
      <select name="rating" defaultValue="" required>
       <option value="" disabled>Selecione uma nota</option>
       <option value="5">5 — Excelente</option><option value="4">4 — Muito bom</option>
       <option value="3">3 — Bom</option><option value="2">2 — Poderia melhorar</option><option value="1">1 — Insatisfatório</option>
      </select>
     </label>
     <label>Conte como foi sua experiência
      <textarea name="comment" rows={4} required minLength={10} maxLength={2000} placeholder="O que foi útil e o que podemos melhorar?"/>
     </label>
     <label className={styles.check}><input type="checkbox" name="allow_publication" value="yes"/>
      Autorizo a utilização do meu comentário como depoimento em materiais de divulgação da Diana Voltolini. A avaliação não será publicada automaticamente.
     </label>
     <label className={styles.check}><input type="checkbox" name="allow_name_publication" value="yes"/>
      Caso eu tenha autorizado a divulgação, também autorizo a identificação pelo meu nome.
     </label>
     <div><button className={styles.primary} type="submit">Enviar avaliação</button></div>
    </form>}
  </section>}
 </div></main>;
}
