import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = /^\/($|login|register|forgot-password|auth\/|privacy|terms|guidelines)/;
const SIGNED_OUT_ONLY = /^\/($|login$|register$|forgot-password$)/;

// Keeps the session fresh and sends people to the right side of the door.
// This is convenience, not security: the database checks every request itself.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await client.auth.getClaims();
  const path = request.nextUrl.pathname;
  const go = (to: string) => {
    const r = NextResponse.redirect(new URL(to, request.url));
    for (const c of response.cookies.getAll()) r.cookies.set(c);
    return r;
  };
  if (!data?.claims && !PUBLIC.test(path)) return go(`/login?next=${encodeURIComponent(path + request.nextUrl.search)}`);
  if (data?.claims && SIGNED_OUT_ONLY.test(path)) return go("/discover");
  return response;
}
// Prefetches skip this: they carry no personal data, and one still in flight while signing in must not be redirected.
export const config = {
  matcher: [{
    source: "/((?!_next/|icon.svg|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt)$).*)",
    missing: [{ type: "header", key: "next-router-prefetch" }],
  }],
};
