import Link from "next/link";
import Container from "./Container";
import MobileMenu from "./MobileMenu";
import styles from "./Header.module.css";

export default function Header({ site }) {
  return (
    <header className={styles.header}>
      <Container className={styles.inner}>
        <span className={styles.logo}>{site.name}</span>

        <nav className={styles.navigation} aria-label="Primary navigation">
          <Link href="/">Home</Link>
          <Link href="/projects">Work</Link>
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
          {site.resume ? <a className={styles.resume} href={site.resume}>Resume</a> : null}
        </nav>

        <MobileMenu site={{name:site.name, profiles:site.profiles, email:site.email, resume:site.resume}} />
      </Container>
    </header>
  );
}
