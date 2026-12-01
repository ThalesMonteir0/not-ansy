import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getValidAccessToken } from "@/lib/google/oauth";
import { getGmailSummary } from "@/lib/google/gmail";
import { getUpcomingEvents } from "@/lib/google/calendar";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ connected: false }, { status: 401 });

  const token = await getValidAccessToken();
  if (!token) return NextResponse.json({ connected: false });

  const [gmail, calendar] = await Promise.allSettled([
    getGmailSummary(token.accessToken),
    getUpcomingEvents(token.accessToken),
  ]);

  return NextResponse.json({
    connected: true,
    email: token.email,
    gmail: gmail.status === "fulfilled" ? gmail.value : null,
    calendar: calendar.status === "fulfilled" ? calendar.value : null,
  });
}
