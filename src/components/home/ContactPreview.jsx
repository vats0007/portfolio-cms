import EmptySection from "./EmptySection";
import { copy } from "@/lib/public-content.mjs";
import { EmailLink, ProfileLink } from "@/components/ui/ContactLinks";
import Container from "@/components/layout/Container";
import styles from "./ContactPreview.module.css";

export default function ContactPreview({ row, site }) {
  const profiles = site.profiles;

  const description = copy(row?.content.text);
  if (!site.email && !profiles.length && !description) return <EmptySection row={row}>Contact details will appear here.</EmptySection>;
  return (
    <section id="contact" className={styles.section}>
      <Container className={styles.inner}>
        <div className={styles.content}>
          <p className={styles.label}>Contact</p>
          <h2 className={styles.title}>{row?.heading ?? "Have a project in mind?"}</h2>
          {description && <p className={styles.description}>{description}</p>}
        </div>

        {(site.email || profiles.length > 0) && (
          <div className={styles.details}>
            <EmailLink site={site} className={styles.email} />
            {profiles.length > 0 && (
              <div className={styles.socials}>
                {profiles.map((profile) => (
                  <ProfileLink key={profile.name} profile={profile} />
                ))}
              </div>
            )}
          </div>
        )}
      </Container>
    </section>
  );
}
