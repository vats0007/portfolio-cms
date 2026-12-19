import { paragraphs } from "@/lib/visuals.mjs";
import { mediaView } from "@/lib/case-study.mjs";
import { visible } from "@/lib/page-sections.mjs";
import VisualBlock from "../projects/VisualBlock";
import styles from "./CustomSection.module.css";

export default function CustomSection({ row }) {
  let copy;
  try { copy = paragraphs(row.content.text); }
  catch { copy = [row.content.text]; }
  const media = visible(row.media_references).filter(ref => ref.media || ref.youtube_id).map(ref => mediaView(ref));
  return <section className={styles.custom}>
    <h2>{row.heading}</h2>
    <VisualBlock block={{ ...row, heading:"", paragraphs:copy, media }} />
  </section>;
}
