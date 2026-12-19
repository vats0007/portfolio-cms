import { Gallery } from "./VisualMedia";
import { renderRichText } from "./projectText";
import s from "./VisualBlock.module.css";

export default function VisualBlock({ block }) {
  const { heading, arrangement, text_width, alignment, columns_count, spacing, media, paragraphs } = block;
  const split = paragraphs.length && media.length && ["left","right"].includes(arrangement);
  return <div className={s.block} data-spacing={spacing}>
    {heading && <h3>{heading}</h3>}
    <div className={s.body} data-layout={split ? arrangement : arrangement === "below" ? "below" : "above"}
      style={{ "--text": text_width + "fr", "--art": (100-text_width) + "fr", alignItems: alignment }}>
      {paragraphs.length > 0 && <div className={s.text}>{paragraphs.map((p,i) =>
        <p key={i}>{typeof p === "string" ? p : renderRichText(p)}</p>)}</div>}
      <Gallery assets={media} columns={columns_count} spacing={spacing} />
    </div>
  </div>;
}
