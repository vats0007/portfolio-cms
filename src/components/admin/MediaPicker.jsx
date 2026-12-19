"use client";

import useUnsavedChanges from "./useUnsavedChanges";

import LoadingState from "@/components/ui/LoadingState";


import { useEffect, useState } from "react";
import { filename, problem } from "@/lib/media.mjs";
import { youtube } from "@/lib/visuals.mjs";
import { upload } from "@/lib/upload.mjs";
import { YouTube } from "../projects/VisualMedia";
import CropEditor from "./CropEditor";
import s from "./ProjectManager.module.css";

export default function MediaPicker({ dialog, pick, imagesOnly = false }) {
  const [tab, changeTab] = useState("Library");
  const [files, setFiles] = useState(null);
  const [msg, message] = useState("");
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [caption, setCaption] = useState("");
  const unfinished = !!(link || caption || seconds);
  useUnsavedChanges(unfinished || !!pending, busy ? "upload" : null);
  function dismiss() {
    if (!busy && (!unfinished || window.confirm("Discard the unfinished YouTube entry?"))) pick(null);
  }
  const clip = youtube(link);
  const timeValid = Number.isInteger(seconds) && seconds >= 0 && seconds <= 604800;
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, [dialog]);
  useEffect(() => {
    if (tab !== "Library") return;
    const abort = new AbortController();
    fetch(imagesOnly ? "/api/admin/media?view=images" : "/api/admin/media?view=visuals", { cache: "no-store", signal: abort.signal }).then(async response => {
      if (!response.ok) throw Error();
      const items = (await response.json()).filter(item => imagesOnly ? item.mime_type.startsWith("image/") : item.mime_type !== "application/pdf");
      setFiles(items);
      message(items.length ? "" : imagesOnly ? "Upload an image to start." : "Upload an image, GIF or video to start.");
    }).catch(() => { if (!abort.signal.aborted) { setFiles([]); message("Unable to open your library. Check your session."); } });
    return () => abort.abort();
  }, [tab, imagesOnly]);
  useEffect(() => () => { if (pending) URL.revokeObjectURL(pending.src); }, [pending]);

  async function add(crop) {
    const { file } = pending;
    setPending(null);
    setBusy(true);
    message("Uploading…");
    try {
      const path = await upload(file, percent => message(percent < 100 ? "Uploading " + percent + "%" : "Verifying…"), crop);
      const response = await fetch("/api/admin/media?view=visuals&path=" + encodeURIComponent(path), { cache: "no-store" });
      const item = response.ok && (await response.json()).find(f => f.storage_path === path);
      if (!item) throw Error("Upload finished. Reopen the library to select it.");
      pick(item);
    } catch (error) { message(error.message); }
    finally { setBusy(false); }
  }

  return <dialog ref={dialog} aria-label="Select media"
    onKeyDown={e => { if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type !== "file") e.preventDefault(); }}
    onCancel={e => { e.preventDefault(); dismiss(); }}>
    <div className={s.line}><h2>Select media</h2><button type="button" onClick={dismiss} disabled={busy}>Close</button></div>
    <div className={s.line}>{(imagesOnly ? ["Library","Upload"] : ["Library","Upload","YouTube"]).map(name => <button key={name}
      type="button" aria-pressed={tab === name} className={tab === name ? s.primary : undefined}
      disabled={busy} onClick={() => { if (tab === name) return;
        if (unfinished && !window.confirm("Discard the unfinished YouTube entry?")) return;
        setLink(""); setCaption(""); setSeconds(0);
        setFiles(null); changeTab(name); message(""); }}>{name}</button>)}</div>
    {msg && <p role="status">{msg}</p>}
    {tab === "Library" && !files && <LoadingState variant="inline">Loading files…</LoadingState>}
    {tab === "Library" && files && <div className={s.gallery}>{files.map(file => <button key={file.id} type="button" onClick={() => pick(file)}>
      {file.mime_type === "video/mp4" ? <strong>MP4 · </strong> :
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" alt="" src={"/api/admin/media?thumb=1&id=" + file.id} />}
      {filename(file)}
    </button>)}</div>}
    {tab === "Upload" && <label>Upload to library and attach
      <input type="file" disabled={busy} accept={imagesOnly ? "image/png,image/jpeg,image/webp,image/gif" : "image/png,image/jpeg,image/webp,image/gif,video/mp4"} onChange={e => {
        const file = e.target.files[0];
        if (!file) return;
        e.target.value = "";
        if (imagesOnly && !file.type.startsWith("image/")) return message("Choose an image for About.");
        const issue = problem(file.type, file.size);
        if (issue || file.type === "application/pdf") return message(issue || "Choose an image or video.");
        setPending({ file, src: URL.createObjectURL(file) });
      }} />
    </label>}
    {pending && <CropEditor upload src={pending.src} video={pending.file.type === "video/mp4"}
      cancel={() => setPending(null)} apply={add} />}
    {tab === "YouTube" && <div className={s.entry}>
      <label>YouTube URL<input value={link} placeholder="https://youtu.be/…" onChange={e => {
        setLink(e.target.value);
        setSeconds(youtube(e.target.value)?.start_seconds ?? 0);
      }} /></label>
      {link && !clip && <p role="alert">Paste a YouTube video or Shorts link.</p>}
      {clip && <YouTube id={clip.youtube_id} start={timeValid ? seconds : 0} />}
      <label>Start at (seconds)<input inputMode="numeric" value={seconds} onChange={e => {
        if (/^\d{0,6}$/.test(e.target.value)) setSeconds(Number(e.target.value));
      }} /></label>
      <label>Caption<input maxLength={1000} value={caption} onChange={e => setCaption(e.target.value)} /></label>
      <button className={s.primary} type="button" disabled={!clip || !timeValid}
        onClick={() => pick({ ...clip, start_seconds: seconds, caption })}>Add YouTube video</button>
    </div>}
  </dialog>;
}
