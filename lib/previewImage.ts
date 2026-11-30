// Pure: finds a product page's preview picture in its HTML (no network, so it can be tested on saved pages).

/** Decode the few HTML entities that turn up in attribute values (mostly &amp; in query strings). */
function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#x2F;/gi, "/")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

/** Attributes of one tag, lower-cased names → decoded values. */
function attributes(tag: string): Map<string, string> {
  const attrs = new Map<string, string>();
  for (const m of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    attrs.set(m[1].toLowerCase(), decodeEntities((m[2] ?? m[3] ?? m[4] ?? "").trim()));
  }
  return attrs;
}

/** The first "image" in a JSON-LD block (Product schema etc.): a string, an array, or an ImageObject. */
function jsonLdImage(node: unknown, depth = 0): string | null {
  if (depth > 6 || node === null || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const found = jsonLdImage(n, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  const img = obj.image;
  if (typeof img === "string") return img;
  if (Array.isArray(img) && typeof img[0] === "string") return img[0];
  if (img && typeof img === "object") {
    const url = (img as Record<string, unknown>).url ?? (Array.isArray(img) ? (img[0] as Record<string, unknown>)?.url : null);
    if (typeof url === "string") return url;
  }
  for (const key of ["@graph", "mainEntity", "itemListElement"]) {
    const found = jsonLdImage(obj[key], depth + 1);
    if (found) return found;
  }
  return null;
}

/**
 * The page's preview picture as an absolute https URL, or null. In order of preference:
 * og:image, twitter:image, JSON-LD image, <link rel="image_src">, itemprop="image",
 * then a retailer's main product image (e.g. id="landingImage").
 */
export function findPreviewImage(html: string, pageUrl: string): string | null {
  const head = html.slice(0, 600_000);
  const candidates: string[] = [];
  const meta: Record<string, string> = {};

  for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attributes(m[0]);
    const key = (a.get("property") ?? a.get("name") ?? "").toLowerCase();
    const content = a.get("content");
    if (key && content && !(key in meta)) meta[key] = content;
    if (a.get("itemprop") === "image" && content) meta["itemprop:image"] ??= content;
  }
  candidates.push(
    meta["og:image:secure_url"],
    meta["og:image"],
    meta["og:image:url"],
    meta["twitter:image"],
    meta["twitter:image:src"],
  );

  for (const m of head.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const found = jsonLdImage(JSON.parse(m[1]));
      if (found) {
        candidates.push(found);
        break;
      }
    } catch {
      // Broken JSON-LD is common; skip it.
    }
  }

  for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
    const a = attributes(m[0]);
    if (a.get("rel")?.toLowerCase() === "image_src" && a.get("href")) candidates.push(a.get("href")!);
  }
  candidates.push(meta["itemprop:image"]);

  for (const m of head.matchAll(/<img\b[^>]*>/gi)) {
    const a = attributes(m[0]);
    if (a.get("itemprop") === "image" || a.get("id") === "landingImage") {
      candidates.push(a.get("data-old-hires") || a.get("src") || "");
    }
  }

  for (const c of candidates) {
    const url = absoluteHttps(c, pageUrl);
    if (url) return url;
  }
  return null;
}

/** Resolve against the page and keep only https (http is upgraded; data: and the rest are dropped). */
function absoluteHttps(raw: string | undefined, pageUrl: string): string | null {
  if (!raw || raw.startsWith("data:")) return null;
  try {
    const u = new URL(raw, pageUrl);
    if (u.protocol === "http:") u.protocol = "https:";
    if (u.protocol !== "https:") return null;
    const s = u.toString();
    return s.length <= 1000 ? s : null;
  } catch {
    return null;
  }
}
