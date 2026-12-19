import { Suspense } from "react";
import styles from "@/components/layout/Header.module.css";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { publicSettings } from "@/lib/supabase/settings";

async function SiteHeader() {
  return <Header site={await publicSettings()} />;
}

async function SiteFooter() {
  return <Footer site={await publicSettings()} />;
}

export default function PortfolioLayout({ children }) {
  // Let page-level notFound() set the HTTP status before streaming.
  return <>
    <a href="#main-content" className={styles.skip}>Skip to content</a>
    <Suspense fallback={<div aria-hidden="true" className={styles.header}><div className={styles.inner} /></div>}><SiteHeader /></Suspense>
    {children}
    <Suspense fallback={null}><SiteFooter /></Suspense>
  </>;
}
