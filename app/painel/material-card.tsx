"use client";

import {useRef, useState} from "react";
import Image from "next/image";
import CustomerIcon, {type CustomerIconName} from "./customer-icon";
import type {MaterialEntry} from "@/lib/customer/material-library";
import {materialCategoryLabel} from "@/lib/customer/material-library";
import shared from "./product-page.module.css";
import styles from "./material-library.module.css";

const icons: Record<string, CustomerIconName> = {
  ebook:"book", slides:"presentation", worksheet:"sheet", checklist:"checklist",
  script:"document", image:"document", report:"document", content:"book",
};

export default function MaterialCard({entry, freshness, compact=false}:{
  entry:MaterialEntry; freshness?:string; compact?:boolean;
}) {
  const [coverFailed,setCoverFailed]=useState(false);
  const [previewOpen,setPreviewOpen]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const category=materialCategoryLabel(entry.category);
  const icon=icons[entry.category]??"document";
  // Pending items never render any link or image request, even if accidentally supplied.
  const cover=entry.available && entry.coverHref && !coverFailed;
  function openPreview(){
    if(!entry.available||!entry.previewHref||!dialog.current)return;
    dialog.current.showModal();
    setPreviewOpen(true);
  }
  return <article className={compact?styles.compactCard:styles.card}>
    <div className={styles.cardHeading}>
      <div className={cover?styles.cover:styles.kindIcon}>
        {cover ? <Image unoptimized src={entry.coverHref!} alt="" fill sizes="90px" referrerPolicy="no-referrer" onError={()=>setCoverFailed(true)}/>
          : <CustomerIcon name={icon}/>}
      </div>
      <div className={styles.cardInfo}>
        <p className={styles.kind}>{category}{entry.format?" · "+entry.format:""}</p>
        <h4 className={styles.materialTitle}>{entry.title}</h4>
        {entry.description&&<p className={styles.summary}>{entry.description}</p>}
        {entry.detail&&<p className={styles.detail}>{entry.detail}</p>}
        {!entry.available&&<p className={styles.pending}><CustomerIcon name="lock"/>{entry.pendingLabel??"Liberação programada"}</p>}
      </div>
      {entry.available&&<div className={styles.badges}>
        <span className={shared.status}>{freshness??"Disponível"}</span>
      </div>}
    </div>
    {entry.available&&(entry.previewHref||entry.downloadHref||entry.readHref)&&<div className={styles.actions}>
      {entry.previewHref&&<button type="button" onClick={openPreview} aria-haspopup="dialog" className={shared.secondaryAction} aria-label={"Visualizar "+entry.title}><CustomerIcon name="eye"/>Visualizar PDF</button>}
      {entry.readHref&&<a href={entry.readHref} className={shared.primaryAction} aria-label={"Ler "+entry.title}>Ler conteúdo <CustomerIcon name="arrow"/></a>}
      {entry.downloadHref&&<a href={entry.downloadHref} className={shared.primaryAction} aria-label={"Baixar "+entry.title}><CustomerIcon name="download"/>Baixar material</a>}
    </div>}
    {entry.available&&entry.previewHref&&<dialog ref={dialog} className={styles.viewer} aria-label={"Visualização de "+entry.title} onClose={()=>setPreviewOpen(false)}>
      <div className={styles.viewerHeader}>
        <h3>{entry.title}</h3>
        <button type="button" className={styles.closeViewer} onClick={()=>dialog.current?.close()} autoFocus aria-label="Fechar visualização"><CustomerIcon name="close"/></button>
      </div>
      <div className={styles.viewerLinks}>
        <a className={shared.secondaryAction} href={entry.previewHref} target="_blank" rel="noopener noreferrer">Abrir PDF em outra aba <CustomerIcon name="external"/></a>
        {entry.downloadHref&&<a className={shared.primaryAction} href={entry.downloadHref}><CustomerIcon name="download"/>Baixar PDF</a>}
      </div>
      {previewOpen&&<iframe className={styles.pdfFrame} title={"PDF: "+entry.title} src={entry.previewHref} referrerPolicy="no-referrer"/>}
      <p className={styles.readerHint}>Se o leitor do seu navegador não exibir o PDF, utilize a opção de abrir em outra aba ou baixar.</p>
    </dialog>}
  </article>;
}
