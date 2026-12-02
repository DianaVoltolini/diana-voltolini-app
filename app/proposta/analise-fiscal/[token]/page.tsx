import {notFound,redirect} from "next/navigation";
export const dynamic="force-dynamic";
export default async function LegacyFiscalProposal({params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 if(!/^[a-f0-9]{64}$/.test(token))notFound();
 // Preserve tokens from emails already sent, without exposing the client area.
 redirect("https://dianavoltolini.com.br/proposta/analise-fiscal/"+token);
}
