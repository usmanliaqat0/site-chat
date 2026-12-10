import Link from "next/link";
import { Logo } from "@/components/ui/Logo";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-5 py-16 text-center">
      <Logo />
      <h1 className="text-2xl font-semibold text-fg">Page not found</h1>
      <p className="text-muted">The page you are looking for does not exist.</p>
      <Link
        href="/"
        className="inline-flex h-10 items-center rounded-control bg-brand px-4 text-sm font-medium text-brand-fg hover:bg-brand-hover"
      >
        Go to the home page
      </Link>
    </main>
  );
}
