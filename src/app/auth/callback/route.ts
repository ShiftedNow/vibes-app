import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

// The sign-in email link lands here. We swap its code for a session,
// then send new people to onboarding and returning people to their vibe.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  if (!code) return NextResponse.redirect(`${origin}/login?error=missing-code`);

  const client = await supabaseServer();
  const { error } = await client.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}/login?error=link-expired`);

  const { data: { user } } = await client.auth.getUser();
  const { data: profile } = await client.from("profiles").select("id").eq("id", user!.id).maybeSingle();
  return NextResponse.redirect(`${origin}${profile ? "/now" : "/onboarding"}`);
}
