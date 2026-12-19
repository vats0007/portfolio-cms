"use client";

import { useRef, useState } from "react";
import { searchCopy } from "@/lib/seo.mjs";
import MediaPicker from "./MediaPicker";
import { ConfirmRemoval } from "./WorkspaceFeedback";
import s from "./SharePreview.module.css";

export default function SharePreview({ site, project, path, image, cover, change }) {
  const [open,setOpen] = useState(false);
  const dialog = useRef(null);
  const {title,description} = searchCopy(site,project);
  const id = image || cover || site.shareImage;
  return <section className={s.preview}>
    <h3>Search & sharing preview</h3>
    <div className={s.card}>
      {id ?
        // eslint-disable-next-line @next/next/no-img-element
        <img src={"/api/admin/media?id="+id} loading="lazy" alt="Selected sharing artwork" /> :
        <div className={s.fallback}><strong>{project?.title || site.name}</strong><span>{project ? site.title : site.designation}</span></div>}
      <div className={s.text}>
        <small>{site.origin}{path}</small>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
    </div>
    <small>{image ? "Custom artwork" : cover ? "Project cover" : site.shareImage ? "Site artwork" : "Automatic card"} · 1200 × 630. Sharing artwork becomes public when published. Platforms may crop or cache previews.</small>
    <div className={s.actions}>
      <button type="button" onClick={() => setOpen(true)}>{image ? "Replace sharing image" : "Choose sharing image"}</button>
      {image && <ConfirmRemoval subject="the sharing image" media onConfirm={() => change(null)}>Use default</ConfirmRemoval>}
    </div>
    {open && <MediaPicker imagesOnly dialog={dialog} pick={file => {
      if (file) change(file.id);
      setOpen(false);
    }} />}
  </section>;
}
