"use server";
import {redirect} from "next/navigation";
import {headers} from "next/headers";
import {createHash} from "node:crypto";
import {revalidatePath} from "next/cache";
import {requireAdmin} from "@/lib/auth/require-admin";
import {resolveLandingMaterial} from "@/lib/marketing/landing-material";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
const safe=(f:FormData,k:string,max=300)=>String(f.get(k)??"").trim().slice(0,max);
export type LandingSaveState={status:"idle"|"error"|"success";message:string;savedId?:string;nextStep?:"email"};
export async function saveLandingWithFeedback(_previous:LandingSaveState,f:FormData):Promise<LandingSaveState>{
  await requireAdmin();
  const fail=(message:string):LandingSaveState=>({status:"error",message});
  const id=safe(f,"id",60),title=safe(f,"title",160),slug=safe(f,"slug",120).toLowerCase(),summary=safe(f,"summary",1000);
  const eyebrow=safe(f,"eyebrow",100)||"MATERIAL GRATUITO";
  const button_text=safe(f,"button_text",100)||"Receber material gratuito";
  const delivery_title=safe(f,"delivery_title",180)||"Seu material está pronto";
  const status=safe(f,"status",20);
  if(!title||!summary||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||!["draft","published"].includes(status))return fail("Confira os campos obrigatórios e o endereço da campanha. Seus dados foram mantidos.");
  const materialId=String(f.get("material_id")??"").trim();
  if(materialId&&!/^[0-9a-f-]{36}$/i.test(materialId))return fail("Selecione um material da Biblioteca.");
  const db=getSupabaseAdmin();
  let previousPath:string|null=null;
  if(id){
    const {data:old,error:lookupError}=await db.from("marketing_landings").select("file_path").eq("id",id).maybeSingle();
    if(lookupError||!old)return fail("Não foi possível consultar a landing original. Tente novamente sem sair desta página.");
    previousPath=old.file_path??null;
  }
  const delivery=await resolveLandingMaterial(db,{material_id:materialId||null,file_path:previousPath});
  if(materialId&&!delivery)return fail("O PDF selecionado está indisponível. Escolha um PDF ativo de Meus Materiais.");
  if(status==="published"&&!delivery)return fail("Para publicar, selecione um PDF de Meus Materiais ou salve como rascunho.");
  // A criação é sempre em rascunho: a etapa obrigatória seguinte é o modelo de entrega.
  if(status==="published"&&!id)return fail("Primeiro salve a landing como rascunho; depois configure o modelo de e-mail antes de publicar.");
  const {data:shared,error:sharedError}=await db.from("marketing_email_templates").select("id,subject,body,cta_label").eq("event_key","free_material_delivery").eq("kind","transactional").eq("active",true).maybeSingle();
  if(sharedError)return fail("Não foi possível consultar o modelo padrão.");
  if(status==="published"){
    const {data:models,error:modelError}=await db.from("marketing_email_templates")
      .select("id,subject,body").eq("landing_id",id).eq("active",true)
      .eq("auto_enabled",true).eq("audience_kind","leads").eq("kind","manual").is("interest",null).limit(2);
    if(modelError)return fail("Não foi possível validar o modelo de e-mail. A publicação foi bloqueada.");
    if(shared && models?.length===0){
      const {error:identityError}=await db.from("marketing_email_templates").insert({name:("Registro de entrega — "+slug).slice(0,120),subject:shared.subject,body:shared.body,cta_label:shared.cta_label,kind:"manual",audience_kind:"leads",landing_id:id,active:true,auto_enabled:true,auto_include_existing:false,event_key:"free_material_scope_"+id});
      if(identityError)return fail("Não foi possível preparar o histórico de entrega. Tente novamente.");
    } else if(!models||models.length!==1||!models[0].subject?.trim()||!models[0].body?.trim())
      return fail("Publicação bloqueada: configure um único modelo de e-mail ativo e automático para esta landing, sem filtro de interesse.");
  }
  try{
    const payload={
      title,slug,summary,eyebrow,button_text,delivery_title,status,
      campaign_name:safe(f,"campaign_name",120)||null,
      benefit_1:safe(f,"benefit_1",160)||null,
      benefit_2:safe(f,"benefit_2",160)||null,
      benefit_3:safe(f,"benefit_3",160)||null,
      material_id:materialId||null,
      ...(materialId?{file_path:null}:{}),
      updated_at:new Date().toISOString()
    };
    const {data:saved,error}=id?
      await db.from("marketing_landings").update(payload).eq("id",id).select("id").single():
      await db.from("marketing_landings").insert(payload).select("id").single();
    if(error||!saved){console.error("[landing-save] database failed",error);return fail(error?.code==="23505"?"O endereço da campanha já está em uso. Escolha outro.":"Não foi possível salvar a landing. Seu conteúdo permanece no editor.");}
    revalidatePath("/torre/landings");
    revalidatePath("/torre/modelos-email/editor");
    revalidatePath("/l/"+slug);
    return {status:"success",message:!id?(shared?"Landing salva como rascunho. Revise e publique quando desejar.":"Landing salva como rascunho. Próxima etapa: configurar o e-mail de entrega."):"Landing salva com sucesso.",savedId:saved.id,...(!id&&!shared?{nextStep:"email" as const}:{})};
  }catch(error){
    console.error("[landing-save] unexpected error",error);
    return fail("Ocorreu uma falha no servidor ao salvar. Tente novamente; os campos permanecem preenchidos.");
  }
}

export async function captureLead(f:FormData){
 const slug=safe(f,"slug",120),name=safe(f,"name",120),email=safe(f,"email",254).toLowerCase(),interest=safe(f,"interest",90);
 if(safe(f,"website"))redirect("/l/"+slug+"?erro=validacao");
 if(!name||!/^\S+@\S+\.\S+$/.test(email)||!interest||f.get("privacy_acknowledged")!=="yes")redirect("/l/"+slug+"?erro=validacao");
 const db=getSupabaseAdmin();
 const {data:landing}=await db.from("marketing_landings").select("id,status,file_path,material_id").eq("slug",slug).eq("status","published").maybeSingle();
 if(!landing||!await resolveLandingMaterial(db,landing))redirect("/l/"+slug+"?erro=indisponivel");
 const h=await headers();
 const forwarded=h.get("x-forwarded-for")?.split(",")[0]?.trim();
 const ip=forwarded||h.get("x-real-ip")||"unknown";
 const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
 const keys=[
  {key:"ip:"+digest(ip),max:5},
  {key:"email:"+digest(landing.id+":"+email),max:3}
 ];
 for(const item of keys){
  const {data:allowed,error:limitError}=await db.rpc("consume_marketing_submission_limit",{p_key:item.key,p_max:item.max,p_window_seconds:900});
  if(limitError||allowed!==true)redirect("/l/"+slug+"?erro=limite");
 }
 const newsletter_opt_in=f.get("newsletter")==="yes";
 const {data:existing}=await db.from("marketing_leads").select("id,delivery_token,newsletter_opt_in,newsletter_consented_at").eq("landing_id",landing.id).eq("email",email).maybeSingle();
 const now=new Date().toISOString();
 let token=existing?.delivery_token as string|undefined;
 if(existing){
  const {error}=await db.from("marketing_leads").update({name,interest,privacy_acknowledged_at:now,newsletter_opt_in:Boolean(existing.newsletter_opt_in||newsletter_opt_in),newsletter_consented_at:existing.newsletter_consented_at||(newsletter_opt_in?now:null)}).eq("id",existing.id);
  if(error)redirect("/l/"+slug+"?erro=salvar");
 }else{
  const {data:inserted,error}=await db.from("marketing_leads").insert({landing_id:landing.id,name,email,interest,newsletter_opt_in,newsletter_consented_at:newsletter_opt_in?now:null,privacy_acknowledged_at:now}).select("delivery_token").single();
  if(error||!inserted)redirect("/l/"+slug+"?erro=salvar");
  token=inserted.delivery_token;
 }
 redirect("/l/"+slug+"/obrigado?token="+encodeURIComponent(token!));
}
