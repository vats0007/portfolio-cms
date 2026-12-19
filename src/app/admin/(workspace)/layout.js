import WorkspaceFeedback from "@/components/admin/WorkspaceFeedback";
import LoadingState from "@/components/ui/LoadingState";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/supabase/server";
import { signOut } from "../actions";
import { publicSettings } from "@/lib/supabase/settings";
import Link from "next/link";
import AdminNavigation from "@/components/admin/AdminNavigation";
import styles from "@/components/admin/Workspace.module.css";

export default function WorkspaceLayout({ children }) {
  return (
    <Suspense fallback={<LoadingState variant="access">Checking access…</LoadingState>}>
      <Workspace>{children}</Workspace>
    </Suspense>
  );
}

async function Workspace({ children }) {
  const [, site] = await Promise.all([requireAdmin(), publicSettings()]);
  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#workspace">Skip to content</a>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <span>{site.name}</span>
          <span className={styles.label}>Portfolio CMS</span>
        </div>
        <AdminNavigation />
        <div className={styles.account}>
          <Link className={styles.publicLink} href="/">
            View Public Site <span aria-hidden="true">↗</span>
          </Link>
          <form action={signOut} data-sign-out="">
            <button type="submit">Sign Out</button>
          </form>
        </div>
      </aside>
      <main id="workspace" tabIndex={-1} className={styles.main}>
        <WorkspaceFeedback>{children}</WorkspaceFeedback>
      </main>
    </div>
  );
}
