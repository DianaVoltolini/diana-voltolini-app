import {NextRequest,NextResponse} from "next/server";
import {revalidatePath} from "next/cache";
import {requireAdmin} from "@/lib/auth/require-admin";
import {getSupabaseAdmin} from "@/lib/supabase/admin";

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function back(request:NextRequest,result:string){
  return NextResponse.redirect(new URL("/torre/landings?"+result,request.url),303);
}

export async function POST(request:NextRequest){
  const origin=request.headers.get("origin");
  const host=request.headers.get("host");
  if(!origin||!host)return NextResponse.json({error:"Origem inválida."},{status:403});
  try{
    const parsed=new URL(origin);
    if(parsed.host.toLowerCase()!==host.toLowerCase()||
      (parsed.protocol!=="https:"&&parsed.protocol!=="http:"))
      return NextResponse.json({error:"Origem inválida."},{status:403});
  }catch{
    return NextResponse.json({error:"Origem inválida."},{status:403});
  }

  await requireAdmin();
  let form:FormData;
  try{form=await request.formData()}catch{return back(request,"erro=excluir")}
  const id=String(form.get("id")??"").trim();
  if(!uuid.test(id))return back(request,"erro=excluir");

  const db=getSupabaseAdmin();
  const {data:landing,error:landingError}=await db.from("marketing_landings")
    .select("id,status").eq("id",id).maybeSingle();
  if(landingError||!landing)return back(request,"erro=excluir");
  if(landing.status!=="draft")return back(request,"erro=status");

  const [leads,templates]=await Promise.all([
    db.from("marketing_leads").select("id",{count:"exact",head:true}).eq("landing_id",id),
    db.from("marketing_email_templates").select("id",{count:"exact",head:true}).eq("landing_id",id),
  ]);
  if(leads.error||templates.error)return back(request,"erro=excluir");
  if((leads.count??0)>0||(templates.count??0)>0)return back(request,"erro=vinculos");

  const {error}=await db.from("marketing_landings").delete().eq("id",id).eq("status","draft");
  if(error)return back(request,"erro=excluir");
  revalidatePath("/torre/landings");
  return back(request,"excluida=1");
}
