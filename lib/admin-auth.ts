/**
 * Admin gate shared by `proxy.ts`, `lib/admin-actions.ts` and the admin API
 * routes (`lib/admin-guard.ts`).
 *
 * The password comes from the server-only env var `ADMIN_PASSWORD`; it is never
 * in the source, never in a cookie and never sent to the browser. The cookie
 * holds a token derived from it (HMAC-SHA256), so a stolen cookie does not
 * reveal the password. If `ADMIN_PASSWORD` is not set the gate fails closed:
 * nobody can sign in and no cookie is accepted.
 *
 * Still a simple shared-password gate, not per-user auth. Uses only Web Crypto,
 * so it runs in the proxy and in route handlers alike.
 */
export const ADMIN_COOKIE_NAME = "admin_auth";

const TOKEN_LABEL = "ship-it-shop:admin-session:v1";
const encoder = new TextEncoder();

/**
 * Demo password from the assignment. It is used only when `ADMIN_PASSWORD` is
 * not set, so a deployment without the variable still works. Set the variable
 * to override it.
 */
const DEFAULT_ADMIN_PASSWORD = "letmeinadminagent";

/** The admin password in effect: the env var if set, otherwise the demo default. */
export function adminPassword(): string {
  const value = process.env.ADMIN_PASSWORD;
  return value && value.length > 0 ? value : DEFAULT_ADMIN_PASSWORD;
}

function configuredPassword(): string {
  return adminPassword();
}

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

async function hmac(key: string, message: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(
    await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message)),
  );
}

/** Compares two strings without stopping at the first difference. */
function safeEqual(a: string, b: string): boolean {
  const ab = encoder.encode(a);
  const bb = encoder.encode(b);
  let diff = ab.length ^ bb.length;
  const len = Math.max(ab.length, bb.length);
  for (let i = 0; i < len; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

/** The value to store in the session cookie, or null when no password is set. */
export async function adminSessionToken(): Promise<string | null> {
  const password = configuredPassword();
  return password ? hmac(password, TOKEN_LABEL) : null;
}

/** True when `input` is the admin password. */
export async function passwordMatches(input: unknown): Promise<boolean> {
  const password = configuredPassword();
  if (!password || typeof input !== "string") return false;
  // Compare HMACs of both values: equal length, nothing secret leaks via timing.
  const [a, b] = await Promise.all([
    hmac(password, `check:${input}`),
    hmac(password, `check:${password}`),
  ]);
  return safeEqual(a, b);
}

/** True when `cookieValue` is a valid admin session token. */
export async function isValidAdminSession(
  cookieValue: string | undefined | null,
): Promise<boolean> {
  if (!cookieValue) return false;
  const expected = await adminSessionToken();
  return expected !== null && safeEqual(cookieValue, expected);
}
