// Cheap hand-written HTML to text. Pure (no Deno APIs) so Node tests can import it.
// Uses indexOf scanning for element removal to stay linear on large or malformed pages.

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'",
  copy: "©", reg: "®", trade: "™", hellip: "…", mdash: "—", ndash: "–",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,8});/gi, (m, ent: string) => {
    if (ent[0] === "#") {
      const code = ent[1] === "x" || ent[1] === "X" ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return " ";
      return String.fromCodePoint(code);
    }
    return NAMED[ent.toLowerCase()] ?? m;
  });
}

/** Removes every `<tag ...>...</tag>` block (case-insensitive). An unclosed block runs to the end. */
export function removeElements(html: string, tag: string): string {
  const lower = html.toLowerCase();
  const open = `<${tag}`;
  const close = `</${tag}`;
  let out = "";
  let pos = 0;
  while (pos < html.length) {
    let start = lower.indexOf(open, pos);
    // Require a tag boundary after the name (so <header> is not matched by <head).
    while (start !== -1 && /[a-z0-9-]/.test(lower[start + open.length] ?? "")) {
      start = lower.indexOf(open, start + 1);
    }
    if (start === -1) {
      out += html.slice(pos);
      break;
    }
    out += html.slice(pos, start);
    const end = lower.indexOf(close, start + open.length);
    if (end === -1) break;
    const gt = lower.indexOf(">", end);
    pos = gt === -1 ? html.length : gt + 1;
    out += " ";
  }
  return out;
}

export function removeComments(html: string): string {
  let out = "";
  let pos = 0;
  while (pos < html.length) {
    const start = html.indexOf("<!--", pos);
    if (start === -1) {
      out += html.slice(pos);
      break;
    }
    out += html.slice(pos, start);
    const end = html.indexOf("-->", start + 4);
    if (end === -1) break;
    pos = end + 3;
  }
  return out;
}

/** Inner HTML of the first `<tag>` element, or null. Not nesting-aware (fine for main/article/body/title/h1). */
export function innerOf(html: string, tag: string): string | null {
  const lower = html.toLowerCase();
  let start = lower.indexOf(`<${tag}`);
  while (start !== -1 && /[a-z0-9-]/.test(lower[start + tag.length + 1] ?? "")) {
    start = lower.indexOf(`<${tag}`, start + 1);
  }
  if (start === -1) return null;
  const gt = lower.indexOf(">", start);
  if (gt === -1) return null;
  const end = lower.lastIndexOf(`</${tag}`);
  return html.slice(gt + 1, end > gt ? end : html.length);
}

const BLOCK_TAGS =
  "address|article|aside|blockquote|br|dd|div|dl|dt|figcaption|figure|footer|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul|form|fieldset|legend|details|summary|option|label|button";
const BLOCK_RE = new RegExp(`<\\/?(?:${BLOCK_TAGS})\\b[^>]*>`, "gi");

export function cleanText(s: string): string {
  return s
    .replace(/\u0000/g, "")
    .replace(/[ \t\f\v\r ​]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Fragment to text: block tags become newlines, other tags vanish, entities decoded, whitespace collapsed. */
export function fragmentToText(fragment: string): string {
  const withBreaks = fragment.replace(BLOCK_RE, "\n").replace(/<[^>]*>/g, " ");
  return cleanText(decodeEntities(withBreaks));
}

function attr(tagSource: string, name: string): string | null {
  const m = tagSource.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  if (!m) return null;
  return m[2] ?? m[3] ?? m[4] ?? null;
}

export function metaDescription(html: string): string {
  const re = /<meta\b[^>]*>/gi;
  let m: RegExpExecArray | null;
  let og = "";
  while ((m = re.exec(html))) {
    const tag = m[0];
    const key = (attr(tag, "name") ?? attr(tag, "property") ?? "").toLowerCase();
    if (key === "description") return cleanText(decodeEntities(attr(tag, "content") ?? ""));
    if (key === "og:description" && !og) og = cleanText(decodeEntities(attr(tag, "content") ?? ""));
  }
  return og;
}

/** Charset from a `<meta charset>` or `<meta http-equiv content="...charset=">` tag. */
export function metaCharset(htmlHead: string): string | null {
  const m = htmlHead.match(/<meta[^>]+charset\s*=\s*["']?\s*([a-z0-9_.:-]+)/i);
  return m ? m[1].toLowerCase() : null;
}

export type ParsedPage = { title: string; text: string; description: string };

const STRIP_TAGS = ["script", "style", "noscript", "svg", "template", "iframe"];
const CHROME_TAGS = ["nav", "header", "footer", "aside", "form"];

export function htmlToText(html: string): ParsedPage {
  let doc = removeComments(html);
  for (const tag of STRIP_TAGS) doc = removeElements(doc, tag);

  const titleInner = innerOf(doc, "title");
  let title = titleInner ? cleanText(decodeEntities(titleInner.replace(/<[^>]*>/g, " "))).replace(/\n/g, " ") : "";
  if (!title) {
    const h1 = innerOf(doc, "h1");
    if (h1) title = fragmentToText(h1).replace(/\n/g, " ");
  }
  title = title.slice(0, 200);

  const description = metaDescription(doc).slice(0, 500);

  let text = "";
  for (const tag of ["main", "article"]) {
    const inner = innerOf(doc, tag);
    if (inner) {
      const t = fragmentToText(inner);
      if (t.length > 200) {
        text = t;
        break;
      }
    }
  }
  if (!text) {
    let body = innerOf(doc, "body") ?? doc;
    body = removeElements(body, "head");
    for (const tag of CHROME_TAGS) body = removeElements(body, tag);
    text = fragmentToText(body);
  }
  return { title, text, description };
}

/** Cuts text to at most `max` chars at a sentence or whitespace boundary, never mid-surrogate. */
export function capText(text: string, max: number): string {
  if (text.length <= max) return text;
  let cut = text.slice(0, max);
  const sentence = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(".\n"), cut.lastIndexOf("\n"));
  if (sentence > max * 0.6) {
    cut = cut.slice(0, sentence + 1);
  } else {
    const space = cut.lastIndexOf(" ");
    if (space > max * 0.6) cut = cut.slice(0, space);
  }
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut.trim();
}
