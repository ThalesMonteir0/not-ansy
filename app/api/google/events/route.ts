import { NextResponse } from "next/server";
import { getValidAccessToken } from "@/lib/google/oauth";
import { getEventsInRange } from "@/lib/google/calendar";

export async function GET(request: Request) {
  const token = await getValidAccessToken();
  if (!token) return NextResponse.json({ connected: false });

  const { searchParams } = new URL(request.url);
  const from = new Date(searchParams.get("from") ?? "");
  const to = new Date(searchParams.get("to") ?? "");
  if (isNaN(from.getTime()) || isNaN(to.getTime()) || to <= from) {
    return NextResponse.json({ error: "Período inválido" }, { status: 400 });
  }

  try {
    return NextResponse.json({ connected: true, events: await getEventsInRange(token.accessToken, from.toISOString(), to.toISOString()) });
  } catch {
    return NextResponse.json({ connected: true, events: [] });
  }
}
