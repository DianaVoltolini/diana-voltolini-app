import "server-only";
import {PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage} from "pdf-lib";

export type FiscalProposalPdfData={
 protocol:string;customerName:string;scope:string;notes:string|null;
 amountCents:number;deliveryBusinessDays:number;version:number;
 validUntil:string;issuedAt:string;
};
const navy=rgb(16/255,32/255,51/255),gold=rgb(201/255,162/255,39/255);
const gray=rgb(75/255,91/255,110/255);
const money=(n:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n/100);
const date=(s:string)=>new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}).format(new Date(s));
/* StandardFonts usam WinAnsi. Evitar símbolos que não possam ser codificados. */
function clean(s:string){
 return s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
  .replace(/[\u2013\u2014]/g,"-").replace(/[\u2018\u2019]/g,"'")
  .replace(/[\u201C\u201D]/g,'"').replace(/[^\x20-\x7e\n]/g," ");
}
export async function buildFiscalProposalPdf(data:FiscalProposalPdfData):Promise<Uint8Array>{
 const pdf=await PDFDocument.create();pdf.setTitle("Proposta de Analise Fiscal Individual - "+data.protocol);
 pdf.setAuthor("Diana Voltolini");
 const regular=await pdf.embedFont(StandardFonts.Helvetica);
 const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const serif=await pdf.embedFont(StandardFonts.TimesRomanBold);
 const W=595.28,H=841.89,left=46,right=46;
 let page:PDFPage;let y:number;let pageNumber=0;
 const newPage=()=>{
  page=pdf.addPage([W,H]);pageNumber++;y=H-90;
  page.drawRectangle({x:0,y:H-77,width:W,height:77,color:navy});
  page.drawText("DIANA VOLTOLINI",{x:left,y:H-40,size:19,font:serif,color:rgb(1,1,1)});
  page.drawText("ESPECIALISTA EM FATURAMENTO E INTELIGENCIA FISCAL",{x:left,y:H-58,size:8,font:regular,color:gold});
  page.drawRectangle({x:0,y:H-81,width:W,height:4,color:gold});
 };
 const footer=()=>{
  page.drawLine({start:{x:left,y:53},end:{x:W-right,y:53},thickness:0.7,color:gold});
  page.drawText("Diana Voltolini  |  dianavoltolini.com.br",{x:left,y:37,size:9,font:regular,color:gray});
  page.drawText(String(pageNumber),{x:W-right-14,y:37,size:9,font:regular,color:gray});
 };
 const ensure=(height:number)=>{if(y-height<79){footer();newPage();}};
 const heading=(s:string)=>{ensure(45);y-=20;page.drawText(clean(s),{x:left,y,size:13,font:bold,color:navy});y-=15;};
 const paragraph=(source:string,size=10,lineHeight=15)=>{
  const available=W-left-right;
  for(const originalLine of source.replace(/\r/g,"").split("\n")){
   const words=clean(originalLine).split(/\s+/).filter(Boolean);
   if(!words.length){ensure(lineHeight);y-=lineHeight/2;continue;}
   let line="";
   const flush=()=>{ensure(lineHeight);page.drawText(line,{x:left,y,size,font:regular,color:gray});y-=lineHeight;line="";};
   for(const word of words){
    const candidate=line?line+" "+word:word;
    if(regular.widthOfTextAtSize(candidate,size)<=available){line=candidate;continue;}
    if(line)flush();
    // Quebrar palavras excessivamente longas sem deixar o texto ultrapassar a margem.
    for(const char of word){
     if(regular.widthOfTextAtSize(line+char,size)>available&&line)flush();
     line+=char;
    }
   }
   if(line)flush();
  }
 };
 newPage();
 heading("PROPOSTA DE ANALISE FISCAL INDIVIDUAL");
 paragraph("Solicitacao: "+data.protocol+"   |   Versao: "+data.version);
 paragraph("Cliente: "+data.customerName);
 paragraph("Emissao: "+date(data.issuedAt));
 heading("Escopo da analise");
 paragraph(data.scope);
 heading("Condicoes comerciais");
 paragraph("Valor total: "+money(data.amountCents));
 paragraph("Prazo de entrega: "+data.deliveryBusinessDays+" dia(s) util(eis), conforme as condicoes da Proposta.");
 paragraph("Validade: ate "+date(data.validUntil)+" (horario de Brasilia).");
 if(data.notes?.trim()){heading("Observacoes");paragraph(data.notes);}
 heading("Contratacao");
 paragraph("Esta Proposta nao representa cobranca ou contratacao automatica. Para contratar, utilize o botao do e-mail recebido e conclua o checkout seguro. O atendimento e liberado apos confirmacao do pagamento.");
 footer();
 return pdf.save();
}
