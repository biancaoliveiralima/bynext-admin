import type { CookieOptions } from "@supabase/ssr";

/**
 * Endurece os cookies de sessão do Supabase.
 * O navegador nunca usa o Supabase diretamente, então o token não precisa ser legível por JavaScript.
 */
export function cookieSeguro(options: CookieOptions = {}): CookieOptions {
  return {
    ...options,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && !(process.env.SITE_URL ?? "").startsWith("http://localhost"),
    path: "/",
  };
}
