import Link from "next/link";

function safeHref(value) {
  if (typeof value !== "string") return null;
  const href = value.trim();
  if (!href || /[\\\t\r\n]/.test(href)) return null;

  if (href.startsWith("/") && !href.startsWith("//")) return href;
  if (href.startsWith("#") && href.length > 1) return href;

  try {
    const url = new URL(href);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export function renderLink(value, text, key) {
  const href = safeHref(value);
  if (!href) return null;

  if (href.startsWith("/")) {
    return (
      <Link key={key} href={href}>
        {text}
      </Link>
    );
  }

  return (
    <a key={key} href={href}>
      {text}
    </a>
  );
}

export function renderRichText(parts) {
  if (!Array.isArray(parts)) return null;

  const content = parts.map((part, index) => {
    if (typeof part?.text !== "string") return null;
    if (part.type === "text") return part.text;
    if (part.type === "link" && part.text.trim()) {
      return renderLink(part.url, part.text, part.id ?? index) ?? part.text;
    }
    return null;
  });

  return content.some(hasContent) ? content : null;
}

export function hasContent(value) {
  return typeof value === "string" ? value.trim() !== "" : value != null;
}
