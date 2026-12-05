import {notFound} from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {resolveLandingCover,resolveLandingMaterial} from "@/lib/marketing/landing-material";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {captureLead} from "@/app/torre/landings/actions";
import styles from "./page.module.css";

export const dynamic="force-dynamic";

export default async function Landing({params,searchParams}:{params:Promise<{slug:string}>;searchParams:Promise<{erro?:string}>}){
 const {slug}=await params,{erro}=await searchParams;
 const db=getSupabaseAdmin();
 const {data}=await db.from("marketing_landings").select("title,campaign_name,summary,eyebrow,button_text,status,file_path,material_id,cover_path,benefit_1,benefit_2,benefit_3,button_helper").eq("slug",slug).eq("status","published").maybeSingle();
 if(!data||!await resolveLandingMaterial(db,data))notFound();
 const coverFile=await resolveLandingCover(db,data);
 const {data:cover}=coverFile?await db.storage.from(coverFile.bucket).createSignedUrl(coverFile.path,3600):{data:null};
 const benefits=[data.benefit_1,data.benefit_2,data.benefit_3].filter(Boolean) as string[];
 return <main className={styles.page}>
  <header className={styles.header}><Link href="https://dianavoltolini.com.br"><Image src="/brand/logo-light.png" alt="Diana Voltolini" width={210} height={76} priority /></Link></header>
  <div className={`${styles.layout} ${cover?.signedUrl ? "" : styles.noCover}`}>
   <div className={styles.intro}>
    {data.eyebrow&&<p className={styles.eyebrow}>{data.eyebrow}</p>}
    <h1>{data.title}</h1>
    {data.campaign_name&&<p className={styles.campaignName}>{data.campaign_name}</p>}
    <p className={styles.description}>{data.summary}</p>
   </div>
   {cover?.signedUrl&&<div className={styles.cover}>{coverFile?.path.toLowerCase().endsWith(".pdf")?
    <iframe title="Capa do material em PDF" src={cover.signedUrl+"#page=1&toolbar=0&navpanes=0&scrollbar=0"} loading="lazy"/>:
    <Image src={cover.signedUrl} alt={"Capa: "+data.title} width={600} height={760} unoptimized/>}</div>}
   {benefits.length>0&&<ul className={styles.benefits}>{benefits.map((benefit:string,index:number)=><li key={index}><span aria-hidden="true">✓</span><span>{benefit}</span></li>)}</ul>}
   <section className={styles.card}>
    <h2>Receba seu material gratuito</h2>
    <p>Informe seus dados e tenha acesso ao PDF logo após o cadastro.</p>
    {erro&&<p role="alert" className={styles.error}>Não foi possível concluir. Confira os dados e tente novamente.</p>}
    <form action={captureLead}>
     <input name="slug" type="hidden" value={slug}/>
     <label className={styles.honeypot} aria-hidden="true">Website<input type="text" name="website" tabIndex={-1} autoComplete="off"/></label>
     <label>Nome completo<input required name="name" maxLength={120} autoComplete="name"/></label>
     <label>E-mail<input required type="email" name="email" maxLength={254} autoComplete="email"/></label>
     <label>Qual é o seu maior desafio fiscal?<select required name="interest" defaultValue=""><option value="" disabled>Selecione uma opção</option><option>Reforma Tributária — IBS/CBS</option><option>NF-e e erros fiscais</option><option>Cálculos e regras tributárias</option><option>Parametrização de ERP</option><option>Acompanhar a legislação</option></select></label>
     <label className={styles.check}><input type="checkbox" name="newsletter" value="yes"/><span>Quero receber a Newsletter Fiscal com novos conteúdos e materiais gratuitos. (Opcional)</span></label>
     <label className={styles.check}><input required type="checkbox" name="privacy_acknowledged" value="yes"/><span>Estou ciente da <a href="https://dianavoltolini.com.br/politica-de-privacidade" target="_blank" rel="noreferrer">Política de Privacidade</a> e do uso dos meus dados para entregar o material solicitado.</span></label>
     <button type="submit">{data.button_text} <span aria-hidden="true">→</span></button>
    </form>
   </section>
   <p className={styles.signature}>Conhecimento fiscal aplicado à rotina de faturamento.</p>
  </div>
 </main>;
}
