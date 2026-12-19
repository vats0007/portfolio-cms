"use client";

import { useFeedback } from "./WorkspaceFeedback";

import useUnsavedChanges from "./useUnsavedChanges";

import LoadingState from "@/components/ui/LoadingState";


import { useEffect, useRef, useState } from "react";
import { filename, formats, problem, usage } from "@/lib/media.mjs";
import { upload } from "@/lib/upload.mjs";
import { CoverImage, Clip } from "../projects/VisualMedia";
import { cropStyle } from "@/lib/visuals.mjs";
import CropEditor from "./CropEditor";
import styles from "./MediaLibrary.module.css";

const api = "/api/admin/media";
const url = item => api + "?id=" + item.id;
const group = item => ({ "image/gif": "GIFs", "video/mp4": "Videos", "application/pdf": "PDFs" })[item.mime_type] || "Images";
const size = bytes => bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.ceil(bytes / 1024) + " KB";

async function request(path, options) {
  const response = await fetch(path, { cache: "no-store", ...options });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "Request failed. Please retry.");
  return data;
}

function Preview({ item, large }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span>Preview unavailable</span>;
  if (group(item) === "PDFs") return large ?
    <object type="application/pdf" data={url(item)} aria-label={filename(item)}>
      <a href={url(item)} target="_blank" rel="noreferrer">Open PDF</a>
    </object> : <strong>PDF</strong>;
  if (group(item) === "Videos") return !large ? <strong>MP4</strong> : <video muted={!large} controls={large} preload="metadata"
    playsInline src={url(item)} onError={() => setFailed(true)} />;
  // Authenticated previews must go directly to the private endpoint with session cookies.
  // eslint-disable-next-line @next/next/no-img-element
  return <img loading="lazy" src={large ? url(item) : url(item)+"&thumb=1"} alt={item.alt_text} onError={() => setFailed(true)} />;
}

function Details({ item, close, refresh }) {
  const dialog = useRef(null);
  const [confirming, confirm] = useState(false);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [crop, setCrop] = useState(item.default_crop || null);
  const [adjust, openCrop] = useState(false);
  const [alt, setAlt] = useState(item.alt_text);
  const dirty = alt !== item.alt_text || JSON.stringify(crop) !== JSON.stringify(item.default_crop || null);
  useUnsavedChanges(dirty, saving ? "save" : null);
  function dismiss() {
    if (!saving && (!dirty || window.confirm("Discard unsaved media details?"))) close();
  }
  const links = usage(item);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  async function change(remove, alt) {
    setSaving(true);
    try {
      await request(url(item), remove ? { method: "DELETE" } : {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ alt_text: alt, ...(crop || item.default_crop ? { default_crop: crop } : {}) }),
      });
      close();
      refresh(remove ? "File removed." : "Media details saved.");
    } catch (error) {
      setMessage(error.message);
      setSaving(false);
      refresh();
    }
  }
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="file-title"
    onCancel={e => { e.preventDefault(); if (confirming && !saving) confirm(false); else dismiss(); }}>
    <div className={styles.row}>
      <h2 id="file-title">{filename(item)}</h2>
      <button disabled={saving} onClick={dismiss}>Close</button>
    </div>
    {item.mime_type.startsWith("image/") && !alt.trim() &&
      <p className={styles.hint}>Add a description for screen readers unless the image is decorative.</p>}
    {dirty && <small role="status">Unsaved changes</small>}
    {crop ? <div className={styles.framed} style={cropStyle(crop)}>
      {group(item) === "Videos" ?
        <Clip asset={{ src:url(item), alt:item.alt_text, crop }} /> :
        <CoverImage src={url(item)} crop={crop} alt={item.alt_text} />}
    </div> : <div className={styles.preview}><Preview item={item} large /></div>}
    <p>{item.mime_type} · {size(item.size_bytes)} {item.width && `· ${item.width} × ${item.height}`} · {new Date(item.created_at).toLocaleDateString()}</p>
    {group(item) !== "PDFs" && <button type="button" disabled={saving} onClick={() => openCrop(true)}>
      Default crop & size
    </button>}
    {adjust && <CropEditor src={url(item)} video={group(item) === "Videos"} value={crop}
      cancel={() => openCrop(false)} apply={value => { setCrop(value); openCrop(false); }} />}
    {crop && <small className={styles.hint}>Default for new placements. Existing projects keep their saved framing.</small>}
    <strong>Used in {links.length} {links.length === 1 ? "place" : "places"}</strong>
    {links.length > 0 && <ul>{links.map((link, i) => <li key={i}>{link}</li>)}</ul>}
    {message && <p role="alert">{message}</p>}
    {confirming ? <>
      <p role="alert">Permanently delete {filename(item)} from storage? This cannot be undone.</p>
      <div className={styles.row}>
        <button disabled={saving} onClick={() => confirm(false)}>Cancel</button>
        <button className={styles.danger} disabled={saving} aria-busy={saving} onClick={() => change(true)}>{saving ? "Deleting…" : "Delete permanently"}</button>
      </div>
    </> : <form onSubmit={e => { e.preventDefault(); change(false, e.currentTarget.elements.alt.value); }}>
      <label>Alt text<textarea name="alt" maxLength={500} value={alt} disabled={saving} onChange={e => setAlt(e.target.value)} rows={3} /></label>
      <div className={styles.row}>
        <button type="button" className={styles.danger} disabled={saving || !!links.length}
          onClick={() => confirm(true)}>{links.length ? "In use" : "Remove"}</button>
        <button disabled={saving} aria-busy={saving} className={styles.primary}>{saving ? "Saving…" : "Save details"}</button>
      </div>
    </form>}
  </dialog>;
}

export default function MediaLibrary({ initial }) {
  const picker = useRef(null);
  const [pending, setPending] = useState(null);
  const [revision, reload] = useState(0);
  const [result, setResult] = useState(initial);
  const [page, setPage] = useState(0);
  const items = result?.items;
  const [loadError, setLoadError] = useState("");
  const [errors, setErrors] = useState([]);
  const notify = useFeedback();
  const [progress, setProgress] = useState(null);
  useUnsavedChanges(false, progress ? "upload" : null);
  const [dragging, drag] = useState(false);
  const [selected, select] = useState(null);
  const [query, search] = useState("");
  const [filter, filterBy] = useState("All types");
  const [list, showList] = useState(false);
  useEffect(() => {
    if (initial && !revision) return;
    const controller = new AbortController();
    const params = new URLSearchParams({page:String(page),type:filter,q:query.trim()});
    const timer = setTimeout(() => {
      request(api+"?"+params, { signal:controller.signal }).then(data => {
        if (!controller.signal.aborted) setResult(data);
      }).catch(error => {
        if (!controller.signal.aborted) setLoadError(error.message);
      });
    }, query.trim() ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [initial, revision, page, filter, query]);

  function refresh(message = "", nextPage = 0) {
    if (message) notify(message);
    setLoadError("");
    setPage(nextPage);
    setResult(null);
    reload(n => n + 1);
  }

  async function add(files) {
    if (progress || !files.length) return;
    setErrors([]);
    notify(null);
    let count = 0;
    for (const file of files) {
      const report = percent => setProgress({ name: file.name, percent });
      report(0);
      try {
        let crop = null;
        if (file.type !== "application/pdf" && !problem(file.type, file.size)) {
          const src = URL.createObjectURL(file);
          try {
            crop = await new Promise(resolve => setPending({ src, video: file.type === "video/mp4", resolve }));
          } finally {
            setPending(null);
            URL.revokeObjectURL(src);
          }
          if (crop === undefined) continue;
        }
        await upload(file, report, crop);
        count++;
      } catch (error) {
        setErrors(old => [...old, file.name + " — " + error.message]);
      }
    }
    setProgress(null);
    if (count) {
      search("");
      filterBy("All types");
      refresh(`${count} ${count === 1 ? "file" : "files"} uploaded.`);
    }
  }

  return <section className={styles.library}>
    <div className={styles.row}>
      <div><small>Supabase Storage</small><h1>Media Library</h1></div>
      <input hidden ref={picker} type="file" multiple accept={Object.keys(formats).join(",")}
        onChange={e => { add(Array.from(e.target.files)); e.target.value = ""; }} />
      <button className={styles.primary} disabled={!!progress} onClick={() => picker.current.click()}>↑ Upload Media</button>
    </div>
    <button className={styles.drop} data-active={dragging} aria-disabled={!!progress}
      onClick={() => !progress && picker.current.click()}
      onDragOver={e => { e.preventDefault(); drag(true); }} onDragLeave={() => drag(false)}
      onDrop={e => { e.preventDefault(); drag(false); add(Array.from(e.dataTransfer.files)); }}>
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M7 18H6a5 5 0 0 1-1-10 7 7 0 0 1 13 1 4.5 4.5 0 0 1 0 9h-1M12 21V9m-5 5 5-5 5 5"/>
      </svg>
      <strong>Drop screenshots, videos, GIFs or PDFs here</strong>
      PNG, JPG, WebP up to 10 MB · GIF, MP4 up to 25 MB · PDF up to 5 MB
    </button>
    {progress && <div role="status">{progress.name} · {progress.percent >= 100 ? "Verifying…" : progress.percent + "%"}
      <progress value={progress.percent} max={100} /></div>}
    {errors.length > 0 && <div role="alert">{errors.map((error, i) => <p key={i}>{error}</p>)}
      <button onClick={() => { setErrors([]); refresh(); }}>Refresh library</button>
      <button onClick={() => setErrors([])}>Dismiss</button></div>}
    <div className={styles.tools}>
      <input type="search" placeholder="Search files, alt text or projects" aria-label="Search media"
        value={query} onChange={e => { search(e.target.value); refresh(); }} />
      <select aria-label="Filter media" value={filter} onChange={e => { filterBy(e.target.value); refresh(); }}>
        {["All types", "Images", "GIFs", "Videos", "PDFs"].map(type => <option key={type}>{type}</option>)}
      </select>
      <button aria-pressed={!list} onClick={() => showList(false)}>Grid</button>
      <button aria-pressed={list} onClick={() => showList(true)}>List</button>
    </div>
    {loadError && <div role="alert">{loadError} <button onClick={() => refresh()}>Retry</button></div>}
    {!items && !loadError && <LoadingState variant="gallery">Loading files…</LoadingState>}
    {items?.length === 0 && <p>{page || query || filter !== "All types" ? "No files match your search." : "Your library is empty. Upload a file to get started."}</p>}
    <div className={list ? styles.list : styles.grid}>
      {items?.map(item => <button className={styles.card} key={item.id} onClick={() => select(item)}>
        <span className={styles.thumb}><Preview item={item} /></span>
        <span className={styles.info}>
          <strong>{filename(item)}</strong>
          {item.mime_type.startsWith("image/") && !item.alt_text?.trim() &&
            <span className={styles.warning}>Missing alt text</span>}
          {item.width ? `${item.width} × ${item.height}` : item.mime_type} · {size(item.size_bytes)}
          <span>{item.default_crop && "Cropped · "}{usage(item).length ? `Used in ${usage(item).length}` : "Unused"} · View details ↗</span>
        </span>
      </button>)}
    </div>
    {(page > 0 || result?.more) && <nav className={styles.row} aria-label="Media pages">
      <button disabled={!page} onClick={() => refresh("",page-1)}>Previous</button>
      <span aria-live="polite">Page {page+1}</span>
      <button disabled={!result?.more} onClick={() => refresh("",page+1)}>Next</button>
    </nav>}
    {pending && <CropEditor key={pending.src} upload src={pending.src} video={pending.video}
      apply={pending.resolve} cancel={() => pending.resolve(undefined)} />}
    {selected && <Details item={selected} close={() => select(null)} refresh={refresh} />}
  </section>;
}
