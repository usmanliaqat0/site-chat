import { test } from "node:test";
import assert from "node:assert/strict";
import { capText, decodeEntities, htmlToText } from "../supabase/functions/_shared/html.ts";
import { normalizeUrl, rankLinks } from "../supabase/functions/_shared/links.ts";
import { isPublicIp, normalizeInputUrl, parseIPv6 } from "../supabase/functions/_shared/ssrf.ts";
import { parseRobots } from "../supabase/functions/_shared/robots.ts";

const long = "Lorem ipsum dolor sit amet consectetur. ".repeat(10);

test("htmlToText strips scripts, styles, comments and chrome", () => {
  const html = `<html><head><title>Acme &amp; Co | Home</title><meta name="description" content="We build &quot;things&quot;.">
  <style>body{color:red}</style><script>var x = "<p>bad</p>";</script></head>
  <body><nav>Menu Home About</nav><!-- hidden comment --><h1>Welcome</h1><p>${long}</p>
  <noscript>enable js</noscript><svg><text>icon</text></svg><footer>Copyright</footer></body></html>`;
  const page = htmlToText(html);
  assert.equal(page.title, "Acme & Co | Home");
  assert.equal(page.description, 'We build "things".');
  assert.match(page.text, /Welcome\n+Lorem ipsum/);
  for (const bad of ["color:red", "bad", "hidden comment", "enable js", "icon", "Menu Home", "Copyright"]) {
    assert.ok(!page.text.includes(bad), `should not contain ${bad}`);
  }
});

test("htmlToText prefers <main> when it has enough text", () => {
  const page = htmlToText(`<body><div>Sidebar junk</div><main><p>${long}</p></main></body>`);
  assert.ok(!page.text.includes("Sidebar"));
  assert.ok(page.text.startsWith("Lorem"));
});

test("htmlToText falls back to first h1 for the title and survives unclosed tags", () => {
  const page = htmlToText(`<body><h1>Big &#x41;&#66;C</h1><p>text</p><script>never closed`);
  assert.equal(page.title, "Big ABC");
  assert.ok(!page.text.includes("never closed"));
});

test("decodeEntities handles numeric, named and invalid entities", () => {
  assert.equal(decodeEntities("&lt;a&gt; &#39;x&#39; &nbsp;&#128512; &#xD800; &bogus;"), "<a> 'x'  😀   &bogus;");
});

test("capText cuts at a boundary and never exceeds the cap", () => {
  const text = "First sentence here. Second sentence is longer than the first one. Third.";
  const cut = capText(text, 30);
  assert.ok(cut.length <= 30);
  assert.equal(cut, "First sentence here.");
  assert.equal(capText("short", 50), "short");
});

test("normalizeUrl drops tracking params, hash, trailing slash and index.html", () => {
  assert.equal(normalizeUrl("https://EXAMPLE.com/About/?utm_source=x&gclid=1&id=2#top"), "https://example.com/About?id=2");
  assert.equal(normalizeUrl("https://example.com/blog/index.html"), "https://example.com/blog");
  assert.equal(normalizeUrl("https://example.com/"), "https://example.com/");
});

test("rankLinks scores nav and keywords, skips junk, keeps same site", () => {
  const html = `<header><nav>
    <a href="/about">About</a><a href="/pricing/">Pricing</a><a href="/login">Login</a>
  </nav></header>
  <main>
    <a href="/blog/2024/05/some-post?ref=1">Post</a>
    <a href="https://www.example.com/services">Services</a>
    <a href="https://other.com/about">Other</a>
    <a href="/brochure.pdf">PDF</a>
    <a href="mailto:hi@example.com">Mail</a>
    <a href="/privacy-policy">Privacy</a>
    <a href="/random">Random</a>
    <a href="/about#team">About again</a>
  </main>
  <footer><a href="/contact">Get in touch</a></footer>`;
  const links = rankLinks(html, "https://example.com/");
  assert.deepEqual(links.slice(0, 4), [
    "https://example.com/about",
    "https://example.com/pricing",
    "https://example.com/contact",
    "https://www.example.com/services",
  ]);
  assert.ok(links.includes("https://example.com/random"));
  assert.equal(links.at(-1), "https://example.com/blog/2024/05/some-post?ref=1");
  for (const bad of ["login", "other.com", ".pdf", "mailto", "privacy"]) {
    assert.ok(!links.some((l) => l.includes(bad)), `should skip ${bad}`);
  }
  assert.equal(new Set(links).size, links.length);
});

test("IPv4 private and reserved ranges are blocked", () => {
  for (const ip of ["0.1.2.3", "10.0.0.1", "100.64.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255",
    "192.0.0.1", "192.0.2.1", "192.168.1.1", "198.18.0.1", "198.51.100.1", "203.0.113.1", "224.0.0.1", "255.255.255.255"]) {
    assert.equal(isPublicIp(ip), false, ip);
  }
  for (const ip of ["8.8.8.8", "1.1.1.1", "172.32.0.1", "100.128.0.1", "93.184.216.34"]) {
    assert.equal(isPublicIp(ip), true, ip);
  }
});

test("IPv6 private, mapped and reserved ranges are blocked", () => {
  for (const ip of ["::", "::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::a00:1", "fc00::1", "fd12:3456::1",
    "fe80::1", "ff02::1", "2001:db8::1", "::ffff:192.168.0.1"]) {
    assert.equal(isPublicIp(ip), false, ip);
  }
  for (const ip of ["2606:4700:4700::1111", "2001:4860:4860::8888", "::ffff:8.8.8.8"]) {
    assert.equal(isPublicIp(ip), true, ip);
  }
  assert.deepEqual(parseIPv6("::ffff:1.2.3.4"), [0, 0, 0, 0, 0, 0xffff, 0x102, 0x304]);
  assert.equal(parseIPv6("1::2::3"), null);
});

test("normalizeInputUrl applies shape rules", () => {
  assert.equal(normalizeInputUrl("  example.com/about ").toString(), "https://example.com/about");
  assert.equal(normalizeInputUrl("http://example.com:80/").toString(), "http://example.com/");
  for (const bad of ["ftp://x.com", "http://localhost", "printer.local", "http://user:pw@example.com",
    "example.com:8080", "http://192.168.1.1", "http://[::1]/", "intranet", "http://10.0.0.1", "javascript:alert(1)"]) {
    assert.throws(() => normalizeInputUrl(bad), undefined, bad);
  }
});

test("robots rules: specific agent group, longest match wins", () => {
  const robots = parseRobots(`User-agent: *\nDisallow: /\n\nUser-agent: SiteChatBot\nDisallow: /private\nAllow: /private/ok\n`);
  assert.equal(robots.isAllowed("https://x.com/about"), true);
  assert.equal(robots.isAllowed("https://x.com/private/a"), false);
  assert.equal(robots.isAllowed("https://x.com/private/ok/1"), true);
  const star = parseRobots(`User-agent: *\nDisallow: /admin\nDisallow: /*.php$`);
  assert.equal(star.isAllowed("https://x.com/admin/x"), false);
  assert.equal(star.isAllowed("https://x.com/index.php"), false);
  assert.equal(star.isAllowed("https://x.com/about"), true);
});
