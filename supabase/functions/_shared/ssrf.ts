// SSRF guard: URL shape rules, public-IP checks and DNS resolution of every hostname we fetch.
// Pure except resolveHost/assertPublicUrl, which touch Deno/fetch only inside function bodies.

export class UnsafeUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeUrlError";
  }
}

export function parseIPv4(s: string): number[] | null {
  const parts = s.split(".");
  if (parts.length !== 4) return null;
  const out: number[] = [];
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n > 255) return null;
    out.push(n);
  }
  return out;
}

function inV4(ip: number[], base: number[], bits: number): boolean {
  const a = ((ip[0] << 24) | (ip[1] << 16) | (ip[2] << 8) | ip[3]) >>> 0;
  const b = ((base[0] << 24) | (base[1] << 16) | (base[2] << 8) | base[3]) >>> 0;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (a & mask) === (b & mask);
}

const BLOCKED_V4: Array<[number[], number]> = [
  [[0, 0, 0, 0], 8],
  [[10, 0, 0, 0], 8],
  [[100, 64, 0, 0], 10],
  [[127, 0, 0, 0], 8],
  [[169, 254, 0, 0], 16],
  [[172, 16, 0, 0], 12],
  [[192, 0, 0, 0], 24],
  [[192, 0, 2, 0], 24],
  [[192, 168, 0, 0], 16],
  [[198, 18, 0, 0], 15],
  [[198, 51, 100, 0], 24],
  [[203, 0, 113, 0], 24],
  [[224, 0, 0, 0], 4],
  [[240, 0, 0, 0], 4],
];

export function isPublicIPv4(s: string): boolean {
  const ip = parseIPv4(s);
  if (!ip) return false;
  return !BLOCKED_V4.some(([base, bits]) => inV4(ip, base, bits));
}

/** Expands an IPv6 string (no brackets, no zone) into 8 hextets. Handles embedded IPv4. */
export function parseIPv6(input: string): number[] | null {
  let s = input.toLowerCase();
  if (s.includes("%")) return null;
  const lastColon = s.lastIndexOf(":");
  if (lastColon === -1) return null;
  if (s.slice(lastColon + 1).includes(".")) {
    const v4 = parseIPv4(s.slice(lastColon + 1));
    if (!v4) return null;
    s = `${s.slice(0, lastColon + 1)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  const want = 8;
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const parse = (part: string): number[] | null => {
    if (part === "") return [];
    const out: number[] = [];
    for (const h of part.split(":")) {
      if (!/^[0-9a-f]{1,4}$/.test(h)) return null;
      out.push(parseInt(h, 16));
    }
    return out;
  };
  const head = parse(halves[0]);
  if (!head) return null;
  if (halves.length === 1) {
    if (head.length !== want) return null;
    return head;
  }
  const rest = parse(halves[1]);
  if (!rest) return null;
  const zeros = want - head.length - rest.length;
  if (zeros < 1) return null;
  return [...head, ...new Array(zeros).fill(0), ...rest];
}

export function isPublicIPv6(s: string): boolean {
  const h = parseIPv6(s);
  if (!h) return false;
  if (h.every((x) => x === 0)) return false; // ::
  if (h.slice(0, 7).every((x) => x === 0) && h[7] === 1) return false; // ::1
  const v4of = (a: number, b: number) => `${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`;
  // ::ffff:0:0/96 (IPv4-mapped) and ::/96 (IPv4-compatible): judge the embedded IPv4.
  if (h.slice(0, 5).every((x) => x === 0) && (h[5] === 0xffff || h[5] === 0)) return isPublicIPv4(v4of(h[6], h[7]));
  if (h[0] === 0x64 && h[1] === 0xff9b && h.slice(2, 6).every((x) => x === 0)) return false; // 64:ff9b::/96
  if ((h[0] & 0xfe00) === 0xfc00) return false; // fc00::/7
  if ((h[0] & 0xffc0) === 0xfe80) return false; // fe80::/10
  if ((h[0] & 0xff00) === 0xff00) return false; // ff00::/8
  if (h[0] === 0x2001 && h[1] === 0x0db8) return false; // 2001:db8::/32
  return true;
}

export function isIpLiteral(host: string): boolean {
  return parseIPv4(host) !== null || host.includes(":");
}

export function isPublicIp(ip: string): boolean {
  return ip.includes(":") ? isPublicIPv6(ip) : isPublicIPv4(ip);
}

const BAD_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home.arpa", ".intranet", ".corp"];

/**
 * Normalises user input into a URL and checks shape rules (no DNS). Throws UnsafeUrlError.
 * Adds https:// when there is no scheme.
 */
export function normalizeInputUrl(input: string): URL {
  const trimmed = String(input ?? "").trim();
  if (!trimmed || trimmed.length > 2048) throw new UnsafeUrlError("Please enter a website address.");
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new UnsafeUrlError("That doesn't look like a website address.");
  }
  checkUrlShape(url);
  url.hash = "";
  return url;
}

/** Shape rules applied to the entered URL and to every redirect target. */
export function checkUrlShape(url: URL): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UnsafeUrlError("Only http and https websites are supported.");
  }
  if (url.username || url.password) throw new UnsafeUrlError("Website addresses with a username or password are not supported.");
  if (url.port && !((url.protocol === "http:" && url.port === "80") || (url.protocol === "https:" && url.port === "443"))) {
    throw new UnsafeUrlError("Only websites on the standard port are supported.");
  }
  const host = hostOf(url);
  if (!host) throw new UnsafeUrlError("That doesn't look like a website address.");
  if (isIpLiteral(host)) {
    if (!isPublicIp(host)) throw new UnsafeUrlError("That address points to a private network.");
    return;
  }
  if (!host.includes(".")) throw new UnsafeUrlError("Please enter a full domain, like example.com.");
  if (host === "localhost" || BAD_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new UnsafeUrlError("That address points to a private network.");
  }
}

/** Lowercased hostname without IPv6 brackets or a trailing dot. */
export function hostOf(url: URL): string {
  return url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
}

type DohAnswer = { Answer?: Array<{ type: number; data: string }> };

async function dohResolve(host: string, type: "A" | "AAAA"): Promise<string[]> {
  const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, {
    headers: { accept: "application/dns-json" },
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) throw new Error(`DoH ${res.status}`);
  const body = (await res.json()) as DohAnswer;
  const want = type === "A" ? 1 : 28;
  return (body.Answer ?? []).filter((a) => a.type === want).map((a) => a.data);
}

let nativeDns: boolean | null = null;

async function lookup(host: string, type: "A" | "AAAA"): Promise<string[]> {
  if (nativeDns !== false) {
    try {
      const r = await Deno.resolveDns(host, type);
      nativeDns = true;
      return r as string[];
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotFound" || /no records|not found|NXDOMAIN/i.test(String(err))) return [];
      if (nativeDns === true) return [];
      nativeDns = false;
      console.log("Deno.resolveDns unavailable, using DNS-over-HTTPS:", String(err).slice(0, 120));
    }
  }
  return dohResolve(host, type);
}

/** Resolves A and AAAA records. Throws UnsafeUrlError if none exist or any address is not public. */
export async function resolveHost(host: string): Promise<string[]> {
  if (isIpLiteral(host)) {
    if (!isPublicIp(host)) throw new UnsafeUrlError("That address points to a private network.");
    return [host];
  }
  const [a, aaaa] = await Promise.all([lookup(host, "A").catch(() => []), lookup(host, "AAAA").catch(() => [])]);
  const all = [...a, ...aaaa];
  if (all.length === 0) throw new UnsafeUrlError("We couldn't find that website. Check the address and try again.");
  if (!all.every(isPublicIp)) throw new UnsafeUrlError("That address points to a private network.");
  return all;
}

const resolvedCache = new Map<string, { at: number; p: Promise<string[]> }>();

/** Shape check plus DNS check (cached per host for 60s). */
export async function assertPublicUrl(url: URL): Promise<void> {
  checkUrlShape(url);
  const host = hostOf(url);
  let entry = resolvedCache.get(host);
  if (!entry || Date.now() - entry.at > 60_000) {
    entry = { at: Date.now(), p: resolveHost(host) };
    resolvedCache.set(host, entry);
    entry.p.catch(() => resolvedCache.delete(host));
  }
  await entry.p;
}

export function dnsMode(): string {
  return nativeDns === null ? "unknown" : nativeDns ? "Deno.resolveDns" : "DNS-over-HTTPS";
}
