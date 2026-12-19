"use client";

import { EmailLink, ProfileLink } from "@/components/ui/ContactLinks";
import Link from "next/link";
import { useEffect, useRef } from "react";
import styles from "./MobileMenu.module.css";

const navigationLinks = [
  { label: "Home", href: "/" },
  { label: "Projects", href: "/projects" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

export default function MobileMenu({ site }) {
  const profiles = site.profiles.filter((profile) => profile.showInMenu !== false);

  const dialogRef = useRef(null);
  const previousOverflow = useRef(null);

  function openMenu() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;

    dialog.showModal();
    previousOverflow.current = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
  }

  function closeMenu() {
    dialogRef.current?.close();
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    const desktopNavigation = window.matchMedia("(min-width: 768px)");

    function restoreScrolling() {
      if (previousOverflow.current !== null) {
        document.documentElement.style.overflow = previousOverflow.current;
        previousOverflow.current = null;
      }
    }

    function handleResize(event) {
      if (event.matches) dialog.close();
    }

    // The native close event also covers dismissal with Escape.
    dialog.addEventListener("close", restoreScrolling);
    desktopNavigation.addEventListener("change", handleResize);

    return () => {
      dialog.removeEventListener("close", restoreScrolling);
      desktopNavigation.removeEventListener("change", handleResize);
      restoreScrolling();
    };
  }, []);

  return (
    <>
      <button
        type="button"
        className={styles.menuButton}
        aria-label="Open navigation menu"
        aria-haspopup="dialog"
        onClick={openMenu}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>

      <dialog ref={dialogRef} className={styles.dialog} aria-label="Site menu">
        <div className={styles.header}>
          <span className={styles.logo}>{site.name}</span>
          <button
            type="button"
            className={styles.closeButton}
            aria-label="Close navigation menu"
            onClick={closeMenu}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
        </div>

        <nav className={styles.navigation} aria-label="Mobile navigation">
          {navigationLinks.map(({ href, label }) => (
            <Link key={href} href={href} onClick={closeMenu}>
              {label}
            </Link>
          ))}
        </nav>

        <div className={styles.footer}>
          <EmailLink site={site} />
          <div className={styles.socials}>
            {profiles.map((profile) => (
              <ProfileLink key={profile.name} profile={profile} />
            ))}
            {site.resume ? <a href={site.resume}>Resume</a> : null}
          </div>
        </div>
      </dialog>
    </>
  );
}
