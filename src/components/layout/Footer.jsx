import { ProfileLink } from "@/components/ui/ContactLinks";
import Container from "./Container";
import styles from "./Footer.module.css";

export default function Footer({ site }) {

  const currentYear = new Date().getFullYear();

  const profiles = site.profiles;

  return (
    <footer className={styles.footer}>
      <Container className={styles.inner}>
        {site.footer && <p className={styles.copyright}>© {currentYear} {site.footer.replaceAll("[Your Name]", () => site.name)}</p>}

        {profiles.length > 0 && (
          <div className={styles.socials}>
            {profiles.map((profile) => (
              <ProfileLink key={profile.name} profile={profile} />
            ))}
          </div>
        )}
      </Container>
    </footer>
  );
}
