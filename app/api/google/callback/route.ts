import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { exchangeCodeForTokens } from "@/lib/google/oauth";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("google_oauth_state")?.value;
  cookieStore.delete("google_oauth_state");

  if (error || !code || !state || state !== expectedState) {
    return NextResponse.redirect(`${origin}/dashboard?google=erro`);
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);

  try {
    const tokens = await exchangeCodeForTokens(code, origin);

    let email: string | null = null;
    try {
      const profileRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (profileRes.ok) email = (await profileRes.json()).emailAddress ?? null;
    } catch {
      // segue sem o e-mail, não é crítico
    }

    const { data: existing } = await supabase
      .from("google_connections")
      .select("refresh_token")
      .eq("user_id", user.id)
      .maybeSingle();

    const refreshToken = tokens.refresh_token ?? existing?.refresh_token;
    if (!refreshToken) {
      // Google só devolve refresh_token no primeiro consentimento; sem um salvo e sem um novo, não dá pra continuar.
      return NextResponse.redirect(`${origin}/dashboard?google=erro`);
    }

    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

    await supabase.from("google_connections").upsert({
      user_id: user.id,
      access_token: tokens.access_token,
      refresh_token: refreshToken,
      scope: tokens.scope,
      expires_at: expiresAt,
      email,
      updated_at: new Date().toISOString(),
    });
  } catch {
    return NextResponse.redirect(`${origin}/dashboard?google=erro`);
  }

  return NextResponse.redirect(`${origin}/dashboard?google=ok`);
}
