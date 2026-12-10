// NEXT_PUBLIC_* values must be referenced literally so Next inlines them into the client bundle.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

function required(name: string, value: string): string {
  if (!value) throw new Error(`${name} is not set. Add it to .env.local.`);
  return value;
}

/** Supabase project URL. Throws a clear error when the env var is missing. */
export function supabaseUrl(): string {
  return required("NEXT_PUBLIC_SUPABASE_URL", url).replace(/\/+$/, "");
}

/** Supabase publishable (anon) key. Throws a clear error when the env var is missing. */
export function supabasePublishableKey(): string {
  return required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", publishableKey);
}
