"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import styles from "./Workspace.module.css";

const links = [
  [null, "Overview", "M3 3h7v10H3z M14 3h7v6h-7z M3 17h7v4H3z M14 13h7v8h-7z"],
  ["projects", "Projects", "M3 5h7l2 2h9v12H3z M3 10h18"],
  ["sections", "Section Editor", "M3 4h18v6H3z M3 14h18v6H3z"],
  ["media", "Media Library", "M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M16 8h1"],
  ["settings", "Site Settings", "M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M8 4h4v4H8zM13 10h4v4h-4zM6 16h4v4H6z"],
];

export default function AdminNavigation() {
  const current = useSelectedLayoutSegment();

  return (
    <nav className={styles.nav} aria-label="Admin navigation">
      {links.map(([segment, label, path]) => (
        <Link
          key={label}
          href={segment ? `/admin/${segment}` : "/admin"}
          aria-current={current === segment ? "page" : undefined}
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round">
            <path d={path} />
          </svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}
