import { ServerResponse } from "node:http";

/** What Next itself sends for an answer that must not be saved. */
const DO_NOT_SAVE = "private, no-cache, no-store, max-age=0, must-revalidate";

/** The data Next sends when a visitor clicks from one page to the next. */
const NEXT_DATA_TYPE = "text/x-component";

const DONE = Symbol.for("csb.shared-cache-guard");

/**
 * Stops Cloudflare (and any other shared cache) from saving two kinds of
 * answer that would break the site for every visitor:
 *
 * 1. An error page (status 500 and up). next.config.ts lets Cloudflare save
 *    /search, /cars and /blog for 5 minutes, and Next adds that header to
 *    every answer for those paths, also to the error page a visitor gets when
 *    WordPress or the stock feed cannot be reached. Cloudflare would keep
 *    showing that error for 5 minutes after the site works again.
 *
 * 2. The data Next sends for a click inside the site. It has the same address
 *    as the page, and only a request header tells the two apart. Cloudflare
 *    ignores that header, so it could save the data and show it to the next
 *    visitor in place of the page. Anyone can cause this with one request.
 *
 * Next has no setting for either: the headers in next.config.ts cannot depend
 * on the answer. So this replaces Cache-Control at the last moment before Node
 * sends the headers. Called once, from src/instrumentation.ts, when the
 * server starts.
 */
export function keepUnsafeAnswersOutOfCaches(): void {
  const proto = ServerResponse.prototype as ServerResponse & {
    [DONE]?: boolean;
  };
  if (proto[DONE]) return;
  proto[DONE] = true;

  const writeHead = proto.writeHead as (
    this: ServerResponse,
    ...args: unknown[]
  ) => ServerResponse;

  proto.writeHead = function (this: ServerResponse, ...args: unknown[]) {
    const statusCode = typeof args[0] === "number" ? args[0] : this.statusCode;
    if (!this.headersSent && (statusCode >= 500 || isNextData(this))) {
      this.setHeader("Cache-Control", DO_NOT_SAVE);
    }
    return writeHead.apply(this, args);
  } as typeof proto.writeHead;
}

function isNextData(response: ServerResponse): boolean {
  return String(response.getHeader("Content-Type") ?? "").startsWith(
    NEXT_DATA_TYPE,
  );
}
