import { NextResponse, type NextRequest } from "next/server";

/**
 * `not-found.tsx` gets no route params, so the "no longer listed" page could
 * not tell which car was asked for. Pass the path on as a request header so it
 * can show cars like the one that sold. Only runs on `/cars/*`.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-pathname", request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: "/cars/:slug*",
};
