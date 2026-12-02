import {redirect} from "next/navigation";
export const dynamic="force-dynamic";
export default async function FiscalIntakeLegacyRedirect({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const query=await searchParams;
 const params=new URLSearchParams();
 for(const key of ["erro","recebida","protocolo"]){const v=query[key];if(typeof v==="string")params.set(key,v);}
 redirect("https://dianavoltolini.com.br/solicitar-analise-fiscal"+(params.size?"?"+params.toString():""));
}
