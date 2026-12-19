import { mediaView } from "@/lib/case-study.mjs";
import { aboutContent } from "@/lib/public-content.mjs";
import Link from "next/link";
import CustomSection from "../pages/CustomSection";
import AboutIntro from "./AboutIntro";
import styles from "./About.module.css";

function Experience({ entries }) {
  return (
    <ol className={styles.timeline}>
      {entries.map(({ id, role, studio, dates, summary }, i) => (
        <li key={id ?? i}>
          <h3>{role || studio}{role && studio && ` — ${studio}`}</h3>
          {dates && <span className={styles.dates}>{dates}</span>}
          {summary && <p>{summary}</p>}
        </li>
      ))}
    </ol>
  );
}

function SkillsList({ categories }) {
  return (
    <div className={styles.skills}>
      {categories.map(({ id, title, skills }) => (
        <div key={id}>
          <h3 className={styles.label}>{title}</h3>
          <p>{skills.join(", ")}</p>
        </div>
      ))}
    </div>
  );
}

function Resume({ pdfPath }) {
  return (
    <a className={styles.resume} href={pdfPath}>
      View Full Resume (PDF) <span aria-hidden="true">↗</span>
    </a>
  );
}

export default function AboutSections({ about, rows, site }) {
  const labels = { journey:"Background", experience:"Timeline", skills:"Capabilities",
    philosophy:"Approach", exploring:"Research", resume:"Curriculum Vitae" };
  const fallback = [
    ["about_intro",about.intro.title,about.intro], ["journey","My Journey",about.journey],
    ["experience","Experience",about.experience], ["skills","Skills & Technologies",about.skills],
    ["philosophy","Development Philosophy",about.philosophy], ["exploring","Currently Exploring",about.exploring],
    ["resume","Resume",about.resume],
  ].filter(([, ,part]) => part.visible).map(([section_type,heading,content]) => ({ section_type,heading,content }));
  const skillCategories = site.skills;
  const sections = (rows ?? fallback).map(aboutContent).filter(row =>
    (row.section_type !== "journey" || row.content.paragraphs?.length) &&
    (row.section_type !== "experience" || row.content.entries?.length) &&
    (!["philosophy","exploring"].includes(row.section_type) || row.content.text) &&
    (row.section_type !== "skills" || skillCategories.length > 0) &&
    (row.section_type !== "resume" || site.resume));
  let number = 0;
  return <>
    {!sections.some(r => r.section_type === "about_intro") && <h1 className={styles.pageTitle}>About</h1>}
    <div className={styles.sections}>
      {sections.map(({ id, section_type:type, heading, content, ...row }) => {
        if (type === "text") return <CustomSection key={id} row={{...row,heading,content}} />;
        if (type === "about_intro") return <AboutIntro key={type} intro={{
          title:heading, biography:content.paragraphs ?? [],
          artwork:row.media_references?.filter(ref => ref.is_visible && ref.media?.mime_type.startsWith("image/"))
            .map(ref => mediaView(ref))[0],
        }} />;
        number++;
        return <section key={type} id={type} className={styles.section}>
          <div className={styles.heading}>
            <p className={styles.label}>{String(number).padStart(2,"0")} / {labels[type]}</p>
            <h2>{heading}</h2>
          </div>
          {type === "journey" && <div className={styles.copy}>
            {content.paragraphs.map((text,i) => <p key={i}>{text}</p>)}
          </div>}
          {type === "experience" && <Experience entries={content.entries.filter(item => item.visible !== false)} />}
          {type === "skills" && <SkillsList categories={skillCategories.filter(c => c.skills.length)} />}
          {type === "resume" && <Resume pdfPath={site.resume} />}
          {content.text && <p>{content.text}</p>}
        </section>;
      })}
    </div>
    {sections.every(row => row.section_type === "about_intro" && !row.content.paragraphs?.length &&
      !row.media_references?.some(ref => ref.is_visible && ref.media)) && <Link href="/projects">Explore projects →</Link>}
  </>;
}
