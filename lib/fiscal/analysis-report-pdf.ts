import "server-only";
import {PDFDocument,StandardFonts,rgb,type PDFPage,type PDFFont} from "pdf-lib";
import {marked} from "marked";

type Token={type:string;text?:string;raw?:string;depth?:number;tokens?:Token[];items?:Token[];ordered?:boolean;start?:number;task?:boolean;checked?:boolean;header?:Token[];rows?:Token[][];href?:string};
const navy=rgb(.063,.125,.2),gold=rgb(.79,.635,.153),gray=rgb(.25,.32,.39);
function clean(s:string){return s.replace(/[–—−]/g,"-").replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/→/g," -> ").replace(/☑/g,"[x]").replace(/☐/g,"[ ]").replace(/[^\x20-\x7e\u00a0-\u00ff\n]/g," ");}
function inline(t:Token):string{
 if(t.type==="link")return (t.tokens?.map(inline).join("")??t.text??"")+(t.href&&t.href!==t.text?" ("+t.href+")":"");
 if(t.type==="br")return "\n";
 return t.tokens?.map(inline).join("")??t.text??t.raw??"";
}
export async function buildFiscalReportPdf(data:{title:string;body:string;protocol:string;publishedAt:string}){
 const pdf=await PDFDocument.create();pdf.setTitle(data.title);pdf.setAuthor("Diana Voltolini");
 const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold),serif=await pdf.embedFont(StandardFonts.TimesRomanBold);
 const W=595.28,H=841.89,M=46;
 let page:PDFPage,y=0,num=0;
 function footer(){page.drawLine({start:{x:M,y:52},end:{x:W-M,y:52},thickness:.7,color:gold});page.drawText("Diana Voltolini | dianavoltolini.com.br",{x:M,y:35,size:9,font:regular,color:gray});page.drawText(String(num),{x:W-M-18,y:35,size:9,font:regular,color:gray});}
 function next(){if(num)footer();page=pdf.addPage([W,H]);num++;y=H-91;page.drawRectangle({x:0,y:H-65,width:W,height:65,color:navy});page.drawText("DIANA VOLTOLINI",{x:M,y:H-30,font:serif,size:18,color:rgb(1,1,1)});page.drawText("ANÁLISE FISCAL INDIVIDUALIZADA",{x:M,y:H-48,font:bold,size:9,color:gold});page.drawRectangle({x:0,y:H-69,width:W,height:4,color:gold});}
 function ensure(h:number){if(y-h<72)next();}
 function wrap(text:string,font:PDFFont,size:number,width:number){
  const lines:string[]=[];let line="";
  for(const word of clean(text).split(/\s+/).filter(Boolean)){const candidate=line?line+" "+word:word;if(font.widthOfTextAtSize(candidate,size)<=width){line=candidate;continue;}if(line){lines.push(line);line="";}for(const char of word){if(line&&font.widthOfTextAtSize(line+char,size)>width){lines.push(line);line="";}line+=char;}}
  if(line)lines.push(line);return lines;
 }
 function paragraph(text:string,font=regular,size=10,indent=0,after=7,color=gray){
  for(const raw of text.split("\n"))for(const line of wrap(raw,font,size,W-2*M-indent)){ensure(size+5);page.drawText(line,{x:M+indent,y,size,font,color});y-=size+5;}y-=after;
 }
 function blocks(tokens:Token[],indent=0){for(const t of tokens){switch(t.type){
  case "space":break;
  case "heading":ensure(45);y-=8;paragraph(inline(t),bold,t.depth===1?16:13,indent,7,navy);break;
  case "list":(t.items??[]).forEach((item,i)=>{const prefix=item.task?(item.checked?"[x] ":"[ ] "):t.ordered?String((t.start??1)+i)+". ":"- ";paragraph(prefix+(item.tokens??[]).filter(x=>x.type!=="list").map(inline).join(" "),regular,10,indent+9,3);for(const nested of (item.tokens??[]).filter(x=>x.type==="list"))blocks([nested],indent+12);});break;
  case "table":{const headers=(t.header??[]).map(inline);for(const row of t.rows??[]){ensure(35);for(let i=0;i<row.length;i++)paragraph((headers[i]?headers[i]+": ":"")+inline(row[i]),i===0?bold:regular,10,indent+7,2);y-=7;}break;}
  case "blockquote":blocks(t.tokens??[],indent+12);break;
  case "hr":ensure(15);page.drawLine({start:{x:M,y},end:{x:W-M,y},color:gold,thickness:.6});y-=15;break;
  default:paragraph(inline(t),regular,10,indent);
 }}}
 next();paragraph(data.title,serif,21,0,12,navy);paragraph("Protocolo: "+data.protocol+" | "+new Intl.DateTimeFormat("pt-BR",{dateStyle:"long",timeZone:"America/Sao_Paulo"}).format(new Date(data.publishedAt)),regular,10);blocks(marked.lexer(data.body,{gfm:true}) as unknown as Token[]);
 ensure(65);paragraph("Diana Voltolini",bold,12,0,3,navy);paragraph("Especialista em Faturamento e Inteligência Fiscal");footer();return pdf.save();
}
