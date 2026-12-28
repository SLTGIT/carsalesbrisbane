/**
 * Names used to clear saved content when something changes in WordPress.
 * `POST /api/revalidate` with `{ "tag": "wordpress" }` clears all of
 * `WORDPRESS_CONTENT_TAGS`.
 *
 * Clear by tag, not with `revalidatePath`: a path also clears everything read
 * while rendering it, which includes the AI vehicle copy (kept 7 days). Every
 * WordPress edit would then pay for that copy again.
 */
export const WORDPRESS_TAG = "wordpress";

export const WORDPRESS_CONTENT_TAGS = [
  WORDPRESS_TAG,
  "cms-srp-pages",
  "srp-search-meta",
  "vdp-meta",
] as const;
