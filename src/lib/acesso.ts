import "server-only";
import { env } from "@/lib/env";

/** Validade da senha provisória. */
export const VALIDADE_HORAS = 48;

/**
 * Senha provisória forte (14 caracteres, gerador criptográfico), sempre com maiúscula,
 * minúscula e número (regra do projeto). Sem caracteres parecidos (0/O, 1/l/I).
 */
export function gerarSenhaProvisoria(): string {
  const mai = "ABCDEFGHJKLMNPQRSTUVWXYZ", min = "abcdefghijkmnopqrstuvwxyz", num = "23456789";
  const todos = mai + min + num;
  const pick = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];
  const chars = [pick(mai), pick(min), pick(num), ...Array.from({ length: 11 }, () => pick(todos))];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/** Marca guardada no app_metadata (só o servidor com service_role consegue alterar). */
export function marcaProvisoria() {
  return { senha_provisoria: true, senha_expira: new Date(Date.now() + VALIDADE_HORAS * 3600_000).toISOString() };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Envia o e-mail de acesso pelo Brevo (API HTTPS), se configurado.
 * Retorna false quando o envio não está configurado ou falhou — nesse caso a tela do Master
 * mostra a senha UMA vez para a Bynext repassar ao cliente.
 */
export async function enviarEmailDeAcesso(para: string, empresa: string, senha: string): Promise<boolean> {
  const link = `${env.siteUrl}/login`;
  const html = `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;color:#1d1b26;max-width:520px;margin:auto;padding:24px">
<h2 style="color:#6d28d9;margin:0 0 16px">Seu acesso ao Bynext Admin</h2>
<p>Olá! A Bynext Soluções Digitais criou o acesso de <strong>${esc(empresa)}</strong> ao painel onde você atualiza o seu site.</p>
<p style="background:#f4effe;border-radius:8px;padding:14px 16px;line-height:1.7">
Endereço: <a href="${esc(link)}">${esc(link)}</a><br>Usuário: <strong>${esc(para)}</strong><br>Senha provisória: <strong style="font-family:monospace;font-size:16px">${esc(senha)}</strong></p>
<p>No primeiro acesso você vai criar a sua própria senha. A senha provisória vale por ${VALIDADE_HORAS} horas.</p>
<p style="color:#6b6880;font-size:13px">Não compartilhe este e-mail. Se você não esperava esta mensagem, ignore-a.</p>
<p style="color:#6b6880;font-size:12px;margin-top:28px">Painel desenvolvido e gerenciado por Bynext Soluções Digitais</p>
</body></html>`;

  return enviarPeloBrevo(para, "Seu acesso ao Bynext Admin", html, "enviarEmailDeAcesso");
}

/** Envio pelo Brevo (API HTTPS). Retorna false se não configurado ou se falhou. */
async function enviarPeloBrevo(para: string, assunto: string, html: string, rotulo: string): Promise<boolean> {
  const chave = process.env.BREVO_API_KEY;
  const remetente = process.env.EMAIL_REMETENTE;
  if (!chave || !remetente) return false;
  try {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": chave, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: "Bynext Soluções Digitais", email: remetente },
        to: [{ email: para }],
        subject: assunto,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) console.error(rotulo, r.status);
    return r.ok;
  } catch (e) {
    console.error(rotulo, (e as Error).name);
    return false;
  }
}

/** Código de 6 dígitos da segunda etapa do acesso Master. */
export async function enviarCodigoMaster(para: string, codigo: string): Promise<boolean> {
  const html = `<!doctype html><html lang="pt-BR"><body style="font-family:Arial,sans-serif;color:#1d1b26;max-width:520px;margin:auto;padding:24px">
<h2 style="color:#6d28d9;margin:0 0 16px">Seu código de acesso</h2>
<p>Use este código para entrar no painel Master do Bynext Admin:</p>
<p style="background:#f4effe;border-radius:8px;padding:18px;text-align:center;font-family:monospace;font-size:30px;letter-spacing:8px;font-weight:bold">${esc(codigo)}</p>
<p>O código vale por <strong>10 minutos</strong>.</p>
<p style="color:#6b6880;font-size:13px">Se não foi você que tentou entrar, alguém sabe a sua senha: troque-a assim que possível. Não passe este código para ninguém.</p>
</body></html>`;
  return enviarPeloBrevo(para, `${codigo} é o seu código do Bynext Admin`, html, "enviarCodigoMaster");
}
