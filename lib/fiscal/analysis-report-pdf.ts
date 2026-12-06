import "server-only";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {PDFDocument,StandardFonts,rgb,PDFString,type PDFPage,type PDFFont} from "pdf-lib";
import {marked} from "marked";

type Token={type:string;text?:string;raw?:string;depth?:number;tokens?:Token[];items?:Token[];ordered?:boolean;start?:number;task?:boolean;checked?:boolean;header?:Token[];rows?:Token[][];href?:string};
const navy=rgb(.063,.125,.2),gold=rgb(.73,.54,.10),ink=rgb(.21,.29,.37),muted=rgb(.38,.44,.5),cream=rgb(.985,.973,.942),line=rgb(.88,.89,.90),pale=rgb(.96,.97,.98),white=rgb(1,1,1);
const site="https://dianavoltolini.com.br/assinatura-fiscal";
function clean(s:string){return s.replace(/Análise Fiscal Individualizada/gi,"Análise Fiscal Individual").replace(/[–—−]/g,"-").replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/→/g," -> ").replace(/☑/g,"[x]").replace(/☐/g,"[ ]").replace(/[^\x20-\x7e\u00a0-\u00ff\n]/g," ");}
function inline(t:Token):string{
 if(t.type==="link")return (t.tokens?.map(inline).join("")??t.text??"")+(t.href&&t.href!==t.text?" ("+t.href+")":"");
 if(t.type==="br")return "\n";
 return t.tokens?.map(inline).join("")??t.text??t.raw??"";
}
export async function buildFiscalReportPdf(data:{title:string;body:string;protocol:string;publishedAt:string;preview?:boolean}){
 const pdf=await PDFDocument.create();pdf.setTitle(clean(data.title));pdf.setAuthor("Diana Voltolini");
 const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold),serif=await pdf.embedFont(StandardFonts.TimesRomanBold);
 const logo=await pdf.embedPng(await readFile(join(process.cwd(),"public","brand","logo-light.png")));
 const W=595.28,H=841.89,M=48,C=W-2*M, bottom=77;
 let page:PDFPage,y=0;
 function drawLogo(x:number,top:number,width:number){const height=width*logo.height/logo.width;page.drawImage(logo,{x,y:top-height,width,height});}
 function next(){page=pdf.addPage([W,H]);drawLogo(M,H-22,122);page.drawText("ANÁLISE FISCAL INDIVIDUAL",{x:W-M-148,y:H-42,size:9,font:bold,color:navy});page.drawLine({start:{x:M,y:H-76},end:{x:W-M,y:H-76},thickness:.8,color:gold});y=H-100;}
 function ensure(h:number){if(y-h<bottom)next();}
 function wrap(text:string,font:PDFFont,size:number,width:number){
  const lines:string[]=[];let current="";
  for(const word of clean(text).split(/\s+/).filter(Boolean)){const candidate=current?current+" "+word:word;if(font.widthOfTextAtSize(candidate,size)<=width){current=candidate;continue;}if(current){lines.push(current);current="";}for(const char of word){if(current&&font.widthOfTextAtSize(current+char,size)>width){lines.push(current);current="";}current+=char;}}
  if(current)lines.push(current);return lines;
 }
 function paragraph(text:string,font=regular,size=11,indent=0,after=10,color=ink,background=false){
  const rows=text.split("\n").flatMap(raw=>wrap(raw,font,size,C-indent-(background?22:0)));
  const step=size+6;
  for(const row of rows){ensure(step+8);if(background){page.drawRectangle({x:M+indent,y:y-5,width:C-indent,height:step,color:cream});page.drawRectangle({x:M+indent,y:y-5,width:3,height:step,color:gold});}page.drawText(row,{x:M+indent+(background?12:0),y,size,font,color});y-=step;}
  y-=after;
 }
 function heading(text:string,depth:number,indent:number){const size=depth<=2?19:15;const rows=wrap(text,serif,size,C-indent-15);ensure(rows.length*(size+5)+38);y-=12;if(depth<=2)page.drawRectangle({x:M+indent,y:y+10,width:38,height:2,color:gold});else page.drawRectangle({x:M+indent,y:y-size+4,width:2,height:size+5,color:gold});y-=5;paragraph(text,serif,size,indent+(depth<=2?0:12),9,navy);}
 function listItem(text:string,prefix:string,indent:number){const x=M+indent;const width=C-indent;const task=prefix==="[ ]"||prefix==="[x]";const rows=wrap(task?text.replace(/^\s*\[[ xX]\]\s*/,""):text,regular,10.5,width-42);for(let i=0;i<rows.length;i++){ensure(23);page.drawRectangle({x,y:y-7,width,height:23,color:task?pale:cream});if(i===0){if(task){page.drawRectangle({x:x+11,y:y-1,width:9,height:9,borderColor:gold,borderWidth:1});if(prefix==="[x]"){page.drawLine({start:{x:x+12,y:y+3},end:{x:x+15,y:y},thickness:1,color:gold});page.drawLine({start:{x:x+15,y:y},end:{x:x+20,y:y+7},thickness:1,color:gold});}}else if(prefix==="check"){page.drawLine({start:{x:x+12,y:y+2},end:{x:x+16,y:y-2},thickness:1.5,color:gold});page.drawLine({start:{x:x+16,y:y-2},end:{x:x+22,y:y+7},thickness:1.5,color:gold});}else page.drawText(prefix,{x:x+10,y,size:10,font:bold,color:gold});}page.drawText(rows[i],{x:x+32,y,size:10.5,font:regular,color:ink});y-=23;}page.drawLine({start:{x,y:y+8},end:{x:x+width,y:y+8},color:line,thickness:.5});y-=task?0:3;}
 function table(t:Token,indent:number){const headers=t.header??[];if(!headers.length)return;const width=C-indent,cell=width/headers.length,x=M+indent;const h= headers.map(v=>wrap(inline(v),bold,9,cell-12));const hh=Math.max(1,...h.map(v=>v.length))*13+12;function header(){ensure(hh+24);page.drawRectangle({x,y:y-hh+10,width,height:hh,color:navy});h.forEach((rows,i)=>rows.forEach((s,j)=>page.drawText(s,{x:x+cell*i+6,y:y-6-j*13,size:9,font:bold,color:white})));y-=hh;}
 header();for(const [idx,row] of (t.rows??[]).entries()){const cells=headers.map((_,i)=>wrap(row[i]?inline(row[i]):"",regular,9.5,cell-12));const count=Math.max(1,...cells.map(v=>v.length));let offset=0;while(offset<count){if(y-bottom<32){next();header();}const fit=Math.max(1,Math.floor((y-bottom-12)/14));const take=Math.min(count-offset,fit);const rh=take*14+10;page.drawRectangle({x,y:y-rh+10,width,height:rh,color:idx%2?pale:white,borderColor:line,borderWidth:.5});cells.forEach((rows,i)=>rows.slice(offset,offset+take).forEach((s,j)=>page.drawText(s,{x:x+cell*i+6,y:y-5-j*14,size:9.5,font:regular,color:ink})));y-=rh;offset+=take;}}y-=14;}
 let contextual=false;
 function blocks(tokens:Token[],indent=0){for(const t of tokens){switch(t.type){
 case "space":break;
 case "heading":if((t.depth??2)<=2)contextual=/contextualiza|contextualisa|contexto da solicita/i.test(inline(t));heading(inline(t),t.depth??2,indent);break;
 case "list":(t.items??[]).forEach((item,i)=>{listItem((item.tokens??[]).filter(x=>x.type!=="list").map(inline).join(" "),item.task?(item.checked?"[x]":"[ ]"):t.ordered?String((t.start??1)+i).padStart(2,"0"):"check",indent);for(const nested of (item.tokens??[]).filter(x=>x.type==="list"))blocks([nested],indent+12);});y-=9;break;
 case "table":table(t,indent);break;
 case "blockquote":paragraph((t.tokens??[]).map(inline).join("\n"),regular,11,indent+8,10,ink,true);break;
 case "hr":ensure(15);page.drawLine({start:{x:M,y},end:{x:W-M,y},color:gold,thickness:.7});y-=16;break;
 default:paragraph(inline(t),t.tokens?.length===1&&t.tokens[0].type==="strong"?bold:regular,11,indent,11,ink,contextual);
 }}}
 // Capa dedicada, com logomarca original e dados da contratação.
 page=pdf.addPage([W,H]);drawLogo(M,H-54,260);page.drawRectangle({x:M,y:H-223,width:65,height:4,color:gold});y=H-264;
 paragraph("RELATÓRIO TÉCNICO | ANÁLISE FISCAL INDIVIDUAL",bold,11,0,24,gold);
 paragraph(data.title,serif,29,0,20,navy);
 paragraph("Orientação tributária aplicada à realidade da sua empresa.",regular,15,0,28,ink);
 y-=18;paragraph("Protocolo: "+data.protocol,bold,12,0,7,navy);paragraph((data.preview?"Prévia interna - versão salva em: ":"Data da entrega: ")+new Intl.DateTimeFormat("pt-BR",{dateStyle:"long",timeZone:"America/Sao_Paulo"}).format(new Date(data.publishedAt)),regular,11);
 page.drawRectangle({x:M,y:117,width:C,height:78,color:cream});page.drawText("CONHECIMENTO FISCAL NA PRÁTICA",{x:M+16,y:166,font:bold,size:10,color:gold});page.drawText("Diana Voltolini",{x:M+16,y:144,font:serif,size:18,color:navy});page.drawText("Especialista em Faturamento e Inteligência Fiscal",{x:M+16,y:128,font:regular,size:10,color:ink});
 next();heading("Apresentação",2,0);paragraph("Este relatório foi preparado a partir das informações fornecidas na contratação, para esclarecer as dúvidas apresentadas e orientar a aplicação prática da legislação na rotina fiscal e de faturamento.",regular,12);paragraph("Leia primeiro a contextualização e a análise técnica. Os exemplos e orientações complementam a fundamentação legal e ajudam na conferência das operações.",regular,11);y-=10;
 blocks(marked.lexer(data.body,{gfm:true}) as unknown as Token[]);
 next();y=H-148;paragraph("CONTINUE EVOLUINDO",bold,11,0,20,gold);paragraph("Fiscal na Prática",serif,34,0,20,navy);paragraph("Da análise pontual à segurança na rotina fiscal.",serif,20,0,24,navy);paragraph("A legislação muda, e os desafios do faturamento também. Continue desenvolvendo seu conhecimento com conteúdos técnicos, exemplos aplicados, guias, checklists e orientações para sua rotina.",regular,13,0,22);listItem("Radar Fiscal Aplicado","check",0);listItem("Oficinas fiscais com casos práticos","check",0);listItem("Biblioteca de materiais e checklists operacionais","check",0);y-=24;
 ensure(65);const buttonY=y-38;page.drawRectangle({x:M,y:buttonY,width:C,height:44,color:navy});page.drawText("Conheça o Fiscal na Prática",{x:M+20,y:buttonY+16,font:bold,size:13,color:white});
 const annotation=pdf.context.register(pdf.context.obj({Type:"Annot",Subtype:"Link",Rect:[M,buttonY,W-M,buttonY+44],Border:[0,0,0],A:{S:"URI",URI:PDFString.of(site)}}));page.node.addAnnot(annotation);y=buttonY-24;paragraph(site,regular,10,0,20,navy);paragraph("Uma decisão bem orientada começa com a nota certa.",serif,15,0,10,navy);
 const pages=pdf.getPages();pages.forEach((p,i)=>{p.drawLine({start:{x:M,y:59},end:{x:W-M,y:59},thickness:.7,color:gold});p.drawText("DIANA VOLTOLINI  |  ESPECIALISTA EM FATURAMENTO E INTELIGÊNCIA FISCAL",{x:M,y:44,size:8,font:bold,color:navy});p.drawText("www.dianavoltolini.com.br",{x:M,y:30,size:9,font:regular,color:navy});const n=String(i+1).padStart(2,"0")+" / "+String(pages.length).padStart(2,"0");p.drawText(n,{x:W-M-bold.widthOfTextAtSize(n,9),y:30,size:9,font:bold,color:navy});});
 return pdf.save();
}
