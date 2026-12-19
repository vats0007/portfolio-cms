import Container from "@/components/layout/Container";
import styles from "./Skills.module.css";

export default function Skills({ row, skillCategories }) {
  return (
    <section className={styles.section}>
      <Container>
        <div className={styles.heading}>
          <p className={styles.label}>Capabilities</p>
          <h2 className={styles.title}>{row?.heading ?? "Skills & Technologies"}</h2>
        </div>

        <div className={styles.grid}>
          {skillCategories.map((category) => (
            <div key={category.id} className={styles.category}>
              <h3 className={styles.categoryTitle}>{category.title}</h3>
              <ul className={styles.list}>
                {category.skills.map((skill,i) => (
                  <li key={i}>{skill}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
