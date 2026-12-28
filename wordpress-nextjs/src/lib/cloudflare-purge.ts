/**
 * Clears the HTML pages Cloudflare has saved. Images and JS files stay cached:
 * only responses carrying this `Cache-Tag` (set in next.config.ts) are purged.
 */
const HTML_CACHE_TAG = "csb-html";

export type CloudflarePurgeResult =
  | { ok: true; purged: boolean; detail: string }
  | { ok: false; purged: false; detail: string };

export async function purgeCloudflareHtml(): Promise<CloudflarePurgeResult> {
  const zoneId = process.env.CLOUDFLARE_ZONE_ID?.trim();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!zoneId || !token) {
    return { ok: true, purged: false, detail: "Cloudflare is not configured" };
  }

  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ tags: [HTML_CACHE_TAG] }),
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      },
    );
    const data = (await res.json().catch(() => null)) as {
      success?: boolean;
      errors?: { message?: string }[];
    } | null;
    if (res.ok && data?.success) {
      return { ok: true, purged: true, detail: "Cloudflare HTML cleared" };
    }
    const reason = data?.errors?.[0]?.message ?? `HTTP ${res.status}`;
    console.error("[cloudflare-purge]", reason);
    return { ok: false, purged: false, detail: `Cloudflare: ${reason}` };
  } catch (error) {
    console.error("[cloudflare-purge]", error);
    return { ok: false, purged: false, detail: "Cloudflare could not be reached" };
  }
}
