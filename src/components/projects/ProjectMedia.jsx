import { Gallery } from "./VisualMedia";
import styles from "./ProjectDetail.module.css";

export default function ProjectMedia({ media, eager = false }) {
  if (!media.src && !media.youtubeId) return media.placeholder ?
    <figure className={styles.media}><div className={styles.frame}>{media.placeholder}</div></figure> : null;
  return <div className={styles.media}><Gallery eager={eager} assets={[{ id: "single", ...media }]} columns={1} /></div>;
}
