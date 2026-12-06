import {notFound} from "next/navigation";
import Link from "next/link";
import {requireAdmin} from "@/lib/auth/require-admin";
import {resolveLandingMaterial} from "@/lib/marketing/landing-material";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import LandingEditorForm from "./LandingEditorForm";
import styles from "./page.module.css";
export const dynamic="force-dynamic";
export default async function EditLanding({searchParams}:{searchParams:Promise<{id?:string}>}){
 await requireAdmin();const {id}=await searchParams;
 const db=getSupabaseAdmin();
 const {data,error}=id?await db.from("marketing_landings").select("*").eq("id",id).maybeSingle():{data:null,error:null};
 if(id&&(!data||error))notFound();
 const {data:shared}=await db.from("marketing_email_templates").select("id").eq("event_key","free_material_delivery").eq("kind","transactional").eq("active",true).maybeSingle();
 const {data:emailModels}=data?await db.from("marketing_email_templates")
  .select("id,name,active,auto_enabled,audience_kind,kind,interest,subject,body").eq("landing_id",data.id):{data:[]};
 const {data:materials,error:materialsError}=await db.from("commerce_v2_materials")
  .select("id,title,original_filename,cover_path").eq("file_mime","application/pdf").eq("is_archived",false)
  .not("storage_path","is",null).order("title").limit(500);
 const delivery=data?await resolveLandingMaterial(db,data):null;
 const readyModels=(emailModels??[]).filter(m=>m.active&&m.auto_enabled&&m.audience_kind==="leads"&&m.kind==="manual"&&!m.interest&&m.subject?.trim()&&m.body?.trim());
 return <main className={styles.main}><Link href="/torre/landings">← Voltar para Landing Pages</Link><p className={styles.kicker}>CONSTRUTOR DE LANDING</p><h1>{data?"Editar landing":"Nova landing"}</h1><p>Modelo padrão para entregar gratuitamente um PDF. A newsletter é opcional para o visitante.</p>
 {data&&<div className={styles.notice} style={{marginBlock:18}}>
 <strong>Etapas de publicação</strong>
 <p>1. Landing e PDF: {delivery?"Concluído":"PDF pendente"}.</p>
 <p>2. E-mail de entrega: {shared?"Modelo padrão compartilhado":readyModels.length===1?"Modelo automático configurado":"Pendente — publicação bloqueada"}.</p>
 <Link href={shared?"/torre/modelos-email/editor?editar="+shared.id:readyModels[0]?"/torre/modelos-email/editor?editar="+readyModels[0].id:
 "/torre/modelos-email/editor?landing_id="+data.id}>{shared?"Editar modelo padrão":readyModels[0]?"Editar modelo de e-mail":"Gerar e configurar modelo de e-mail"}</Link>
 <p>{shared?"Selecione Publicada no formulário quando o PDF estiver pronto. O modelo padrão será utilizado automaticamente.":"Ao salvar o modelo automático, a landing com PDF será publicada. Se o modelo ficar incompleto, a página permanecerá em rascunho."}</p>
 </div>}
 <LandingEditorForm landing={data} materials={materials??[]} materialsError={Boolean(materialsError)}/></main>;
}
