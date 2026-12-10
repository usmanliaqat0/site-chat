// Link discovery and ranking from the start page. Pure so Node tests can import it.
import { decodeEntities } from "./html.ts";

const SKIP_PATH =
  /(login|log-in|signin|sign-in|signup|sign-up|register|account|my-account|cart|basket|checkout|privacy|terms|legal|cookie|cookies|gdpr|search|feed|rss|wp-admin|wp-login|logout)/i;
const SKIP_EXT =
  /\.(pdf|jpg|jpeg|png|gif|webp|svg|ico|zip|rar|gz|doc|docx|xls|xlsx|ppt|pptx|mp3|mp4|mov|avi|webm|css|js|json|xml|txt)$/i;
const KEYWORDS =
  /(about|service|product|pricing|price|plans|faq|contact|feature|team|solution|menu|shop|portfolio|work|course)/i;
const TRACKING = /^(utm_.*|fbclid|gclid)$/i;

const bareHost = (h: string) => h.toLowerCase().replace(/^www\./, "");

/** Canonical form used for dedupe: lowercase host, no hash, no tracking params, no trailing slash, no index.html. */
export function normalizeUrl(raw: string | URL): string {
  const url = new URL(raw.toString());
  url.hash = "";
  url.hostname = url.hostname.toLowerCase();
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
  let path = url.pathname.replace(/\/index\.html?$/i, "/");
  if (path.length > 1) path = path.replace(/\/+$/, "") || "/";
  url.pathname = path;
  let s = url.toString();
  if (url.search === "" && s.endsWith("?")) s = s.slice(0, -1);
  return s;
}

/** Whether a same-site candidate should be skipped by path or extension. */
export function shouldSkip(url: URL): boolean {
  return SKIP_PATH.test(url.pathname) || SKIP_EXT.test(url.pathname);
}

export function sameSite(a: URL, b: URL): boolean {
  return bareHost(a.hostname) === bareHost(b.hostname);
}

type Range = [number, number];

function tagRanges(lower: string, tag: string): Range[] {
  const ranges: Range[] = [];
  let pos = 0;
  while (true) {
    let start = lower.indexOf(`<${tag}`, pos);
    while (start !== -1 && /[a-z0-9-]/.test(lower[start + tag.length + 1] ?? "")) {
      start = lower.indexOf(`<${tag}`, start + 1);
    }
    if (start === -1) break;
    const end = lower.indexOf(`</${tag}`, start);
    ranges.push([start, end === -1 ? lower.length : end]);
    if (end === -1) break;
    pos = end + 1;
  }
  return ranges;
}

const inside = (ranges: Range[], i: number) => ranges.some(([a, b]) => i >= a && i < b);

export type RankedLink = { url: string; score: number; text: string };

/** Ranks same-site links on the start page. Returns all candidates sorted by score (stable). */
export function rankAllLinks(html: string, baseUrl: string): RankedLink[] {
  const base = new URL(baseUrl);
  const baseNorm = normalizeUrl(base);
  const lower = html.toLowerCase();
  const nav = [...tagRanges(lower, "nav"), ...tagRanges(lower, "header")];
  const footer = tagRanges(lower, "footer");

  const seen = new Map<string, RankedLink>();
  const order: string[] = [];
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const hrefMatch = m[1].match(/\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (!hrefMatch) continue;
    const href = decodeEntities((hrefMatch[2] ?? hrefMatch[3] ?? hrefMatch[4] ?? "").trim());
    if (!href || /^(mailto:|tel:|javascript:|data:|#)/i.test(href)) continue;
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    if (!sameSite(url, base) || shouldSkip(url)) continue;
    const norm = normalizeUrl(url);
    if (norm === baseNorm) continue;

    const text = decodeEntities(m[2].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
    const normalized = new URL(norm);
    let score = 0;
    if (inside(nav, m.index)) score += 3;
    else if (inside(footer, m.index)) score += 2;
    if (KEYWORDS.test(normalized.pathname) || KEYWORDS.test(text)) score += 5;
    const segments = normalized.pathname.split("/").filter(Boolean).length;
    if (segments > 1) score -= segments - 1;
    if (normalized.search) score -= 2;

    const prev = seen.get(norm);
    if (prev) {
      if (score > prev.score) prev.score = score;
      continue;
    }
    seen.set(norm, { url: norm, score, text });
    order.push(norm);
  }
  return order.map((u, i) => ({ link: seen.get(u)!, i }))
    .sort((a, b) => b.link.score - a.link.score || a.i - b.i)
    .map((x) => x.link);
}

/** Top `limit` ranked link URLs (default 9). */
export function rankLinks(html: string, baseUrl: string, limit = 9): string[] {
  return rankAllLinks(html, baseUrl).slice(0, limit).map((l) => l.url);
}
