import VisualBlock from "./VisualBlock";
import { Gallery } from "./VisualMedia";
import ProjectMedia from "./ProjectMedia";
import { renderLink, renderRichText } from "./projectText";
import styles from "./ProjectDetail.module.css";

function textContent(value) {
  return typeof value === "string" ? value.trim() : renderRichText(value);
}

function hasMedia(media) {
  return media?.visible !== false && (media?.src || media?.youtubeId || media?.placeholder);
}

function prepareBlocks(blocks = []) {
  return blocks
    .filter((block) => block.visible !== false)
    .map((block) => ({ ...block, body: textContent(block.body) }))
    .filter((block) => block.title || block.body || hasMedia(block.media));
}

function prepareSection(section) {
  const paragraphs = [section.body, ...(section.paragraphs ?? [])]
    .map(textContent)
    .filter(Boolean);
  const items = prepareBlocks(section.items);
  const steps = prepareBlocks(section.steps);
  const media = (section.media ?? []).filter(hasMedia);
  const links = (section.links ?? []).filter(
    (link) => link.visible !== false && link.label?.trim()
  );

  if (![paragraphs, items, steps, media, links, section.blocks || []].some((list) => list.length)) {
    return null;
  }

  return { ...section, paragraphs, items, steps, media, links };
}

function Section({ section }) {
  const { id, heading, paragraphs, items, steps, media, links } = section;
  return (
    <section id={id} className={styles.section}>
      <h2>{heading}</h2>
      {paragraphs.map((body, index) => <p key={index}>{body}</p>)}
      {items.length > 0 && (
        <div className={styles.items}>
          {items.map((item) => (
            <div key={item.id}>
              {hasMedia(item.media) && <ProjectMedia media={item.media} />}
              {item.title && <h3>{item.title}</h3>}
              {item.body && <p>{item.body}</p>}
            </div>
          ))}
        </div>
      )}
      {steps.map((step) => (
        <div key={step.id} className={styles.step}>
          {hasMedia(step.media) && <ProjectMedia media={step.media} />}
          {(step.title || step.body) && (
            <div>
              {step.title && <h3>{step.title}</h3>}
              {step.body && <p>{step.body}</p>}
            </div>
          )}
        </div>
      ))}
      {section.blocks?.map(block => <VisualBlock key={block.position_no} block={block} />)}
      <Gallery assets={media} legacy />
      {links.length > 0 && (
        <ul className={styles.links}>
          {links.map(({ id, url, label }) => (
            <li key={id}>{renderLink(url, label) ?? label}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function ProjectSections({ sections }) {
  const visible = sections
    .filter((section) => section.visible !== false)
    .map(prepareSection)
    .filter(Boolean);

  // Pair adjacent sections only. A remaining section fills its row if its partner is hidden.
  const rows = [];
  for (const section of visible) {
    const last = rows.at(-1);
    if (section.pair && last?.length === 1 && last[0].pair === section.pair) {
      last.push(section);
    } else {
      rows.push([section]);
    }
  }

  return rows.map((row) => (
    <div key={row[0].id} className={styles.row} data-pair={row.length === 2 ? row[0].pair : undefined}>
      {row.map((section) => <Section key={section.id} section={section} />)}
    </div>
  ));
}
