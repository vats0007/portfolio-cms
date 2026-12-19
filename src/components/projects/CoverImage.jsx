import { artworkSources } from "@/lib/artwork-widths.mjs";
import { cropStyle } from "@/lib/visuals.mjs";
import s from "./VisualMedia.module.css";

export function CoverImage({ src, alt, crop, fallback = 16/9, eager = false, sizes = "(max-width: 767px) 100vw, 50vw" }) {
  const srcSet = artworkSources(src);
  return <span className={s.frame} style={{ "--base": fallback, ...cropStyle(crop) }}>
    {/* Private previews and blob URLs must keep the original source. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img className={s.photo} src={src} srcSet={srcSet}
      sizes={srcSet ? (eager ? sizes : "auto, " + sizes) : undefined}
      fetchPriority={eager ? "high" : undefined} decoding="async"
      loading={eager ? "eager" : "lazy"} alt={alt || ""} />
  </span>;
}
