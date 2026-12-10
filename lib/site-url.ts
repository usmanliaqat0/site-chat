export type ParsedSiteUrl = { ok: true; url: string } | { ok: false; message: string };

/** Validates a website address typed by a business owner and normalises it to a full URL. */
export function parseSiteUrl(input: string): ParsedSiteUrl {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, message: "Enter your website address." };

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return { ok: false, message: "That does not look like a website address." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, message: "Use an address that starts with http:// or https://." };
  }
  const host = parsed.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost")) {
    return { ok: false, message: "Use a public website address, not localhost." };
  }
  if (!host.includes(".")) {
    return { ok: false, message: "Enter a full address like yourbusiness.com." };
  }
  return { ok: true, url: parsed.toString() };
}

/** Business name for display, falling back to the site's hostname. */
export function displayName(businessName: string | null, siteUrl: string): string {
  if (businessName) return businessName;
  try {
    return new URL(siteUrl).hostname.replace(/^www\./, "");
  } catch {
    return siteUrl;
  }
}
