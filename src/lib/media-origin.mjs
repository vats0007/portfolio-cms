// Match the browser's serialized origin. Never derive a hosted allowlist from proxy headers.
export function allowedMediaOrigin(headers, configured) {
  const origin = headers.get("origin");
  if (!origin || origin === "null") return false;

  if (configured?.trim()) {
    try {
      const url = new URL(configured.trim());
      return url.protocol === "https:" && !url.username && !url.password &&
        url.pathname === "/" && !url.search && !url.hash && origin === url.origin;
    } catch {
      return false;
    }
  }

  // Next normalizes loopback addresses in nextUrl. Keep the actual local host and port.
  const host = headers.get("host");
  return /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/.test(host) &&
    (origin === "http://" + host || origin === "https://" + host);
}
