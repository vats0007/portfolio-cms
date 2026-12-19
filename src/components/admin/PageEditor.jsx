"use client";

import { ConfirmRemoval, useFeedback } from "./WorkspaceFeedback";

import useUnsavedChanges, { canLeave } from "./useUnsavedChanges";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveSections } from "@/app/admin/(workspace)/sections/actions";
import { homeSectionHint } from "@/lib/home-sections.mjs";
import { editableSections, pages } from "@/lib/page-sections.mjs";
import { newBlock } from "@/lib/visuals.mjs";
import MediaPicker from "./MediaPicker";
import { Attachment, fromFile, Order, VisualFields } from "./CaseStudyEditor";
import s from "./ProjectManager.module.css";
import styles from "./PageEditor.module.css";

function AboutArtwork({ row, update }) {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  const asset = row.media_references[0];
  return <div className={s.entry}>
    <h3>About artwork</h3>
    {asset ? <Attachment asset={asset} block
      update={patch => update({media_references:[{...asset,...patch}]})}
      remove={() => update({media_references:[]})}
      choose={() => setOpen(true)} /> :
      <button type="button" onClick={() => setOpen(true)}>Choose About image</button>}
    {open && <MediaPicker imagesOnly dialog={dialog} pick={file => {
      setOpen(false);
      if (file) update({media_references:[{
        ...fromFile(file), layout:"detail", is_visible:asset?.is_visible ?? true,
        caption:asset?.caption ?? "", key:crypto.randomUUID(),
      }]});
    }} />}
  </div>;
}

function Builtin({ row, update }) {
  const entries = row.content.entries;
  const setEntries = next => update({ content:{ entries:next } });
  return <>
    <label>Section heading<input maxLength={160} value={row.heading} onChange={e => update({ heading:e.target.value })} /></label>
    {row.content.paragraphs || "text" in row.content ?
      <label>Body copy<textarea rows={5} value={row.text} onChange={e => update({ text:e.target.value })} />
        {row.content.paragraphs && <small>Separate paragraphs with a blank line.</small>}
      </label> : !entries && <small>This section uses shared content. Edit its heading and visibility here.</small>}
    {row.section_type === "about_intro" && <AboutArtwork row={row} update={update} />}
    {entries?.map((entry,i) => <div className={s.block} key={i}>
      <div className={s.line}><strong>Experience {i+1}</strong>
        <Order items={entries} index={i} change={setEntries} label={"experience "+(i+1)} />
        <ConfirmRemoval subject={"experience " + (i+1)} disabled={entries.length===1} onConfirm={() => setEntries(entries.filter((_,j) => j !== i))}>Remove</ConfirmRemoval>
      </div>
      {["role","studio","dates","summary"].map(key => <label key={key}>{key[0].toUpperCase()+key.slice(1)}
        <textarea rows={key==="summary" ? 3 : 1} value={entry[key]} onChange={e =>
          setEntries(entries.map((item,j) => i === j ? { ...item,[key]:e.target.value } : item))} />
      </label>)}
    </div>)}
    {entries && <button type="button" onClick={() => setEntries([...entries,{role:"",studio:"",dates:"",summary:""}])}>＋ Add experience</button>}
  </>;
}

export default function PageEditor({ page, sources }) {
  const router = useRouter();
  const notify = useFeedback();
  const [rows,setRows] = useState(() => editableSections(page.page_sections));
  const [dirty,mark] = useState(false);
  const [busy,start] = useTransition();
  const [error,report] = useState("");
  const [picking,pick] = useState(null);
  const dialog = useRef(null);
  const bottom = useRef(null);
  const change = next => { setRows(next); mark(true); report(""); };
  useUnsavedChanges(dirty, busy ? "save" : null);
  function fail(message) {
    report(message);
    notify(message, true);
  }
  function save() {
    notify(null);
    report("");
    start(async () => {
      try {
        const result = await saveSections(page.id,page.updated_at,rows);
        if (result.error) return fail(result.error);
        notify(pages[page.slug] + " sections published.");
        mark(false);
        router.refresh();
      } catch { fail("Connection interrupted. Reload to check whether the page was saved."); }
    });
  }
  return <div className={s.manager}>
    <header className={s.line}>
      <div><small>Portfolio CMS</small><h1>Section Editor</h1></div>
      <a href={page.slug} target="_blank" rel="noreferrer">View public page ↗</a>
    </header>
    <div className={s.line} aria-label="Choose a page">
      {Object.entries(pages).map(([slug,label]) => <button key={slug} disabled={busy}
        aria-pressed={page.slug===slug} className={page.slug===slug ? s.primary : undefined}
        onClick={() => {
          if (slug !== page.slug && canLeave())
            router.push("/admin/sections?page="+encodeURIComponent(slug));
        }}>{label}</button>)}
    </div>
    <div className={styles.bar}>
      <div className={s.line}>
        <span role="status">{busy ? "Saving…" : dirty ? "Unsaved changes" : page.is_visible ? "Published" : "First save publishes this page"}</span>
        <button disabled={busy} onClick={() => {
          change([...rows,{ ...newBlock(),section_type:"text",content:{},fresh:true }]);
          requestAnimationFrame(() => bottom.current?.lastElementChild?.scrollIntoView({ block:"center" }));
        }}>＋ Add Section</button>
        <button className={s.primary} aria-busy={busy} disabled={busy || (!dirty && page.is_visible)} onClick={save}>{busy ? "Saving…" : "Save Sections"}</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
    <fieldset disabled={busy} ref={bottom} className={styles.sections}>
      {rows.map((row,i) => {
        const custom = row.section_type === "text";
        const hint = homeSectionHint(row, sources);
        const update = patch => change(rows.map(r => row === r ? { ...r,...patch } : r));
        return <section key={row.key} className={styles.section}>
          <div className={s.line}>
            <small>{String(i+1).padStart(2,"0")} · {custom ? "Custom section" : row.section_type.replaceAll("_"," ")}</small>
            <div className={s.line}>
              <button aria-label={(row.is_visible ? "Hide " : "Show ") + row.heading} onClick={() => update({ is_visible:!row.is_visible })}>
                {row.is_visible ? "Hide" : "Show"}
              </button>
              <Order items={rows} index={i} label={row.heading} change={change} />
              {custom && <ConfirmRemoval subject={row.heading || "this section"} media
                onConfirm={() => change(rows.filter(r => r !== row))}>Delete</ConfirmRemoval>}
            </div>
          </div>
          {hint && <p className={styles.hint}>{hint}</p>}
          <details open={row.fresh}>
            <summary>{row.heading || "New section"}{!row.is_visible && <small> · Hidden</small>}</summary>
            <div className={s.entry}>
              {custom ? <VisualFields block={row} update={update} page choose={callback => pick(() => callback)} /> :
                <Builtin row={row} update={update} />}
            </div>
          </details>
        </section>;
      })}
    </fieldset>
    {picking && <MediaPicker dialog={dialog} pick={file => {
      if (file) picking(file);
      pick(null);
    }} />}
  </div>;
}
