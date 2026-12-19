import Container from "@/components/layout/Container";
import styles from "./EmptySection.module.css";

export default function EmptySection({ row, children }) {
  if (!row?.is_visible) return null;
  const id = { selected_work: "selected-work", contact_preview: "contact" }[row.section_type];
  return <section className={styles.section} id={id}>
    <Container>
      <h2>{row.heading}</h2>
      <p>{children}</p>
    </Container>
  </section>;
}
