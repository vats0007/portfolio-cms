"use client";

import SharePreview from "./SharePreview";

import { ConfirmRemoval, useFeedback } from "./WorkspaceFeedback";

import useUnsavedChanges from "./useUnsavedChanges";

import LoadingState from "@/components/ui/LoadingState";


import { CoverImage } from "../projects/VisualMedia";
import CropEditor from "./CropEditor";
import CaseStudyEditor from "./CaseStudyEditor";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { changeProject } from "@/app/admin/(workspace)/projects/actions";
import { details, slugify } from "@/lib/project-editor.mjs";
import { filename } from "@/lib/media.mjs";
import s from "./ProjectManager.module.css";

const base = "/admin/projects";

function Artwork({ id }) {
  // The admin endpoint requires the browser's session cookie.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={"/api/admin/media?thumb=1&id=" + id} alt="" loading="lazy" />;
}

function Cover({ project, changed, setCover }) {
  const [crop, setCrop] = useState(project?.cover_crop || null);
  const [adjust, openCrop] = useState(false);
  const [path, choose] = useState(project?.cover_path || "");
  const [images, setImages] = useState([]);
  const [error, setError] = useState("");
  const dialog = useRef(null);
  const selected = images.find(item => item.storage_path === path);
  const id = selected?.id || project?.media?.id;
  const [loading, setLoading] = useState(false);
  async function open() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/media?view=images", { cache: "no-store" });
      if (!response.ok) throw Error();
      const items = await response.json();
      setImages(items.filter(item => item.mime_type.startsWith("image/")));
      dialog.current?.showModal();
    } catch {
      setError("Could not load the library. Check your session and try again.");
    } finally { setLoading(false); }
  }
  return <section className={s.cover}>
    <h3>Cover artwork</h3>
    <input name="cover_crop" type="hidden" value={JSON.stringify(crop)} />
    {id && path && <button type="button" onClick={() => openCrop(true)}>Crop & resize cover</button>}
    {adjust && <CropEditor src={"/api/admin/media?id=" + id} value={crop} cancel={() => openCrop(false)}
      apply={value => { changed(); setCrop(value); openCrop(false); }} />}
    <input name="cover_path" type="hidden" value={path} />
    {path && <div className={s.line}>{id && (crop ? <div className={s.coverThumb}><CoverImage src={"/api/admin/media?id=" + id}
      crop={crop} alt="Cover crop" /></div> : <Artwork id={id} />)}{path.split("/").at(-1)}</div>}
    <div className={s.line}>
      <button type="button" disabled={loading} onClick={open}>{path ? "Replace artwork" : "Choose artwork"}</button>
      {path && <ConfirmRemoval subject="the cover artwork" media onConfirm={() => { changed(); setCover(null); choose(""); }}>Remove</ConfirmRemoval>}
      <a href="/admin/media" target="_blank" rel="noreferrer">Upload in library ↗</a>
    </div>
    {error && <p role="alert">{error}</p>}
    {loading && <LoadingState variant="inline">Loading artwork…</LoadingState>}
    {path && <label>Cover alt text<input key={path} name="image_alt" maxLength={500}
      defaultValue={path === project?.cover_path ? project.image_alt || "" : selected?.alt_text || ""} /></label>}
    <dialog ref={dialog} aria-label="Choose artwork">
      <div className={s.line}><h2>Choose artwork</h2><button type="button" onClick={() => dialog.current.close()}>Close</button></div>
      {!images.length && <p>Upload an image in the media library first.</p>}
      <div className={s.gallery}>{images.map(item =>
        <button type="button" key={item.id} onClick={() => { changed(); setCover(item.id); setCrop(item.default_crop || null); choose(item.storage_path); dialog.current.close(); }}>
          <Artwork id={item.id} />{filename(item)}
        </button>)}</div>
    </dialog>
  </section>;
}

function Entries({ name, title, items, changed }) {
  const links = name === "external_links";
  const [rows, storeRows] = useState(() => items?.length ? items.map((item, i) => ({ ...item, key: i })) : [{ key: 0 }]);
  function setRows(next) { changed(); storeRows(next); }
  return <section className={s.entries}>
    <h3>{title}</h3>
    {!links && <small>Blocks flow together. Add an optional URL to turn a block into a link.</small>}
    {rows.map((row, i) => <div className={s.entry} key={row.key}>
      <input type="hidden" name={name + "_id"} defaultValue={row.id || ""} />
      <textarea aria-label={title + " " + (i + 1)} rows={links ? 1 : 3} name={name + "_text"}
        maxLength={links ? 160 : 20000} placeholder={links ? "Link label" : "Write here…"} defaultValue={row.text || row.label} />
      <div className={s.line}>
        <input type="url" name={name + "_url"} maxLength={2048} aria-label={title + " URL " + (i + 1)}
          placeholder="https://…" defaultValue={row.url} />
        <ConfirmRemoval subject={title + " entry " + (i+1)} onConfirm={() => setRows(rows.filter(r => r !== row))}>Remove</ConfirmRemoval>
      </div>
    </div>)}
    <button type="button" onClick={() => setRows([...rows, { key: crypto.randomUUID() }])}>＋ Add {links ? "link" : "block"}</button>
  </section>;
}

function Editor({ site, project, next, run, busy, error, dirty, changed }) {
  const [preview, setPreview] = useState(() => ({title:project?.title || "",description:project?.description || "",
    seo_title:project?.seo_title || "",seo_description:project?.seo_description || ""}));
  const [image,setImage] = useState(project?.share_image_id || null);
  const [cover,setCover] = useState(project?.media?.id || null);
  const [slug, setSlug] = useState(project?.slug || "");
  const [status, setStatus] = useState(project?.status || "draft");
  const customSlug = useRef(!!project);
  return <form className={s.manager} onChange={event => {
    const { name, value } = event.target;
    if (name && !event.target.closest("dialog")) {
      changed();
      if (Object.hasOwn(preview,name)) setPreview(old => ({...old,[name]:value}));
    }
  }} onSubmit={event => {
    event.preventDefault();
    run("save", project, new FormData(event.currentTarget));
  }}>
    <Link href={base}>← Back to Projects</Link>
    <header className={s.line}>
      <h1>{project ? "Edit Project" : "Create Project"}</h1>
      {dirty && <span role="status" className={s.badge}>Unsaved changes</span>}
      <button className={s.primary} disabled={busy} aria-busy={busy}>{busy ? "Saving…" : project ? "Save Changes" : "Create Project"}</button>
    </header>
    {error && <p role="alert">{error}</p>}
    <div className={s.editor}>
      <fieldset disabled={busy} className={s.panel}>
        <h2>Project Details</h2>
        <div className={s.pair}>
          <label>Project title<input required name="title" maxLength={160} defaultValue={project?.title}
            onChange={e => { if (!customSlug.current) setSlug(slugify(e.target.value)); }} /></label>
          <label>URL slug<input required name="slug" maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={slug}
            onChange={e => { customSlug.current = !!e.target.value; setSlug(e.target.value); }} /></label>
        </div>
        <label>Description<textarea rows={5} required={status === "published"} name="description" maxLength={20000} defaultValue={project?.description} /></label>
        <Cover setCover={setCover} changed={changed} project={project} />
        <div className={s.pair}>
          {Object.entries(details).map(([key, [label, max]]) =>
            <label key={key}>{label}<input name={key} maxLength={max} defaultValue={project?.[key] || ""} /></label>)}
          {["tools", "platforms"].map(key => <label key={key}>{key === "tools" ? "Tools" : "Platforms"} · one per line
            <textarea name={key} rows={3} defaultValue={project?.[key].join("\n")} /></label>)}
          <label>Release year<input name="release_year" type="number" min="1900" max="9999" defaultValue={project?.release_year || ""} /></label>
        </div>
        <Entries changed={changed} title="Contributions" name="contributions" items={project?.contributions} />
        <Entries changed={changed} title="Critical reception" name="critical_reception" items={project?.critical_reception} />
        <label>Results<textarea rows={4} name="results" maxLength={10000} defaultValue={project?.results || ""} /></label>
        <label>Development process URL<input type="url" name="development_process_url" maxLength={2048} defaultValue={project?.development_process_url || ""} /></label>
        <Entries changed={changed} title="External links" name="external_links" items={project?.external_links} />
        <h2>Search & sharing</h2>
        <label>Search title (optional)<input name="seo_title" maxLength={160} defaultValue={preview.seo_title}
          placeholder={preview.title ? preview.title+" | "+site.title : site.title} /></label>
        <label>Search description (optional)<textarea name="seo_description" rows={3} maxLength={500}
          defaultValue={preview.seo_description} placeholder="Uses the project description by default" /></label>
        <input type="hidden" name="share_image_id" value={image || ""} />
        <SharePreview site={site} project={preview} path={"/projects/"+slug} image={image} cover={cover}
          change={id => { changed(); setImage(id); }} />
        <CaseStudyEditor changed={changed} project={project} />
      </fieldset>
      <fieldset className={s.panel} disabled={busy}>
        <h2>Publishing</h2>
        {dirty && <small>Unsaved changes</small>}
        <a href="#case-study">Edit case study sections ↓</a>
        {project && <Link href={base + "/preview/" + project.id} target="_blank">Preview saved project ↗</Link>}
        <label>Project status<select name="status" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="draft">Draft</option><option value="published">Published</option>
        </select></label>
        <small>{status === "published" ? "Saving publishes the project and its visible sections." : "Drafts are private."}</small>
        <label className={s.check}><input type="checkbox" name="is_featured" defaultChecked={project?.is_featured} /> Featured on homepage</label>
        <label>Display order<input required name="display_order" type="number" min="1" max="2147483647" defaultValue={project?.display_order || next} /></label>
        <small>Use a unique position or swap projects in the list.</small>
        <button className={s.primary} disabled={busy} aria-busy={busy}>{busy ? "Saving…" : project ? "Save Changes" : "Create Project"}</button>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </div>
  </form>;
}

export default function ProjectManager({ site, projects, editing, project }) {
  const router = useRouter();
  const notify = useFeedback();
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const [dirty, mark] = useState(false);
  useUnsavedChanges(dirty, editing && busy ? "save" : null);
  const [target, setTarget] = useState(null);
  const modal = useRef(null);
  const [filter, setFilter] = useState("");
  const [query, search] = useState("");
  const visible = projects.filter(p => (!filter || p.status === filter) &&
    [p.title, p.slug, p.engine].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  function run(action, item, payload) {
    if (busy) return;
    notify(null);
    setError("");
    start(async () => {
      try {
        const result = await changeProject(action, item && {
          id: item.id, updated_at: item.updated_at, display_order: item.display_order,
        }, payload);
        if (result) {
          setError(result);
          notify(result, true);
          if (editing) window.scrollTo(0, 0);
        } else if (editing) {
          notify(payload.get("status") === "published" ? "Project published." : "Project saved as a draft.");
          mark(false);
          router.replace(base);
        }
        else {
          notify(action === "delete" ? "Project deleted. Library files kept." : "Project order updated.");
          router.refresh();
        }
      } catch {
        const message = "Connection interrupted. Refresh to confirm the change.";
        setError(message);
        notify(message, true);
      }
      modal.current?.close();
      setTarget(null);
    });
  }
  if (editing) return <Editor site={site} dirty={dirty} changed={() => mark(true)} project={project}
    next={(projects.at(-1)?.display_order || 0) + 1} run={run} busy={busy} error={error} />;
  return <div className={s.manager}>
    <header className={s.line}>
      <div><small>Portfolio CMS</small><h1>Projects</h1></div>
      <Link className={s.primary} href={base + "?edit=new"}>＋ Create Project</Link>
    </header>
    <div className={s.line}>
      <input type="search" aria-label="Find projects" placeholder="Search by title, slug or engine" value={query} onChange={e => search(e.target.value)} />
      <select aria-label="Filter projects" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option>
      </select>
    </div>
    {error && <p role="alert">{error}</p>}
    {busy && !target && <LoadingState variant="inline">Updating project order…</LoadingState>}
    {!visible.length && <p>{projects.length ? "No projects match your search." : "No projects yet. Create your first draft to get started."}</p>}
    {visible.length > 0 && <section className={s.table} aria-label="Projects">
      <div className={s.head}><span>Order</span><span>Project</span><span>Status</span><span>Engine</span><span>Actions</span></div>
      {visible.map((p, i) => <article className={s.row} key={p.id}>
        <div className={s.order}>{p.display_order}
          {[-1, 1].map(direction => <button key={direction} disabled={busy || !!filter || !!query || !visible[i + direction]}
            aria-label={"Move " + p.title + (direction < 0 ? " up" : " down")}
            onClick={() => run("swap", p, visible[i + direction])}>{direction < 0 ? "↑" : "↓"}</button>)}
        </div>
        <div className={s.title}>
          {p.media && <Artwork id={p.media.id} />}
          <div><h2>{p.title}</h2><small>{p.status === "published" ? <Link href={"/projects/" + p.slug} target="_blank">/projects/{p.slug} ↗</Link> : "/projects/" + p.slug}</small>
            <div><Link href={base + "/preview/" + p.id} target="_blank">Preview ↗</Link></div></div>
        </div>
        <span className={s.badge} data-status={p.status}>{p.status}{p.is_featured && " ★"}</span>
        <span>{p.engine || "—"}</span>
        <div className={s.actions}>
          <Link href={base + "?edit=" + p.id}>Edit</Link>
          <button disabled={busy} className={s.danger} onClick={() => { setTarget(p); modal.current.showModal(); }}>Delete</button>
        </div>
      </article>)}
    </section>}
    <dialog ref={modal} aria-label="Delete project" onClose={() => setTarget(null)} onCancel={e => { if (busy) e.preventDefault(); }}>
      <h2>Delete {target?.title}?</h2>
      <p>This permanently deletes the project and its case study sections. Files stay in the media library.</p>
      <div className={s.line}>
        <button disabled={busy} onClick={() => modal.current.close()}>Cancel</button>
        <button disabled={busy} className={s.danger} aria-busy={busy} onClick={() => run("delete", target)}>{busy ? "Deleting…" : "Delete Project"}</button>
      </div>
    </dialog>
  </div>;
}
