import { revalidatePath, revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { WORDPRESS_CONTENT_TAGS, WORDPRESS_TAG } from '@/lib/cache-tags';
import { purgeCloudflareHtml } from '@/lib/cloudflare-purge';

/**
 * Clears saved pages. Called by the WordPress plugin "Next.js Cache Refresh"
 * and by the deploy script. Body (JSON), always with `secret`:
 *
 *   { "tag": "wordpress" }  all WordPress content
 *   { "tag": "vdp-meta" }   one cache tag
 *   { "path": "/about-us" } one page
 *   { "purgeCdn": true }    the HTML saved by Cloudflare
 *
 * Send `purgeCdn` as a separate request, after the tag or path. Next applies
 * those when the request ends, so purging Cloudflare in the same request could
 * let it save the old page again.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { path, tag, secret, purgeCdn } = body;

    // Without a configured secret nobody may call this. (A missing secret in
    // the body would otherwise equal a missing secret in the environment.)
    const expectedSecret = process.env.REVALIDATION_SECRET?.trim();
    if (!expectedSecret || secret !== expectedSecret) {
      return NextResponse.json(
        { message: 'Invalid secret' },
        { status: 401 }
      );
    }

    if (purgeCdn) {
      const result = await purgeCloudflareHtml();
      return NextResponse.json(result, { status: result.ok ? 200 : 502 });
    }

    // Revalidate by path or tag
    if (path) {
      revalidatePath(path);
      return NextResponse.json(
        { revalidated: true, path, now: Date.now() },
        { status: 200 }
      );
    }

    if (tag) {
      const tags = tag === WORDPRESS_TAG ? WORDPRESS_CONTENT_TAGS : [tag];
      // expire: 0 = the next visitor gets the new content. Without it they
      // would still get the old page once, and Cloudflare would save that.
      for (const t of tags) revalidateTag(t, { expire: 0 });
      return NextResponse.json(
        { revalidated: true, tag, now: Date.now() },
        { status: 200 }
      );
    }

    return NextResponse.json(
      { message: 'Missing path, tag or purgeCdn parameter' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Revalidation error:', error);
    return NextResponse.json(
      { message: 'Error revalidating', error: String(error) },
      { status: 500 }
    );
  }
}
