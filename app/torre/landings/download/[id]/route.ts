import {NextResponse} from "next/server";
import {requireAdmin} from "@/lib/auth/require-admin";
import {resolveLandingMaterial} from "@/lib/marketing/landing-material";
import {getSupabaseAdmin} from "@/lib/supabase/admin";
export const dynamic="force-dynamic";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 await requireAdmin();
 const {id}=await params;
 if(!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({error:"Identificador inválido"},{status:400});
 const db=getSupabaseAdmin();
 const {data,error}=await db.from("marketing_landings").select("file_path,material_id").eq("id",id).maybeSingle();
 const delivery=!error&&data?await resolveLandingMaterial(db,data):null;
 if(!delivery)return NextResponse.json({error:"Material indisponível"},{status:404});
 const {data:link,error:linkError}=await db.storage.from(delivery.bucket).createSignedUrl(delivery.path,60,{download:true});
 if(linkError||!link?.signedUrl)return NextResponse.json({error:"Não foi possível gerar download"},{status:502});
 return NextResponse.redirect(link.signedUrl,{status:302,headers:{"Cache-Control":"no-store"}});
}
