import type { ReactNode } from "react";
import { LogoSlot } from "./ui";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-aside">
        <div>
          <LogoSlot size="lg" />
          <h1>Bem-vindo ao Bynext Admin</h1>
          <p>Gerencie o conteúdo do seu site em um só lugar: produtos, preços, fotos e informações do seu negócio.</p>
        </div>
        <p className="small muted">Painel desenvolvido e gerenciado por Bynext Soluções Digitais</p>
      </aside>
      <main className="auth-main">
        <div className="auth-card">{children}</div>
      </main>
    </div>
  );
}
