import { publicSettings } from "@/lib/supabase/settings";
import Link from "next/link";
import { Suspense } from "react";
import LoginForm from "@/components/admin/LoginForm";
import styles from "@/components/admin/Login.module.css";

export const metadata = { title: "Sign In" };

async function Brand() { return (await publicSettings()).name; }

export default function LoginPage() {
  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <Link href="/"><Suspense fallback="Portfolio"><Brand /></Suspense></Link>
        <span className={styles.label}>Portfolio CMS</span>
      </header>
      <main className={styles.main}>
        <div className={styles.card}>
          <div>
            <p className={styles.label}>Admin access</p>
            <h1>Sign in to Portfolio CMS</h1>
            <p>Manage project pages, display order and media.</p>
          </div>
          <LoginForm />
          <div className={styles.bottom}>
            <span>Supabase Auth</span>
            <Link href="/">Back to portfolio</Link>
          </div>
        </div>
      </main>
      <footer>© <Suspense fallback="Portfolio"><Brand /></Suspense> · Editorial Portfolio CMS</footer>
    </div>
  );
}
