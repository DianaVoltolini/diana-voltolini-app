import type {ReactNode} from "react";

/** Apresentação segura do texto salvo na Proposta, sem interpretar HTML. */
export function FiscalContractScope({scope}:{scope:string}){
 const paragraphs=scope.replace(/\r\n?/g,"\n").split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean);
 function textWithBold(text:string):ReactNode[]{
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part,i)=>
   part.startsWith("**")&&part.endsWith("**")?
    <strong key={i}>{part.slice(2,-2)}</strong>:part);
 }
 return <div style={{display:"grid",gap:14,lineHeight:1.7,overflowWrap:"anywhere"}}>
  {paragraphs.map((paragraph,i)=>{
   const lines=paragraph.split("\n");
   const numeric=lines.every(line=>/^\d+\.\s/.test(line));
   if(numeric&&lines.length>1)return <ol key={i} style={{paddingLeft:24,margin:0}} start={Number(lines[0].match(/^\d+/)?.[0]??1)}>{lines.map((line,j)=><li key={j}>{textWithBold(line.replace(/^\d+\.\s/,""))}</li>)}</ol>;
   if(numeric)return <p key={i} style={{margin:0,paddingLeft:10}}>{textWithBold(paragraph)}</p>;
   return <p key={i} style={{margin:0,whiteSpace:"pre-line"}}>{textWithBold(paragraph)}</p>;
  })}
 </div>;
}
