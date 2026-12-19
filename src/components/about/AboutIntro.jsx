import { Gallery } from "../projects/VisualMedia";
import styles from "./About.module.css";

export default function AboutIntro({ intro }) {
  const { title, artwork, biography } = intro;
  return (
    <header className={styles.intro} data-image={!!artwork}>
      <div className={styles.heading}>
        <p className={styles.label}>About / Profile</p>
        <h1>{title}</h1>
      </div>
      {artwork && <div className={styles.figure}><Gallery assets={[artwork]} columns={1} /></div>}
      {biography.length > 0 && <div className={styles.copy}>
        {biography.map((paragraph,i) => <p key={i}>{paragraph}</p>)}
      </div>}
    </header>
  );
}
