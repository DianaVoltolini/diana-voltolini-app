import FiscalRichText from "./fiscal-rich-text";
export default function FiscalAnalysisReport({title,body,protocol, publishedAt}:{title:string;body:string;protocol:string;publishedAt?:string|null}){
 return <article style={{border:"1px solid #dce3ea",borderRadius:12,background:"#fff",color:"#102033",padding:"clamp(20px,4vw,42px)",overflowWrap:"anywhere"}}>
  <div style={{borderBottom:"2px solid #c9a227",paddingBottom:20,marginBottom:24}}>
   <p style={{fontSize:11,letterSpacing:".12em",fontWeight:800,color:"#98700e",margin:0}}>DIANA VOLTOLINI · ANÁLISE FISCAL INDIVIDUALIZADA</p>
   <h2 style={{fontFamily:"Georgia,serif",fontSize:"clamp(24px,3vw,34px)",margin:"12px 0"}}>{title}</h2>
   <p style={{fontSize:13,color:"#647386"}}>Protocolo: {protocol}{publishedAt?" · "+new Intl.DateTimeFormat("pt-BR",{dateStyle:"long",timeZone:"America/Sao_Paulo"}).format(new Date(publishedAt)):""}</p>
  </div>
  <FiscalRichText body={body} editorial/>
  <footer style={{borderTop:"1px solid #c9a227",paddingTop:18,marginTop:28,fontSize:13,color:"#536477"}}><strong>Diana Voltolini</strong><br/>Especialista em Faturamento e Inteligência Fiscal<br/>Conteúdo exclusivo do atendimento contratado.</footer>
 </article>;
}
