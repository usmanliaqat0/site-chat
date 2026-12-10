// Service-role Supabase client, rate limiting and IP hashing.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { HttpError } from "./http.ts";
import { toHex } from "./tokens.ts";

function loadSecretKey(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const key = (JSON.parse(raw) as Record<string, string>).default;
      if (key) return key;
    } catch {
      console.error("SUPABASE_SECRET_KEYS is not valid JSON; falling back to SUPABASE_SERVICE_ROLE_KEY");
    }
  }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  throw new Error("No Supabase secret key is configured");
}

export const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
export const secretKey = loadSecretKey();

export const admin = createClient(SUPABASE_URL, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** Counts one hit in a fixed window and throws 429 once `max` is exceeded. */
export async function rateLimit(bucket: string, key: string, windowSeconds: number, max: number): Promise<void> {
  const { data, error } = await admin.rpc("hit_rate_limit", {
    p_bucket: bucket,
    p_key: key,
    p_window_seconds: windowSeconds,
    p_max: max,
  });
  if (error) {
    console.error("hit_rate_limit failed", bucket, error.message);
    throw new HttpError(503, "unavailable", "The service is busy. Please try again.");
  }
  if (data !== true) throw new HttpError(429, "rate_limited", "Too many requests. Please try again later.");
}

let hmacKey: Promise<CryptoKey> | null = null;

/** HMAC-SHA256 of the IP keyed with the secret key, so raw IPs are never stored. */
export async function hashIp(ip: string): Promise<string> {
  hmacKey ??= crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secretKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(await crypto.subtle.sign("HMAC", await hmacKey, new TextEncoder().encode(ip)));
}
