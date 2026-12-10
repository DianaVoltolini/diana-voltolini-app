import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/require-admin";
import { logout } from "./actions";
import TorreNotifications from "./notifications";
import TorreSidebar from "./sidebar";
import styles from "./sidebar.module.css";

export default async function TorreLayout({children}:{children:ReactNode}){
 const {profile}=await requireAdmin();
 return <div className={styles.shell} data-ebook-shell>
  <header className={styles.topbar} data-ebook-chrome>
   <Link href="/torre" className={styles.brand} aria-label="Torre de Controle — visão geral"><Image src="/brand/logo-light.png" width={1535} height={538} alt="Diana Voltolini" priority/></Link>
   <div className={styles.actions}><span className={styles.adminName}>{profile.full_name}</span><TorreNotifications/><form action={logout}><button type="submit" className={styles.logout}>Sair</button></form></div>
  </header>
  <div className={styles.body} data-ebook-body><TorreSidebar/><div className={styles.content}>{children}</div></div>
 </div>;
}
