import {redirect} from "next/navigation";
import {requireAdmin} from "@/lib/auth/require-admin";
export default async function Page({searchParams}:{searchParams:Promise<{produto?:string}>}){await requireAdmin();const {produto}=await searchParams;redirect("/torre/marketing/campanhas"+(produto?"?produto="+encodeURIComponent(produto):""));}
