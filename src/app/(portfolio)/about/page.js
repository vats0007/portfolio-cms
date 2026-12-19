import { metadataFor } from "@/lib/supabase/metadata";
import LoadingState from "@/components/ui/LoadingState";
import { publicSettings } from "@/lib/supabase/settings";
import { Suspense } from "react";
import { publicSections } from "@/lib/supabase/pages";
import AboutSections from "@/components/about/AboutSections";
import styles from "@/components/about/About.module.css";
import Container from "@/components/layout/Container";
import { about } from "@/data/about";

export function generateMetadata() {
  return metadataFor("/about", {
  title: "About",
  description: "Game development experience, technical skills and current interests.",
  });
}

export default function AboutPage() {
  return <main id="main-content" tabIndex={-1} className={styles.page}>
    <Container><Suspense fallback={<LoadingState variant="profile">Loading profile…</LoadingState>}><Profile /></Suspense></Container>
  </main>;
}

async function Profile() {
  const [site, rows] = await Promise.all([publicSettings(), publicSections("/about")]);
  return <AboutSections site={site} about={about} rows={rows} />;
}
