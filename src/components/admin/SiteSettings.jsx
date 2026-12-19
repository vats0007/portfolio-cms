"use client";

import SharePreview from "./SharePreview";

import { ConfirmRemoval, useFeedback } from "./WorkspaceFeedback";

import useUnsavedChanges from "./useUnsavedChanges";

import { useCallback, useEffect, useState } from "react";
import { publishSettings } from "@/app/admin/(workspace)/settings/actions";
import { filename } from "@/lib/media.mjs";
import { upload } from "@/lib/upload.mjs";
import s from "./ProjectManager.module.css";

function Toggle({ children, checked, change }) {
  return <label className={s.check}><input type="checkbox" checked={checked}
    onChange={event => change(event.target.checked)} /><span>{children}</span></label>;
}

function Collection({ items, change, profile = false }) {
  const label = profile ? "profile" : "skill group";
  function add() {
    const fields = profile ? { name:"", url:"", showInMenu:true } : { title:"", skills:[] };
    change([...items, { ...fields, visible:true, key:crypto.randomUUID() }]);
  }
  function move(index, delta) {
    const copy = [...items];
    copy.splice(index + delta, 0, ...copy.splice(index,1));
    change(copy);
  }
  return <>
    {items.map((item,i) => {
      const update = fields => change(items.map(entry => entry === item ? {...entry,...fields} : entry));
      return <div className={s.entry} key={item.key}>
        <div className={s.line}>
          <strong>{profile ? "Profile" : "Skill group"} {i+1}</strong>
          <div className={s.order}>
            <button type="button" aria-label={`Move ${label} ${i+1} up`} disabled={!i} onClick={() => move(i,-1)}>↑</button>
            <button type="button" aria-label={`Move ${label} ${i+1} down`} disabled={i===items.length-1} onClick={() => move(i,1)}>↓</button>
          </div>
        </div>
        {profile ? <div className={s.pair}>
          <label>Name<input value={item.name} onChange={e => update({name:e.target.value})} /></label>
          <label>HTTPS address<input type="url" placeholder="https://" value={item.url ?? ""}
            onChange={e => update({url:e.target.value})} /></label>
        </div> : <>
          <label>Category<input value={item.title} onChange={e => update({title:e.target.value})} /></label>
          <label>Skills, one per line<textarea rows={4} value={item.skills.join("\n")}
            onChange={e => update({skills:e.target.value.split("\n")})} /></label>
        </>}
        <div className={s.visibilityActions}>
          <Toggle checked={item.visible} change={visible => update({visible})}>Show {label}</Toggle>
          {profile && <Toggle checked={item.showInMenu !== false} change={showInMenu => update({showInMenu})}>Include in mobile menu</Toggle>}
          <ConfirmRemoval subject={item.name || item.title || label + " " + (i+1)}
            onConfirm={() => change(items.filter(entry => entry !== item))}>Remove {label}</ConfirmRemoval>
        </div>
      </div>;
    })}
    <button type="button" onClick={add}>+ Add {label}</button>
  </>;
}

async function documents() {
  const response = await fetch("/api/admin/media?view=pdf", { cache:"no-store" });
  if (!response.ok) throw Error("Unable to load PDFs. Refresh to retry.");
  return response.json();
}

export default function SiteSettings({ initial, documentsList, origin }) {
  const [form,setForm] = useState(() => ({
    ...initial,
    social_profiles:initial.social_profiles.map((p,key) => ({...p,key,visible:p.visible ?? !!p.url})),
    skill_categories:initial.skill_categories.map((g,key) => ({...g,key,visible:g.visible !== false})),
  }));
  const [files,setFiles] = useState(documentsList ?? []);
  const notify = useFeedback();
  const [task,setTask] = useState(null);
  const busy = !!task;
  const [dirty, mark] = useState(false);
  useUnsavedChanges(dirty, task);
  const [error,setError] = useState("");
  const fail = useCallback(message => {
    setError(message);
    notify(message, true);
  }, [notify]);
  const [status,setStatus] = useState(initial.is_published ? "Published" : "Using portfolio defaults");
  useEffect(() => {
    if (documentsList) return;
    let active = true;
    documents().then(list => { if (active) setFiles(list); })
      .catch(err => { if (active) fail(err.message); });
    return () => { active = false; };
  },[documentsList,fail]);
  function update(fields) {
    mark(true);
    setForm(old => ({...old,...fields}));
    setStatus("Unpublished changes");
    setError("");
  }
  function field(key,label,type="text") {
    const props = {value:form[key] ?? "", onChange:e => update({[key]:e.target.value})};
    return <label>{label}{type==="textarea" ? <textarea {...props} rows={3} /> : <input type={type} {...props} />}</label>;
  }
  function toggle(key,label) {
    return <Toggle checked={form[key]} change={value => update({[key]:value})}>{label}</Toggle>;
  }
  async function replace(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (file.type !== "application/pdf") return fail("Choose a PDF document.");
    setStatus("Uploading PDF…");
    setTask("upload");
    setError("");
    try {
      const path = await upload(file, percent => setStatus("Uploading " + percent + "%"), null);
      update({resume_path:path});
      setFiles(await documents());
      notify("PDF uploaded. Save and publish to use this résumé.");
    } catch (err) {
      fail(err.message);
      setStatus("Review your résumé selection before publishing");
    } finally { setTask(null); }
  }
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    notify(null);
    setTask("save");
    setError("");
    try {
      const result = await publishSettings(form.updated_at, form);
      if (result.error) return fail(result.error);
      setForm(old => ({...old,updated_at:result.version}));
      mark(false);
      setStatus("Published");
      notify("Site settings published.");
    } catch { fail("Unable to confirm publication. Refresh to check the saved settings."); }
    finally { setTask(null); }
  }
  const current = files.find(item => item.storage_path === form.resume_path);
  return <form className={s.manager} onSubmit={save}>
    <header><small>Portfolio / Global</small><h1>Site Settings</h1>
      {dirty && <span className={s.badge}>Unsaved changes</span>}
      <p>Publish shared details across the portfolio. Use the Section Editor to hide entire sections on individual pages.</p>
    </header>
    <fieldset className={s.panel} disabled={busy}>
      <h2>Identity & contact</h2>
      <div className={s.pair}>{field("full_name","Full name")}{field("designation","Designation")}</div>
      <small>A custom homepage headline stays in place, with your designation above it.</small>
      {field("email","Contact email","email")}
      {toggle("email_visible","Show email publicly")}
    </fieldset>
    <fieldset className={s.panel} disabled={busy}>
      <h2>Social profiles</h2>
      {toggle("profiles_visible","Enable public profiles")}
      <small>Enable public profiles and select Show profile for each link you want visitors to see.</small>
      <Collection profile items={form.social_profiles} change={social_profiles => update({social_profiles})} />
    </fieldset>
    <fieldset className={s.panel} disabled={busy}>
      <h2>Skills & technologies</h2>
      <Collection items={form.skill_categories} change={skill_categories => update({skill_categories})} />
    </fieldset>
    <fieldset className={s.panel} disabled={busy}>
      <h2>Résumé</h2>
      <label>Library PDF<select value={form.resume_path ?? ""} onChange={e => update(e.target.value ?
        {resume_path:e.target.value} : {resume_path:null,resume_visible:false})}>
        <option value="">No résumé</option>
        {!current && form.resume_path && <option value={form.resume_path}>{form.resume_path}</option>}
        {files.map(file => <option key={file.id} value={file.storage_path}>{filename(file)} · {file.id.slice(0,8)}</option>)}
      </select></label>
      {current && <a target="_blank" rel="noopener" href={"/api/admin/media?id=" + current.id}>Preview selected PDF ↗</a>}
      {task === "upload" && <p role="status">{status}</p>}
      <label>Upload a new PDF (up to 5 MB)<input type="file" accept="application/pdf" onChange={replace} /></label>
      <small>Uploads go directly to the Media Library. Publishing changes the public selection and keeps previous files in the library.</small>
      {toggle("resume_visible","Show résumé publicly")}
    </fieldset>
    <fieldset className={s.panel} disabled={busy}>
      <h2>Footer & search</h2>
      {field("footer_text","Copyright text")}
      <small>The year is automatic. [Your Name] follows your full name. Leave blank to hide the copyright line.</small>
      {field("site_title","Site title")}
      {field("seo_description","Default search description","textarea")}
      <SharePreview site={{origin,title:form.site_title,description:form.seo_description,name:form.full_name,designation:form.designation}}
        path="/" image={form.share_image_id} change={share_image_id => update({share_image_id})} />
    </fieldset>
    <div className={s.line}>
      {error ? <p role="alert">{error}</p> : <p role="status">{status}</p>}
      <button className={s.primary} type="submit" disabled={busy} aria-busy={busy}>{task === "save" ? "Saving…" : "Save & publish"}</button>
    </div>
  </form>;
}
