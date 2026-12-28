/**
 * Images inside WordPress HTML (post content) are plain <img> tags pointing at
 * the original upload, often 2500px wide. This serves them the way next/image
 * does: through the Next.js image optimizer (/_next/image), as a srcset of
 * resized WebP copies, so a phone downloads a small copy. The upload itself
 * stays in WordPress; Next.js makes each size on first request and caches it.
 *
 * Only our own WordPress uploads in raster formats are rewritten. Anything else
 * (other hosts, SVG, GIF, relative paths) is left as it is.
 */

export type ImageDimensions = { width: number; height: number };

export type ContentImageOptions = {
  /** `sizes` attribute: how wide the images show at each breakpoint. */
  sizes: string;
  /**
   * The first image is the page's main above-the-fold image: load it at once
   * with high priority. The other images stay lazy.
   */
  priorityFirstImage?: boolean;
  /** Pixel sizes by upload URL, for an <img> that has neither width nor height. */
  dimensions?: Record<string, ImageDimensions>;
};

type ResponsiveImage = { src: string; srcSet: string; sizes: string };

/** Widths Next.js allows by default (images.deviceSizes); any other is refused with 400. */
const SRCSET_WIDTHS = [640, 750, 828, 1080, 1200, 1920] as const;
const FALLBACK_WIDTH = 1080;
/** The only quality Next.js 16 allows by default (images.qualities). */
const QUALITY = 75;
const OPTIMIZABLE_EXTENSION = /\.(?:jpe?g|png|webp|avif)$/i;
const UPLOADS_PATH = "/wp-content/uploads/";

/** An <img> tag, or an HTML comment (so an image commented out is skipped). */
export const IMG_OR_COMMENT = /<!--[\s\S]*?-->|<img\b([^>]*?)>/gi;

function wordpressHost(): string | null {
  const raw =
    process.env.NEXT_PUBLIC_WORDPRESS_API_URL || process.env.WORDPRESS_API_URL;
  if (!raw) return null;
  try {
    return new URL(raw.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function decodeAmpersands(value: string): string {
  return value.replace(/&(?:amp|#0*38|#x0*26);/gi, "&");
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

/**
 * The https URL of a WordPress upload that the optimizer can resize, or null
 * when the image is not ours or not a raster format.
 */
function optimizableImageUrl(src: string): string | null {
  const host = wordpressHost();
  if (!host) return null;
  let url: URL;
  try {
    url = new URL(decodeAmpersands(src.trim()));
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.hostname.toLowerCase() !== host) return null;
  if (!url.pathname.startsWith(UPLOADS_PATH)) return null;
  if (!OPTIMIZABLE_EXTENSION.test(url.pathname)) return null;
  url.protocol = "https:";
  return url.toString();
}

function optimizerUrl(url: string, width: number): string {
  return `/_next/image?url=${encodeURIComponent(url)}&w=${width}&q=${QUALITY}`;
}

/** src / srcset / sizes for an upload, as next/image would write them. */
function responsiveImage(url: string, sizes: string): ResponsiveImage {
  return {
    src: optimizerUrl(url, FALLBACK_WIDTH),
    srcSet: SRCSET_WIDTHS.map((w) => `${optimizerUrl(url, w)} ${w}w`).join(", "),
    sizes,
  };
}

function attrRegex(name: string, flags: string): RegExp {
  return new RegExp(
    `\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`,
    flags,
  );
}

function getAttr(attrs: string, name: string): string | null {
  const m = attrRegex(name, "i").exec(attrs);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
}

function setAttr(attrs: string, name: string, value: string): string {
  return `${attrs.replace(attrRegex(name, "gi"), "")} ${name}="${escapeAttr(value)}"`;
}

function hasSize(attrs: string, name: "width" | "height"): boolean {
  return /^\d/.test(getAttr(attrs, name)?.trim() ?? "");
}

/** Drops the optional `/` of `<img ... />` (an <img> never has content). */
function withoutSelfClosingSlash(attrs: string): string {
  return attrs.replace(/(["'\s])\/\s*$/, "$1").trimEnd();
}

function findDimensions(
  url: string,
  dimensions: Record<string, ImageDimensions> | undefined,
): ImageDimensions | null {
  if (!dimensions) return null;
  for (const [key, size] of Object.entries(dimensions)) {
    if ((optimizableImageUrl(key) ?? key) === url) return size;
  }
  return null;
}

/**
 * Rewrites the attributes of one <img> (the text between `<img` and `>`).
 * Returns them without the self-closing slash.
 */
export function optimizeContentImageAttrs(
  rawAttrs: string,
  isFirstImage: boolean,
  options: ContentImageOptions,
): string {
  let attrs = withoutSelfClosingSlash(rawAttrs);
  const src = getAttr(attrs, "src");
  const url = src ? optimizableImageUrl(src) : null;

  if (url) {
    const image = responsiveImage(url, options.sizes);
    attrs = setAttr(attrs, "src", image.src);
    attrs = setAttr(attrs, "srcset", image.srcSet);
    attrs = setAttr(attrs, "sizes", image.sizes);

    if (!hasSize(attrs, "width") && !hasSize(attrs, "height")) {
      const size = findDimensions(url, options.dimensions);
      if (size) {
        attrs += ` width="${size.width}" height="${size.height}"`;
      }
    }
  }

  if (isFirstImage && options.priorityFirstImage) {
    attrs = setAttr(attrs, "loading", "eager");
    attrs = setAttr(attrs, "fetchpriority", "high");
  }

  return attrs;
}

/** Pixel sizes of a WordPress media item and its resized copies, by URL. */
export function mediaDimensions(media: unknown): Record<string, ImageDimensions> {
  const out: Record<string, ImageDimensions> = {};
  const add = (item: unknown) => {
    if (!item || typeof item !== "object") return;
    const { source_url, width, height } = item as Record<string, unknown>;
    const w = Number(width);
    const h = Number(height);
    if (typeof source_url === "string" && w > 0 && h > 0) {
      out[source_url] = { width: Math.round(w), height: Math.round(h) };
    }
  };

  if (!media || typeof media !== "object") return out;
  const { source_url, media_details } = media as Record<string, unknown>;
  if (media_details && typeof media_details === "object") {
    const details = media_details as Record<string, unknown>;
    add({ source_url, width: details.width, height: details.height });
    if (details.sizes && typeof details.sizes === "object") {
      Object.values(details.sizes as Record<string, unknown>).forEach(add);
    }
  }
  return out;
}
