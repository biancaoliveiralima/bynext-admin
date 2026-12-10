import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { caminhoSeguro } from "@/lib/auth";

const TIPOS: EmailOtpType[] = ["invite", "recovery", "signup", "email", "email_change"];

// Links dos e-mails (convite, recuperação de senha, confirmação) chegam aqui.
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = caminhoSeguro(url.searchParams.get("next"), "/");

  const destino = url.clone();
  destino.search = "";

  if (tokenHash && type && TIPOS.includes(type) && /^[A-Za-z0-9_-]{10,200}$/.test(tokenHash)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      destino.pathname = next;
      return NextResponse.redirect(destino);
    }
  }
  destino.pathname = "/login";
  destino.searchParams.set("erro", "link");
  return NextResponse.redirect(destino);
}
