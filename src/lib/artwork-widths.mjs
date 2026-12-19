export const artworkWidths = [480, 768, 1280, 1920];

export function artworkSources(src) {
  if (!/^\/api\/artwork\/[a-f0-9-]{36}$/i.test(src)) return undefined;
  return artworkWidths.map(width => `${src}?w=${width} ${width}w`).join(", ");
}
