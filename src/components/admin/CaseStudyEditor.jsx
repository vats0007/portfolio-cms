"use client";

import { ConfirmRemoval } from "./WorkspaceFeedback";

import { useEffect, useRef, useState } from "react";
import { initialSections, mediaView, sectionTemplate, templates } from "@/lib/case-study.mjs";
import { newBlock, copyBlock, paragraphs } from "@/lib/visuals.mjs";
import CropEditor from "./CropEditor";
import MediaPicker from "./MediaPicker";
import VisualBlock from "../projects/VisualBlock";
import { CoverImage, YouTube } from "../projects/VisualMedia";
import s from "./ProjectManager.module.css";

function move(items, index, offset) {
  const next = [...items];
  next.splice(index + offset, 0, ...next.splice(index, 1));
  return next;
}

export function Order({ items, index, change, label }) {
  return <div className={s.order}>
    {[-1, 1].map(d => <button key={d} type="button" disabled={!items[index + d]}
      aria-label={"Move " + label + (d === 1 ? " down" : " up")}
      onClick={() => change(move(items, index, d))}>{d === 1 ? "↓" : "↑"}</button>)}
  </div>;
}

export function fromFile(file) {
  if (file.youtube_id) return { ...file, media_id: null, media: null, crop: null };
  return { media_id: file.id, media: { mime_type: file.mime_type, alt_text: file.alt_text },
    crop: file.default_crop || null, youtube_id: null, start_seconds: null };
}

export function Attachment({ asset, update, remove, choose, block }) {
  const [crop, adjust] = useState(false);
  const video = asset.media?.mime_type === "video/mp4";
  const src = "/api/admin/media?id=" + asset.media_id;
  return <div className={s.entry}>
    {asset.youtube_id && <YouTube id={asset.youtube_id} start={asset.start_seconds} title={asset.caption} />}
    <div className={s.line}>
      {!asset.youtube_id && <>
        {video ? <video controls preload="metadata" src={src} /> :
          <div className={s.coverThumb}><CoverImage src={src} crop={asset.crop} alt={asset.media?.alt_text} /></div>}
        <button type="button" onClick={() => adjust(true)}>Crop & resize</button>
      </>}
      <button type="button" onClick={choose}>Replace</button>
      <ConfirmRemoval subject="this media placement" media onConfirm={remove}>Detach</ConfirmRemoval>
    </div>
    {crop && <CropEditor src={src} video={video} value={asset.crop} cancel={() => adjust(false)}
      apply={value => { adjust(false); update({ crop: value }); }} />}
    <div className={s.pair}>
      <label>Caption<input maxLength={1000} value={asset.caption || ""} onChange={e => update({ caption: e.target.value })} /></label>
      <label>{asset.youtube_id || video ? "Video title" : "Alt text"}<input maxLength={500} value={asset.alt_text || ""}
        placeholder={asset.media?.alt_text || ""} onChange={e => update({ alt_text: e.target.value })} /></label>
      {!video && !asset.youtube_id && !asset.alt_text?.trim() && !asset.media?.alt_text?.trim() &&
        <small>Missing image description. Add alt text unless this image is decorative.</small>}
      {!block && !asset.step_id && <label>Artwork size<select value={asset.layout} onChange={e => update({ layout: e.target.value })}>
        <option value="detail">Half width</option><option value="wide">Panorama</option><option value="full">Full width</option>
      </select></label>}
      <label className={s.check}><input type="checkbox" checked={asset.is_visible}
        onChange={e => update({ is_visible: e.target.checked })} /> Show media</label>
    </div>
  </div>;
}

function BlockPreview({ block, close }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  let parts;
  try { parts = paragraphs(block.text); } catch { parts = ["Check the links in your text."]; }
  return <dialog className={s.preview} ref={ref} aria-label="Preview layout" onCancel={close}>
    <button type="button" onClick={close}>Close preview</button>
    <VisualBlock block={{ ...block, paragraphs: parts,
      media: block.media_references.filter(r => r.is_visible).map(r => mediaView(r,true)) }} />
  </dialog>;
}

export function VisualFields({ block, update, choose, page = false }) {
  const [preview, setPreview] = useState(null);
  const refs = block.media_references;
  const setRefs = next => update({ media_references: next });
  const select = (key, label, options) => <label>{label}
    <select value={block[key]} onChange={e => update({ [key]:
      typeof block[key] === "number" ? Number(e.target.value) : e.target.value })}>
      {options.map(([value,title]) => <option key={value} value={value}>{title}</option>)}
    </select>
  </label>;
  return <>
    <label>{page ? "Heading" : "Subheading"}<input maxLength={160} value={block.heading} onChange={e => update({ heading:e.target.value })} /></label>
    <label>Paragraphs<textarea rows={5} value={block.text} onChange={e => update({ text:e.target.value })} /></label>
    <small>Leave a blank line between paragraphs. Use [link text](https://example.com) for a link.</small>
    <div className={s.pair}>
      {select("arrangement","Layout",[["above","Text above media"],["below","Media above text"],["left","Text left · Media right"],["right","Media left · Text right"]])}
      {["left","right"].includes(block.arrangement) && <>
        {select("text_width","Text / media",[[40,"40 / 60"],[50,"50 / 50"],[60,"60 / 40"]])}
        {select("alignment","Alignment",[["start","Top"],["center","Centre"],["end","Bottom"]])}
      </>}
      {select("columns_count","Gallery columns",[[1,"One"],[2,"Two"],[3,"Three"],[4,"Four"]])}
      {select("spacing","Spacing",[["compact","Compact"],["normal","Normal"],["airy","Airy"]])}
    </div>
    {refs.map((asset,j) => <div className={s.entry} key={asset.key}>
      <div className={s.line}><strong>Media {j+1}</strong><Order items={refs} index={j} change={setRefs} label="media" /></div>
      <Attachment asset={asset} block update={patch => setRefs(refs.map(r => r === asset ? { ...r, ...patch } : r))}
        remove={() => setRefs(refs.filter(r => r !== asset))}
        choose={() => choose(file => setRefs(refs.map(r => r === asset ? { ...r, ...fromFile(file), alt_text:null } : r)))} />
    </div>)}
    <div className={s.line}>
      <button type="button" onClick={() => choose(file => setRefs([...refs,{
        key: crypto.randomUUID(), is_visible:true, layout:"detail", ...fromFile(file),
      }]))}>＋ Add media</button>
      <button type="button" onClick={() => setPreview(block)}>Preview layout</button>
    </div>
    {preview && <BlockPreview block={preview} close={() => setPreview(null)} />}
  </>;
}

function ContentBlocks({ blocks, change, choose }) {
  const edit = (index, patch) => change(blocks.map((b,i) => index === i ? { ...b, ...patch } : b));
  return <section className={s.study}>
    <h3>Content blocks</h3>
    {blocks.map((block, i) => {
      return <details key={block.key} open={block.fresh}>
        <summary>{block.heading || "Block " + (i+1)} · {block.is_visible ? "Shown" : "Hidden"}</summary>
        <div className={s.block}>
          <div className={s.line}>
            <Order items={blocks} index={i} change={change} label={"block " + (i+1)} />
            <button type="button" onClick={() => edit(i,{ is_visible: !block.is_visible })}>{block.is_visible ? "Hide block" : "Show block"}</button>
            <button type="button" onClick={() => change([...blocks.slice(0,i+1),copyBlock(block),...blocks.slice(i+1)])}>Duplicate</button>
            <ConfirmRemoval subject={block.heading || "this block"} media
              onConfirm={() => change(blocks.filter(b => b !== block))}>Delete block</ConfirmRemoval>
          </div>
          <VisualFields block={block} update={patch => edit(i, patch)} choose={choose} />
        </div>
      </details>;
    })}
    <button type="button" onClick={() => change([...blocks,{ ...newBlock(),fresh:true }])}>＋ Add content block</button>
  </section>;
}

function textValue(value) {
  return Array.isArray(value) ? value.map(part => part.text).join("") : value || "";
}

function Section({ row, update, choose }) {
  const { content, media_references: refs, section_type: type } = row;
  const write = patch => update({ content: { ...content, ...patch } });
  const art = refs.filter(r => !r.step_id);
  const stepMedia = refs.filter(r => r.step_id);
  function attach(step, current) {
    choose(file => {
      const data = fromFile(file);
      update({ media_references: current ?
        refs.map(r => r === current ? { ...r, ...data, alt_text: null } : r) :
        [...refs, { ...data, key: crypto.randomUUID(), layout: "detail", is_visible: true, step_id: step }] });
    });
  }
  const attachment = asset => <Attachment asset={asset} choose={() => attach(asset.step_id, asset)}
    remove={() => update({ media_references: refs.filter(r => r !== asset) })}
    update={patch => update({ media_references: refs.map(r => r === asset ? { ...r, ...patch } : r) })} />;
  const group = type === "development-process" ? "steps" : "items";
  const blocks = content[group] || [];
  const noun = group === "steps" ? "step" : "item";
  const patchBlock = (i, patch) => write({ [group]: blocks.map((b, j) => i === j ? { ...b, ...patch } : b) });
  return <>
    <label>Heading<input maxLength={160} value={row.heading} onChange={e => update({ heading: e.target.value })} /></label>
    <div className={s.pair}>
      <label>Layout<select value={row.layout} onChange={e => update({ layout: e.target.value, pair_key: row.pair_key || "custom" })}>
        <option value="full">Full width</option><option value="split">Side by side</option><option value="gallery">Gallery</option>
      </select></label>
      {row.layout === "split" && <label>Pair name<input pattern="[a-z][a-z0-9\-]*" maxLength={64} required value={row.pair_key}
        onChange={e => update({ pair_key: e.target.value })} /><small>Adjacent sections with the same name share a row.</small></label>}
    </div>
    {type === "links" && <small>Uses the external links above.</small>}
    {type === "results" && <small>Uses Results and Critical reception above unless you override the results text.</small>}
    {type === "contributions" && <small>Leave blank to reuse the linked contributions above.</small>}
    <label>Section text<textarea rows={4} value={textValue(content.body)} onChange={e => write({ body: e.target.value })} /></label>
    {blocks.map((block, i) => {
      const asset = stepMedia.find(ref => ref.step_id === block.id);
      return <div className={s.block} key={block.id}>
        <div className={s.line}><strong>{noun} {i + 1}</strong>
          <Order items={blocks} index={i} label={noun} change={next => write({ [group]: next })} />
          <ConfirmRemoval subject={noun + " " + (i+1)} media={!!asset} onConfirm={() => update({
            content: { ...content, [group]: blocks.filter(b => b !== block) },
            media_references: refs.filter(r => r.step_id !== block.id),
          })}>Remove {noun}</ConfirmRemoval>
        </div>
        <label>Title<input value={block.title || ""} maxLength={160} onChange={e => patchBlock(i, { title: e.target.value })} /></label>
        <label>Description<textarea rows={3} value={textValue(block.body)} onChange={e => patchBlock(i, { body: e.target.value })} /></label>
        {group === "steps" && (asset ? attachment(asset) :
          <button type="button" onClick={() => attach(block.id)}>Choose step media</button>)}
      </div>;
    })}
    {(!["gallery","links"].includes(type) || blocks.length > 0) &&
      <button type="button" onClick={() => write({ [group]: [...blocks, { id: crypto.randomUUID() }] })}>＋ Add {noun}</button>}
    <ContentBlocks blocks={row.blocks || []} change={blocks => update({ blocks })} choose={choose} />
    {art.map((asset, i) => <div key={asset.key} className={s.block}>
      <div className={s.line}>Artwork {i + 1}
        <Order items={art} index={i} label="artwork" change={next => update({ media_references: [...next, ...stepMedia] })} />
      </div>{attachment(asset)}
    </div>)}
    <button type="button" onClick={() => attach(null)}>＋ Add artwork or video</button>
  </>;
}

export default function CaseStudyEditor({ project, changed }) {
  const [rows, storeRows] = useState(() => initialSections(project?.project_sections));
  function setRows(next) { changed(); storeRows(next); }
  const [type, setType] = useState("custom");
  const [picking, setPicking] = useState(false);
  const dialog = useRef(null);
  const onPick = useRef(null);
  function choose(callback) {
    onPick.current = callback;
    setPicking(true);
  }
  return <section id="case-study" className={s.study}>
    <h2>Case study sections</h2>
    <small>Empty sections are skipped. Save the project to apply changes.</small>
    <input type="hidden" name="sections" value={JSON.stringify(rows)} />
    {rows.map((row, i) => {
      const update = patch => setRows(rows.map(r => r === row ? { ...r, ...patch } : r));
      return <details key={row.key}>
        <summary>{i + 1}. {row.heading || "Untitled"} · {row.is_visible ? "Shown" : "Hidden"}</summary>
        <div className={s.block}>
          <div className={s.line}>
            <Order items={rows} index={i} label={row.heading} change={setRows} />
            <button type="button" onClick={() => update({ is_visible: !row.is_visible })}>{row.is_visible ? "Hide" : "Show"}</button>
            <ConfirmRemoval subject={row.heading || "this section"} media
              onConfirm={() => setRows(rows.filter(r => r !== row))}>Delete section</ConfirmRemoval>
          </div>
          <Section row={row} update={update} choose={choose} />
        </div>
      </details>;
    })}
    <div className={s.line}>
      <select aria-label="Section type" value={type} onChange={e => setType(e.target.value)}>
        {templates.map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select>
      <button type="button" onClick={() => setRows([...rows, { ...sectionTemplate(templates.find(t => t[0] === type)), key: crypto.randomUUID() }])}>＋ Add section</button>
    </div>
    {picking && <MediaPicker dialog={dialog} pick={file => {
      setPicking(false);
      if (file) onPick.current(file);
    }} />}
  </section>;
}
