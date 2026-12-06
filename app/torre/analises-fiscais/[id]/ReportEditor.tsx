"use client";
import {useState} from "react";
import {saveFiscalReport,reviseFiscalReport} from "../report-actions";
import css from "../../comercio-v2/commercial.module.css";
const template="# Resumo executivo\n\n## Caracterização das operações\n\n## Fundamentação legal\n\n## Análise técnica\n\n## Exemplos práticos de cálculo\n\n## Orientações para a rotina fiscal\n\n## Conclusão\n\n## Documentos para consulta\n";
export default function ReportEditor({id,title,body,version,revision=false}:{id:string;title:string;body:string;version:string;revision?:boolean}){
 const [value,setValue]=useState(body);
 const [error,setError]=useState("");
 return <form action={revision?reviseFiscalReport:saveFiscalReport} onSubmit={e=>{if(revision&&!window.confirm("Publicar a revisão e substituir a entrega disponível ao cliente?"))e.preventDefault();}} className={css.form}>
  <input type="hidden" name="request_id" value={id}/><input type="hidden" name="version" value={version}/>
  <label>Título da análise<input name="title" required maxLength={200} defaultValue={title}/></label>
  <label>Importar arquivo Markdown (.md)<input type="file" accept=".md,text/markdown,text/plain" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>400000){setError("Arquivo muito grande.");return;}try{const text=await file.text();if(text.length>100000){setError("Limite de 100 mil caracteres.");return;}setValue(text);setError("");}catch{setError("Não foi possível ler o arquivo.");}}}/></label>
  {error&&<p role="alert">{error}</p>}
  <label>Conteúdo Markdown<textarea name="body" rows={18} minLength={10} maxLength={100000} required value={value} onChange={e=>setValue(e.target.value)}/></label>
  <div className={css.actions}><a className={css.secondary} href={"data:text/markdown;charset=utf-8,"+encodeURIComponent(template)} download="modelo-analise-fiscal.md">Baixar modelo Markdown</a><button className={css.secondary} type="button" disabled={!!value.trim()} onClick={()=>setValue(template)}>Inserir estrutura padrão</button><button className={css.button} type="submit">{revision?"Publicar revisão":"Salvar rascunho e visualizar"}</button></div>
  <p className={css.note}>{revision?"A revisão substitui o conteúdo publicado e seu PDF, sem nova cobrança ou envio de e-mail.":"O rascunho é privado. Somente a versão salva poderá ser enviada."}</p>
 </form>;
}
