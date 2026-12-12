import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type TrendingItem = {
  id: string;
  title: string;
  url: string;
  source?: string;
  meta?: string;
};

const NEWS_URL = "https://news.google.com/rss?hl=pt-BR&gl=BR&ceid=BR:pt-419";
const TRENDS_URL = "https://trends.google.com/trending/rss?geo=BR";

function decode(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

function tag(block: string, name: string) {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : "";
}

function items(xml: string) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
}

async function fetchFeed(url: string) {
  const res = await fetch(url, { next: { revalidate: 900 }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("feed indisponível");
  return res.text();
}

// sem termo: principais notícias; com termo: busca do Google Notícias (nicho)
async function getNews(query?: string): Promise<TrendingItem[]> {
  const url = query
    ? `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:7d`)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`
    : NEWS_URL;
  const xml = await fetchFeed(url);
  return items(xml)
    .slice(0, 12)
    .map((b, i) => {
      const full = tag(b, "title");
      // Google Notícias manda "Título - Veículo"
      const cut = full.lastIndexOf(" - ");
      const title = cut > 0 ? full.slice(0, cut) : full;
      const source = tag(b, "source") || (cut > 0 ? full.slice(cut + 3) : undefined);
      return { id: `n${i}`, title, url: tag(b, "link"), source: source || undefined };
    })
    .filter((n) => n.title && n.url);
}

async function getTrends(): Promise<TrendingItem[]> {
  const xml = await fetchFeed(TRENDS_URL);
  return items(xml)
    .slice(0, 12)
    .map((b, i) => {
      const news = b.match(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/)?.[1] ?? "";
      const traffic = tag(b, "ht:approx_traffic");
      return {
        id: `t${i}`,
        title: tag(b, "title"),
        url: tag(news, "ht:news_item_url") || `https://www.google.com/search?q=${encodeURIComponent(tag(b, "title"))}`,
        source: tag(news, "ht:news_item_source") || undefined,
        meta: traffic ? `${traffic} buscas` : undefined,
      };
    })
    .filter((t) => t.title);
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const tab = params.get("tab") === "trends" ? "trends" : "news";
  const q = (params.get("q") ?? "").trim().slice(0, 80);
  try {
    const list = tab === "trends" ? await getTrends() : await getNews(q || undefined);
    return NextResponse.json({ items: list });
  } catch {
    return NextResponse.json({ error: "Não foi possível carregar agora" }, { status: 502 });
  }
}
