import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { cookieSeguro } from "@/lib/supabase/cookies";

// Renova a sessão (cookies) e barra visitantes sem login nas áreas internas.
// A autorização de verdade (papel, tenant, MFA) é feita no servidor de cada página/ação e na RLS.
// CSP (Fase 5): só roda script com o "nonce" sorteado a cada página. Um script injetado
// por um atacante não tem o nonce e o navegador recusa executar.
function politicaDeSeguranca(nonce: string) {
  const supabase = process.env.SUPABASE_URL ?? "";
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${supabase}`,
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    dev ? "" : "upgrade-insecure-requests",
  ].filter(Boolean).join("; ");
}

export async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = politicaDeSeguranca(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const seguir = () => {
    const r = NextResponse.next({ request: { headers: requestHeaders } });
    r.headers.set("Content-Security-Policy", csp);
    return r;
  };
  let response = seguir();

  const supabase = createServerClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        requestHeaders.set("cookie", request.cookies.toString());
        response = seguir();
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, cookieSeguro(options)));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const logado = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const area = path.startsWith("/master") || path.startsWith("/painel") || path.startsWith("/definir-senha");

  if (area && !logado) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg|favicon.ico|api/public).*)"],
};
