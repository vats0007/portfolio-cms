export const presets = ["16:9", "21:9", "3:2", "4:3", "1:1", "4:5", "9:16"];
export const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
export const centered = ratio => ({ ratio, x: 50, y: 50, zoom: 1 });

export function validCrop(value) {
  function frame(f) {
    return !!f && ["zoom","ratio","x","y"].every(k => Number.isFinite(f[k])) &&
      Object.keys(f).every(k => ["zoom","ratio","x","y","size"].includes(k)) &&
      (!("size" in f) || (Number.isFinite(f.size) && f.size >= 25 && f.size <= 150)) &&
      f.zoom >= 1 && f.zoom <= 4 && f.ratio >= .05 && f.ratio <= 20 &&
      f.x >= 0 && f.x <= 100 && f.y >= 0 && f.y <= 100;
  }
  return value === null || (!!value && Object.keys(value).every(k => ["desktop","mobile"].includes(k))
    && frame(value.desktop) && (!("mobile" in value) || frame(value.mobile)));
}

// The same focal percentage drives object-position and transform-origin.
// Convert pixel drags to fractions of the actual clipped area on each axis.
export function pan(frame, natural, width, height, dx, dy) {
  const overflowX = Math.max(width, height * natural) * frame.zoom - width;
  const overflowY = Math.max(height, width / natural) * frame.zoom - height;
  return { ...frame,
    x: overflowX < 1 ? frame.x : clamp(frame.x - 100 * dx / overflowX, 0, 100),
    y: overflowY < 1 ? frame.y : clamp(frame.y - 100 * dy / overflowY, 0, 100),
  };
}

// Scale the fitted frame, never its content. A narrow column always wins.
export function displayWidth(frame) {
  const size = frame.size ?? 100;
  if (frame.ratio >= 1) return Math.min(size, 100) + "%";
  const scale = frame.ratio * size / 100;
  return `min(${Math.min(size, 100)}%, ${60 * scale}svh, ${600 * scale}px)`;
}

export function cropStyle(crop) {
  if (!crop) return {};
  const f = crop.desktop, m = crop.mobile || f;
  return { "--display-width": displayWidth(f), "--mobile-width": displayWidth(m),
    "--ratio": f.ratio, "--focus": f.x + "% " + f.y + "%", "--zoom": f.zoom,
    "--mobile-ratio": m.ratio, "--mobile-focus": m.x + "% " + m.y + "%", "--mobile-zoom": m.zoom };
}

export function youtube(input) {
  try {
    const u = new URL(input.trim());
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    const path = u.pathname.split("/").filter(Boolean);
    let id;
    if (u.hostname === "youtu.be" && path.length === 1) id = path[0];
    if (["youtube.com","www.youtube.com","m.youtube.com","www.youtube-nocookie.com"].includes(u.hostname)) {
      if (u.pathname === "/watch") id = u.searchParams.get("v");
      if (["shorts","embed","live"].includes(path[0]) && path.length === 2) id = path[1];
    }
    if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) return null;
    const t = u.searchParams.get("start") || u.searchParams.get("t") || "0";
    const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t);
    const start = match ? Number(match[1] || 0)*3600 + Number(match[2] || 0)*60 + Number(match[3] || 0) : 0;
    return { youtube_id: id, start_seconds: clamp(start, 0, 604800) };
  } catch { return null; }
}

export function paragraphs(text) {
  return text.trim().split(/\n\s*\n/).filter(Boolean).map(p => {
    const spans = [];
    let from = 0;
    for (const match of p.matchAll(/\[([^\]\n]+)\]\(([^\s)]+)\)/g)) {
      const [, label, url] = match;
      if (!label.trim() || !/^https:\/\/[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+([/?#][^\s\\]*)?$/.test(url) ||
        !URL.canParse(url) || url.length > 2048) throw Error("Use HTTPS links in content blocks.");
      if (match.index > from) spans.push({ type: "text", text: p.slice(from, match.index) });
      spans.push({ type: "link", text: label, url });
      from = match.index + match[0].length;
    }
    if (!spans.length) return p;
    if (from < p.length) spans.push({ type: "text", text: p.slice(from) });
    return spans;
  });
}

export function editText(parts) {
  return parts.map(p => typeof p === "string" ? p :
    p.map(span => span.type === "link" ? "[" + span.text + "](" + span.url + ")" : span.text).join("")).join("\n\n");
}

export function newBlock() {
  return { key: crypto.randomUUID(), heading: "", text: "", arrangement: "above", alignment: "start",
    text_width: 50, columns_count: 3, spacing: "normal", is_visible: true, media_references: [] };
}

export function copyBlock(block) {
  return { ...block, key: crypto.randomUUID(), media_references: block.media_references.map(ref =>
    ({ ...ref, key: crypto.randomUUID() })) };
}
