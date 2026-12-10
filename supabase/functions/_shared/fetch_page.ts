// SSRF-safe page fetcher: manual redirects (each hop re-validated), size cap, charset decoding.
import { metaCharset } from "./html.ts";
import { assertPublicUrl, UnsafeUrlError } from "./ssrf.ts";

export const USER_AGENT = "SiteChatBot/1.0 (+https://github.com/usmanliaqat0/site-chat)";
const MAX_BYTES = 1_000_000;
const MAX_HOPS = 5;

export type FetchedPage = { finalUrl: string; html: string; contentType: string };

export class FetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FetchError";
  }
}

async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array> {
  if (!res.body) return new Uint8Array();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (size < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  const out = new Uint8Array(Math.min(size, maxBytes));
  let offset = 0;
  for (const c of chunks) {
    const take = Math.min(c.byteLength, out.byteLength - offset);
    out.set(c.subarray(0, take), offset);
    offset += take;
    if (offset >= out.byteLength) break;
  }
  return out;
}

function decode(bytes: Uint8Array, contentType: string): string {
  let charset = contentType.match(/charset\s*=\s*["']?([^;"'\s]+)/i)?.[1]?.toLowerCase() ?? null;
  if (!charset) {
    const head = new TextDecoder("utf-8").decode(bytes.subarray(0, 2048));
    charset = metaCharset(head);
  }
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(charset ?? "utf-8");
  } catch {
    decoder = new TextDecoder("utf-8");
  }
  return decoder.decode(bytes);
}

type Options = { signal: AbortSignal; accept?: "html" | "text"; maxBytes?: number };

/**
 * GETs a URL, validating every hop against the SSRF rules. `accept: "html"` (default) requires
 * text/html or application/xhtml+xml; `accept: "text"` is for robots.txt.
 */
export async function fetchPage(start: string | URL, opts: Options): Promise<FetchedPage> {
  let url = new URL(start.toString());
  for (let hop = 0; hop <= MAX_HOPS; hop++) {
    await assertPublicUrl(url);
    const res = await fetch(url, {
      redirect: "manual",
      signal: opts.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: opts.accept === "text" ? "text/plain,*/*;q=0.5" : "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        "Accept-Language": "en;q=0.8,*;q=0.5",
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      await res.body?.cancel().catch(() => {});
      if (!location) throw new FetchError(`redirect ${res.status} without location`);
      try {
        url = new URL(location, url);
      } catch {
        throw new FetchError("bad redirect location");
      }
      url.hash = "";
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new FetchError(`HTTP ${res.status}`);
    }
    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    const isHtml = contentType.includes("text/html") || contentType.includes("application/xhtml+xml");
    if (opts.accept !== "text" && !isHtml) {
      await res.body?.cancel().catch(() => {});
      throw new FetchError(`not html (${contentType || "no content-type"})`);
    }
    const bytes = await readCapped(res, opts.maxBytes ?? MAX_BYTES);
    return { finalUrl: url.toString(), html: decode(bytes, contentType), contentType };
  }
  throw new FetchError("too many redirects");
}

export { UnsafeUrlError };
