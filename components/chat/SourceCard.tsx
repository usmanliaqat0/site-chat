export type Source = {
  quote: string;
  title: string;
  url: string;
};

function displayUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return `${parsed.hostname}${path}`;
  } catch {
    return url;
  }
}

/** A quoted snippet from a saved page, shown under an answer. */
export function SourceCard({ quote, title, url }: Source) {
  return (
    <figure className="rounded-control border border-border bg-surface px-3 py-2 text-xs">
      <blockquote className="line-clamp-3 text-fg italic" dir="auto">
        &ldquo;{quote}&rdquo;
      </blockquote>
      <figcaption className="mt-1 truncate text-muted">
        <span className="font-medium text-fg">{title}</span>
        {" · "}
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-border underline-offset-2 hover:text-brand"
        >
          {displayUrl(url)}
        </a>
      </figcaption>
    </figure>
  );
}
