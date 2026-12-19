import "server-only";
import { publicSettings } from "./settings";
import { siteOrigin, buildMeta } from "../seo.mjs";

export async function metadataFor(path, page) {
  const origin = siteOrigin(process.env.SITE_URL);
  const metadata = buildMeta(origin, await publicSettings(), path, page);
  const token = process.env.GOOGLE_SITE_VERIFICATION?.trim();
  if (path === "/" && origin.startsWith("https://") && token && /^[A-Za-z0-9_-]+$/.test(token)) {
    metadata.verification = { google: token };
  }
  return metadata;
}
