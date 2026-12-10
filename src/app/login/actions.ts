"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createAuthAdminClient, createClient } from "@/lib/supabase/server";
import { destinoPara, getSessao } from "@/lib/auth";
import { env } from "@/lib/env";
import { enviarCodigoDaSessao } from "@/lib/master";
import { ipDoVisitante, limparFalhas, loginBloqueado, registrarFalha } from "@/lib/limite";

const MSG_BLOQUEIO = "Muitas tentativas. Por segurança, aguarde 15 minutos e tente novamente.";

export type FormState = { erro?: string; ok?: string; email?: string } | undefined;

const emailSchema = z.string().trim().toLowerCase().email().max(254);

export async function entrar(_: FormState, form: FormData): Promise<FormState> {
  const emailDigitado = String(form.get("email") ?? "").slice(0, 254);
  const parsed = z
    .object({ email: emailSchema, senha: z.string().min(1).max(200) })
    .safeParse({ email: form.get("email"), senha: form.get("senha") });
  // Mensagem genérica: não revela se o e-mail existe.
  if (!parsed.success) return { erro: "E-mail ou senha incorretos.", email: emailDigitado };

  // Limite de tentativas (por e-mail e por IP real do visitante).
  const ip = await ipDoVisitante();
  if (await loginBloqueado(parsed.data.email, ip)) return { erro: MSG_BLOQUEIO, email: emailDigitado };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.senha });
  if (error) {
    await registrarFalha(parsed.data.email, ip);
    if (error.status === 429) return { erro: "Muitas tentativas. Aguarde alguns minutos e tente novamente.", email: emailDigitado };
    if (error.code === "email_not_confirmed") return { erro: "Confirme seu e-mail pelo link que enviamos antes de entrar.", email: emailDigitado };
    return { erro: "E-mail ou senha incorretos.", email: emailDigitado };
  }

  await limparFalhas(parsed.data.email);

  const s = await getSessao();
  if (!s) return { erro: "Não foi possível iniciar a sessão.", email: emailDigitado };
  if (s.senhaExpirada) {
    await supabase.auth.signOut();
    return { erro: "Sua senha provisória venceu. Peça uma nova à equipe Bynext.", email: emailDigitado };
  }
  if (!s.isPlatformAdmin && !s.membership) {
    await supabase.auth.signOut();
    return { erro: "Seu acesso está suspenso ou ainda não foi liberado. Fale com a equipe Bynext.", email: emailDigitado };
  }
  if (s.senhaProvisoria) redirect("/definir-senha");
  if (s.isPlatformAdmin) {
    // Segunda etapa do Master: código de 6 dígitos no e-mail.
    const enviado = await enviarCodigoDaSessao();
    redirect(enviado ? "/login/verificacao" : "/login/verificacao?falha=1");
  }
  redirect(destinoPara(s));
}

export async function verificarCodigo(_: FormState, form: FormData): Promise<FormState> {
  const code = String(form.get("codigo") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { erro: "Digite os 6 números do código que chegou no seu e-mail." };

  const supabase = await createClient();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) redirect("/login");

  // Limite extra por conta e por IP (além das 5 tentativas por código no banco).
  const chave = `mfa:${u.user.id}`;
  const ip = await ipDoVisitante();
  if (await loginBloqueado(chave, ip)) return { erro: MSG_BLOQUEIO };

  const { data, error } = await supabase.rpc("verificar_codigo_master", { p_codigo: code });
  if (error) { console.error("verificarCodigo", error.code); return { erro: "Não foi possível verificar agora. Tente de novo." }; }
  if (data === "ok") {
    await limparFalhas(chave);
    redirect("/master");
  }
  await registrarFalha(chave, ip);
  if (data === "expirado") return { erro: "Este código venceu. Clique em \"Mandar outro código\"." };
  if (data === "bloqueado") return { erro: "Muitas tentativas com este código. Clique em \"Mandar outro código\"." };
  return { erro: "Código errado. Confira o e-mail e tente de novo." };
}

export async function reenviarCodigo(_: FormState): Promise<FormState> {
  const supabase = await createClient();
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) redirect("/login");
  // Cada reenvio conta como tentativa: impede disparar e-mails sem parar.
  const chave = `reenvio:${u.user.id}`;
  const ip = await ipDoVisitante();
  if (await loginBloqueado(chave, ip)) return { erro: MSG_BLOQUEIO };
  await registrarFalha(chave, ip);
  const ok = await enviarCodigoDaSessao();
  return ok ? { ok: "Mandamos um código novo para o seu e-mail." } : { erro: "Não conseguimos enviar o e-mail agora. Tente de novo em instantes." };
}

export async function recuperarSenha(_: FormState, form: FormData): Promise<FormState> {
  const ok = { ok: "Se este e-mail tiver acesso ao Bynext Admin, você receberá um link para criar uma nova senha em alguns minutos." };
  const parsed = emailSchema.safeParse(form.get("email"));
  if (!parsed.success) return ok;
  // Cada pedido conta como tentativa: impede usar o formulário para disparar e-mails em massa.
  const ip = await ipDoVisitante();
  if (await loginBloqueado(`rec:${parsed.data}`, ip)) return ok;
  await registrarFalha(`rec:${parsed.data}`, ip);
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, { redirectTo: `${env.siteUrl}/definir-senha` });
  return ok; // mesma resposta sempre (não revela quem tem conta)
}

const senhaSchema = z
  .string()
  .min(10, "A senha precisa ter pelo menos 10 caracteres.")
  .max(200)
  .regex(/[a-z]/, "Inclua uma letra minúscula.")
  .regex(/[A-Z]/, "Inclua uma letra maiúscula.")
  .regex(/\d/, "Inclua um número.");

export async function definirSenha(_: FormState, form: FormData): Promise<FormState> {
  const senha = String(form.get("senha") ?? "");
  if (senha !== String(form.get("confirmacao") ?? "")) return { erro: "As senhas não conferem." };
  const parsed = senhaSchema.safeParse(senha);
  if (!parsed.success) return { erro: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) {
    if (error.code === "same_password") return { erro: "Escolha uma senha diferente da anterior." };
    if (error.code === "weak_password") return { erro: "Senha fraca. Use letras maiúsculas, minúsculas e números." };
    return { erro: "Não foi possível salvar a senha. Abra o link do e-mail novamente." };
  }
  // Retira a marca de senha provisória (só o servidor consegue).
  const { data: u } = await supabase.auth.getUser();
  if (u.user?.app_metadata?.senha_provisoria) {
    const { error: eMeta } = await createAuthAdminClient().updateUserById(u.user.id, { app_metadata: { senha_provisoria: false, senha_expira: null } });
    if (eMeta) { console.error("definirSenha.meta", eMeta.code); return { erro: "Senha salva, mas não foi possível concluir. Tente entrar novamente." }; }
  }
  // Encerra todas as sessões e pede login com a nova senha.
  await supabase.auth.signOut({ scope: "global" });
  redirect("/login?senha=ok");
}

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
