import { metadataFor } from "@/lib/supabase/metadata";
import Link from "next/link";
import { copy } from "@/lib/public-content.mjs";
import LoadingState from "@/components/ui/LoadingState";
import { publicSettings } from "@/lib/supabase/settings";
import { Suspense } from "react";
import { publicSections } from "@/lib/supabase/pages";
import CustomSection from "@/components/pages/CustomSection";
import Container from "@/components/layout/Container";
import { EmailLink, ProfileLink } from "@/components/ui/ContactLinks";
import { contact } from "@/data/contact";
import styles from "./Contact.module.css";

export function generateMetadata() {
  return metadataFor("/contact", {
  title: "Contact",
  description: "Get in touch about game development projects and collaborations.",
  });
}

export default function ContactPage() {
  return <main id="main-content" tabIndex={-1} className={styles.page}>
    <Suspense fallback={<LoadingState variant="contact">Loading contact details…</LoadingState>}><Contact /></Suspense>
  </main>;
}

async function Contact() {
  const [site, rows] = await Promise.all([publicSettings(), publicSections("/contact")]);
  const items = site.profiles;
  const sections = rows ?? [
    ...(contact.intro.visible ? [{section_type:"contact_intro",heading:contact.intro.title,content:{text:contact.intro.description}}] : []),
    ...(site.email ? [{section_type:"email",heading:"Direct Email"}] : []),
    ...(items.length ? [{section_type:"profiles",heading:"Profiles"}] : []),
  ];
  const groups = [];
  for (const row of sections) {
    if (row.section_type === "email" && !site.email) continue;
    if (row.section_type === "profiles" && !items.length) continue;
    if (["email","profiles"].includes(row.section_type)) {
      if (!Array.isArray(groups.at(-1))) groups.push([]);
      groups.at(-1).push(row);
    } else groups.push(row);
  }
  return <Container className={styles.layout}>
    {!sections.some(r => r.section_type === "contact_intro") && <h1>Contact</h1>}
    {groups.map(group => {
      if (group.section_type === "text") return <CustomSection key={group.id} row={group} />;
      if (group.section_type === "contact_intro") return <div key="intro" className={styles.intro}>
        <p className={styles.label}>Get in touch</p>
        <h1>{group.heading}</h1>
        {copy(group.content.text) && <p className={styles.copy}>{copy(group.content.text)}</p>}
      </div>;
      return <div key={group[0].section_type} className={styles.details}>
        {group.map(row => row.section_type === "email" ?
          <section key="email" className={styles.email}><h2 className={styles.label}>{row.heading}</h2><EmailLink site={site} /></section> :
          <section key="profiles">
            <h2 className={styles.label}>{row.heading}</h2>
            <ul className={styles.profiles}>{items.map(profile =>
              <li key={profile.name}><ProfileLink profile={profile} showArrow /></li>)}</ul>
          </section>)}
      </div>;
    })}
    {!groups.some(Array.isArray) && !groups.some(g => g.section_type === "text") &&
      <Link href="/projects">Explore projects →</Link>}
  </Container>;
}
