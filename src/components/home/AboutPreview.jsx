import EmptySection from "./EmptySection";
import { copy } from "@/lib/public-content.mjs";
import Link from "next/link";
import Container from "@/components/layout/Container";
import styles from "./AboutPreview.module.css";

export default function AboutPreview({ row }) {
  const paragraphs = row?.content.paragraphs?.map(copy).filter(Boolean);
  if (!paragraphs?.length) return <EmptySection row={row}>Biography coming soon.</EmptySection>;
  return (
    <section className={styles.section}>
      <Container className={styles.inner}>
        <div className={styles.heading}>
          {paragraphs.map((text,i) => <p key={i} className={i ? styles.philosophy : styles.introduction}>{text}</p>)}

          <Link href="/about" className={styles.link}>
            Read full biography <span aria-hidden="true">→</span>
          </Link>
        </div>
      </Container>
    </section>
  );
}
