import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

// Google sends people back here. New people have no profile yet, and the app takes them to onboarding.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (code && !(await (await supabaseServer()).auth.exchangeCodeForSession(code)).error) return NextResponse.redirect(new URL("/discover", request.url));
  return NextResponse.redirect(new URL("/login?error=oauth", request.url));
}
