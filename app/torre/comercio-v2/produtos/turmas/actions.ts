"use server";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {listEncounterClasses} from "@/lib/encounters/classes";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {validEncounterSchedule} from "@/lib/encounters/access";
import {classOpeningParameters,loadClassTemplate} from "./class-template";
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export async function openNewEncounterClass(form:FormData){
 await requireAdmin();
 const id=String(form.get("product_id")??""),expected=String(form.get("previous_class")??"");
 const base="/torre/comercio-v2/produtos/novo?editar="+encodeURIComponent(id);
 const fail=()=>redirect(base+"&turmaErro=1#turmas");
 const schedule={event_date:String(form.get("event_date")??""),starts_at:String(form.get("starts_at")??""),ends_at:String(form.get("ends_at")??"")};
 if(!uuid.test(id)||!uuid.test(expected)||!validEncounterSchedule(schedule)||form.get("confirm")!=="yes")return fail();
 const db=getSupabaseAdmin();
 try{
  const {data:product,error}=await db.from("commerce_v2_products").select("sales_product_id").eq("id",id).eq("product_type","online_event").maybeSingle();
  if(error||!product?.sales_product_id)throw new Error("Curso não localizado");
  const classes=await listEncounterClasses([product.sales_product_id]);
  const current=classes?.find(t=>t.is_open&&t.id===expected);
  if(!current)throw new Error("Turma atual alterada");
  const template=await loadClassTemplate(id,current);
  if(!template)throw new Error("Configuração do curso indisponível");
  const {data,error:openError}=await db.rpc("open_next_encounter_class",classOpeningParameters(id,expected,template,schedule));
  if(openError||!data)throw new Error(openError?.code??"Não foi possível abrir a turma");
 }catch(error){console.error("Abrir turma",error instanceof Error?error.message:"Erro de abertura");return fail();}
 revalidatePath("/torre/comercio-v2/produtos/novo");
 revalidatePath("/torre/encontro-online");
 revalidatePath("/painel","layout");
 redirect(base+"&turmaAberta=1#turmas");
}
