// lib/commerce-v2/student-delivery.ts
// Leitura da programação privada por produto vendido (somente no servidor).
// Nunca concede acesso apenas porque o material está na Biblioteca.
import "server-only";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
import {purchasedEncounterAccess} from "@/lib/encounters/access";
import {getOrderEncounterSchedules,usesLegacyConfiguration} from "@/lib/encounters/classes";
import {purchasedAccess} from "@/lib/ebooks/access";

export type PaidOrderForMaterials={
  id:string;product_id:string;paid_at:string|null;created_at:string;access_days?:number|null;
};
export type StudentMaterial={
  id:string;title:string;category:string;
  isReleased:boolean;releaseDate:string|null;expiresAt:Date|null;
  mime:string|null;hasCover:boolean;publicationDate:string|null;updatedAt:string|null;
};
export function brasiliaCivilDay(date=new Date()):string{
  const parts=new Intl.DateTimeFormat("en-US",{
    timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit",
  }).formatToParts(date);
  const value=Object.fromEntries(parts.map(part=>[part.type,part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}


export async function getStudentMaterialsForOrder(order:PaidOrderForMaterials):Promise<StudentMaterial[]>{
  if(!order.paid_at) return [];
  const db=getSupabaseAdmin();
  const {data:product,error:productError}=await db.from("commerce_v2_products")
    .select("id,product_type,student_delivery_active").eq("sales_product_id",order.product_id).maybeSingle();
  if(productError)throw productError;
  if(!product)return [];
  const eventProduct=product.product_type==="online_event";
  const {data:sale,error:saleError}=eventProduct?await db.from("products").select("id,code").eq("id",order.product_id).maybeSingle():{data:null,error:null};
  if(saleError)throw saleError;
  const event=eventProduct&&sale?await getOrderEncounterSchedules([order],[sale]):null;
  const turma=event?.classes.get(order.id);
  const legacy=usesLegacyConfiguration(turma);
  if(legacy?!product.student_delivery_active:!turma?.delivery_active)return [];
  const {data:links,error:linksError}=legacy?await db.from("commerce_v2_product_materials")
    .select("material_id,release_mode,release_date,created_at")
    .eq("product_id",product.id).order("created_at",{ascending:true}).limit(200):
    await db.from("encounter_class_materials").select("material_id,release_mode,release_date,created_at").eq("class_id",turma!.id).order("created_at",{ascending:true}).limit(200);
  if(linksError)throw linksError;
  const ids=(links??[]).map(item=>item.material_id);
  if(!ids.length)return [];
  const [{data:files,error:filesError},{data:allowed,error:allowedError}]=await Promise.all([
    db.from("commerce_v2_materials").select("id,title,category,storage_path,file_mime,cover_path,file_updated_at")
      .in("id",ids).eq("is_archived",false).eq("available_to_student",true)
      .not("storage_path","is",null),
    legacy?db.from("commerce_v2_material_product_eligibility").select("material_id")
      .eq("product_id",product.id).in("material_id",ids):Promise.resolve({data:ids.map(material_id=>({material_id})),error:null}),
  ]);
  if(filesError||allowedError)throw filesError??allowedError;
  const fileMap=new Map((files??[]).map(item=>[item.id,item]));
  const permitted=new Set((allowed??[]).map(item=>item.material_id));
  const today=brasiliaCivilDay();
  const paidDay=brasiliaCivilDay(new Date(order.paid_at));
  const {active,until:expiresAt}=product.product_type==="online_event"
    ? purchasedEncounterAccess(order,event?.schedules.get(order.id)) : purchasedAccess(order);
  return (links??[]).flatMap(link=>{
    const file=fileMap.get(link.material_id);
    if(!file||!permitted.has(link.material_id))return [];
    const scheduled=link.release_mode==="scheduled";
    const date=scheduled ? link.release_date : null;
    const eligible=active && (scheduled
      ? Boolean(date&&today>=date)
      : today>=paidDay);
    return [{
      id:file.id,title:file.title,category:file.category,
      isReleased:eligible,releaseDate:date,expiresAt,
      mime:file.file_mime??null,hasCover:eligible&&Boolean(file.cover_path),
      publicationDate:scheduled?date:link.created_at,updatedAt:eligible?file.file_updated_at??null:null,
    }];
  });
}
