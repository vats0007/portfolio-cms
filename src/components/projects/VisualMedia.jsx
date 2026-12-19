"use client";

import { useEffect, useRef, useState } from "react";
import { cropStyle, validCrop } from "@/lib/visuals.mjs";
import s from "./VisualMedia.module.css";

import { CoverImage } from "./CoverImage";
export { CoverImage };

export function YouTube({ id, start = 0, title }) {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;
  return <iframe className={s.youtube} loading="lazy" title={title || "YouTube video"} allowFullScreen
    referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen"
    src={`https://www.youtube-nocookie.com/embed/${id}?start=${Number(start) || 0}`} />;
}

export function Clip({ asset }) {
  const video = useRef(null);
  const [playing, play] = useState(false);
  const [muted, mute] = useState(false);
  const [duration, setDuration] = useState(0);
  const [time, seek] = useState(0);
  const [error, fail] = useState(false);
  const crop = asset.crop;
  const custom = crop && (crop.desktop.zoom > 1 || crop.mobile?.zoom > 1);
  return <div className={s.player} style={cropStyle(crop)}>
    <div className={s.frame}>
      <video ref={video} playsInline preload="none" controls={!custom} src={asset.src} muted={muted}
        aria-label={asset.alt || asset.caption || "Gameplay video"} className={crop ? s.photo : s.clip}
        onLoadedMetadata={e => setDuration(e.target.duration)} onTimeUpdate={e => seek(e.target.currentTime)}
        onPlay={() => play(true)} onPause={() => play(false)} onError={() => fail(true)}>
        {asset.captions && <track kind="captions" src={asset.captions} srcLang="en" default />}
      </video>
    </div>
    {error && <p role="alert">Video unavailable.</p>}
    {custom && <div className={s.controls}>
      <button type="button" onClick={() => playing ? video.current.pause() : video.current.play().catch(() => fail(true))}>{playing ? "Pause" : "Play"}</button>
      <input aria-label="Video position" type="range" min="0" max={duration || 1} step=".1" value={time}
        onChange={e => { video.current.currentTime = Number(e.target.value); }} />
      <button type="button" onClick={() => mute(!muted)}>{muted ? "Sound" : "Mute"}</button>
      <button type="button" aria-label="Fullscreen" onClick={e => {
        const player = e.currentTarget.closest("." + s.player);
        if (document.fullscreenElement) document.exitFullscreen();
        else if (player.requestFullscreen) player.requestFullscreen();
        else video.current.webkitEnterFullscreen?.();
      }}>⛶</button>
    </div>}
  </div>;
}

function Lightbox({ images, start, close }) {
  const dialog = useRef(null);
  const swipe = useRef(null);
  const [position, setPosition] = useState(start);
  const current = images[position];
  const move = dir => setPosition(i => (i + dir + images.length) % images.length);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog className={s.lightbox} ref={dialog} aria-label="Artwork viewer"
    onCancel={e => { e.preventDefault(); close(); }}
    onKeyDown={e => {
      if (e.key === "ArrowLeft") move(-1);
      if (e.key === "ArrowRight") move(1);
    }}
    onTouchStart={e => { swipe.current = e.touches.length === 1 ? e.touches[0] : null; }}
    onTouchEnd={e => {
      if (!swipe.current) return;
      const dx = e.changedTouches[0].clientX - swipe.current.clientX;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - swipe.current.clientY)) move(dx < 0 ? 1 : -1);
      swipe.current = null;
    }}>
    <div className={s.controls}>
      {images.length > 1 && <>
        <button type="button" aria-label="Previous artwork" onClick={() => move(-1)}>←</button>
        <span aria-live="polite">{position+1} / {images.length}</span>
        <button type="button" aria-label="Next artwork" onClick={() => move(1)}>→</button>
      </>}
      <button type="button" onClick={close}>Close</button>
    </div>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={current.src} alt={current.alt || ""} />
    {current.caption && <p>{current.caption}</p>}
  </dialog>;
}

export function Gallery({ assets, eager = false, columns = 2, spacing = "normal", legacy = false }) {
  const [open, show] = useState(null);
  const images = assets.filter(item => item.type !== "video" && item.type !== "youtube" && item.src);
  if (!assets.length) return null;
  return <div className={s.gallery} data-spacing={spacing} data-legacy={legacy}
    style={{ "--cols": columns, "--tablet": Math.min(2,columns) }}>
    {assets.map(item => <figure key={item.id} className={s.figure} data-layout={item.layout}>
      {item.type === "youtube" ? <YouTube id={item.youtubeId} start={item.start} title={item.alt || item.caption} /> :
        item.type === "video" ? <Clip asset={item} /> :
          item.src ? <button type="button" className={s.enlarge} aria-label={"Enlarge " + (item.alt || item.caption || "artwork")}
            onClick={() => show(images.indexOf(item))}>
            <CoverImage eager={eager} src={item.src} alt={item.alt} crop={validCrop(item.crop) ? item.crop : null}
              fallback={item.layout === "wide" ? 21/9 : 16/9} />
          </button> : <span>{item.placeholder}</span>}
      {item.caption && <figcaption>{item.caption}</figcaption>}
    </figure>)}
    {open !== null && images[open] && <Lightbox images={images} start={open} close={() => show(null)} />}
  </div>;
}
