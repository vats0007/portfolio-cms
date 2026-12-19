"use client";

import useUnsavedChanges from "./useUnsavedChanges";

import { useEffect, useRef, useState } from "react";
import { centered, clamp, pan, presets } from "@/lib/visuals.mjs";
import s from "./CropEditor.module.css";

function ratioOf(label) {
  const [w,h] = label.split(":").map(Number);
  return w/h;
}

export default function CropEditor({ src, video, value, apply, cancel, upload = false }) {
  const dialog = useRef(null);
  const drag = useRef(null);
  const [natural, measure] = useState(null);
  const [error, setError] = useState("");
  const [mode, switchMode] = useState("desktop");
  const [settings, setSettings] = useState(value || {});
  const [custom, setCustom] = useState(null);
  const dirty = JSON.stringify(settings) !== JSON.stringify(value || {});
  useUnsavedChanges(dirty);
  function dismiss() {
    if (!dirty || window.confirm("Discard this crop adjustment?")) cancel();
  }
  const original = clamp(natural || 16/9, .05, 20);
  const desktop = settings.desktop || centered(original);
  const frame = settings[mode] || desktop;
  const size = frame.size ?? 100;
  const maxSize = frame.ratio < 1 ? 150 : 100;
  const update = patch => {
    const next = { ...frame, ...patch };
    if (next.size === 100 || (next.ratio >= 1 && next.size > 100)) delete next.size;
    setSettings({ ...settings, desktop, [mode]: next });
  };
  const focus = frame.x + "% " + frame.y + "%";
  const style = { objectPosition: focus, transformOrigin: focus, transform: "scale(" + frame.zoom + ")" };
  const ratio = custom ? "Custom" : frame.ratio === original ? "Original" :
    presets.find(label => ratioOf(label) === frame.ratio) || "Custom";
  const dims = custom || [Math.round(frame.ratio * 1000),1000];
  const invalid = ratio === "Custom" && (dims[0] < 1 || dims[1] < 1 || dims[0]/dims[1] < .05 || dims[0]/dims[1] > 20);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  const fail = () => setError("This browser cannot preview the file.");
  return <dialog ref={dialog} aria-label="Adjust artwork" className={s.dialog}
    onCancel={e => { e.preventDefault(); dismiss(); }}
    onKeyDown={e => { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); }}>
    <div className={s.toolbar}><h2>Adjust artwork</h2>
      <button type="button" onClick={dismiss}>{upload ? "Skip file" : "Cancel"}</button></div>
    <div className={s.toolbar}>
      {["desktop","mobile"].map(name => <button type="button" key={name} aria-pressed={mode === name}
        onClick={() => { switchMode(name); setCustom(null); }}>{name === "desktop" ? "Desktop" : "Mobile"}</button>)}
      {mode === "mobile" && <button type="button" onClick={() => { setSettings({ desktop }); setCustom(null); }}>Match desktop</button>}
    </div>
    <div className={s.mat} style={{ minHeight: frame.ratio < 1 ? "38dvh" : "24dvh" }}>
      <div className={s.canvas} style={{ aspectRatio: frame.ratio, width: `min(${Math.min(size, 100)}%, ${(frame.ratio < 1 ? 24 : 36) * frame.ratio * size / 100}dvh)` }}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, frame };
        }}
        onLostPointerCapture={() => { drag.current = null; }}
        onPointerMove={e => {
          if (!drag.current || !natural) return;
          const { x,y,frame:initial } = drag.current;
          const rect = e.currentTarget.getBoundingClientRect();
          update(pan(initial, natural, rect.width, rect.height, e.clientX-x, e.clientY-y));
        }}>
        {video ?
          <video muted playsInline autoPlay loop src={src} style={style} onError={fail}
            onLoadedMetadata={e => measure(e.target.videoWidth / e.target.videoHeight)} /> :
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="Crop preview" draggable="false" style={style} onError={fail}
            onLoad={e => measure(e.target.naturalWidth / e.target.naturalHeight)} />}
      </div>
    </div>
    <small>Drag to position. The original file stays intact. Mobile inherits desktop until adjusted.</small>
    {error && <p role="alert">{error}</p>}
    <div className={s.toolbar}>
      <label>Aspect ratio
        <select value={ratio} onChange={e => {
          const label = e.target.value;
          setCustom(label === "Custom" ? dims : null);
          if (label !== "Custom") update({ ratio: label === "Original" ? original : ratioOf(label) });
        }}>{["Original", ...presets, "Custom"].map(p => <option key={p}>{p}</option>)}</select>
      </label>
      {ratio === "Custom" && ["Width","Height"].map((label, i) => <label key={label}>{label}
        <input type="number" min="1" value={dims[i] || ""} onChange={e => {
          const next = [...dims];
          next[i] = Number(e.target.value);
          setCustom(next);
          if (next[0]>0 && next[1]>0) update({ ratio: clamp(next[0]/next[1],.05,20) });
        }} />
      </label>)}
    </div>
    {invalid && <p role="alert">Use positive dimensions between 1:20 and 20:1.</p>}
    <label className={s.range}>Display size
      <input type="range" aria-label="Display size" min="25" max={maxSize} step="5" value={size}
        onChange={e => update({ size: Number(e.target.value) })} />
      <output>{size}%</output>
    </label>
    <div className={s.toolbar}>
      {[[50,"Small"],[75,"Medium"],[100,"Fit"],[125,"Large"]].filter(([n]) => n <= maxSize).map(([n,label]) =>
        <button type="button" key={n} aria-pressed={size === n} onClick={() => update({ size: n })}>{label}</button>)}
    </div>
    <small>Display size changes how much space the artwork takes on the page. Zoom changes what’s visible inside the frame.</small>
    {[["zoom","Zoom"],["x","Horizontal"],["y","Vertical"]].map(([key,label]) =>
      <label key={key} className={s.range}>{label}
        <input type="range" min={key === "zoom" ? 1 : 0} max={key === "zoom" ? 4 : 100} step=".01"
          value={frame[key]} onChange={e => update({ [key]: Number(e.target.value) })} />
        {key === "zoom" ? frame.zoom.toFixed(2) + "×" : Math.round(frame[key]) + "%"}
      </label>)}
    <div className={s.toolbar}>
      <button type="button" onClick={() => { update({ ...centered(original), size: 100 }); setCustom(null); }}>Reset</button>
      <button type="button" onClick={() => apply(null)}>{upload ? "Upload without crop" : "Clear crop"}</button>
      <button type="button" className={s.apply} disabled={!natural || invalid}
        onClick={() => apply({ ...settings, desktop })}>{upload ? "Apply & upload" : "Apply changes"}</button>
    </div>
  </dialog>;
}
