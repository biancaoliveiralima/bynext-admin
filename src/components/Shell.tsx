"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Icon, LogoSlot } from "./ui";

type NavItem = { href: string; label: string; icon: string };

export function Shell({
  area, nav, user, sairAction, children,
}: {
  area: "master" | "cliente";
  nav: NavItem[];
  user: { nome: string; detalhe: string };
  sairAction: () => Promise<void>;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const root = nav[0].href;
  const isActive = (href: string) => (href === root ? pathname === href : pathname.startsWith(href));
  const initials = user.nome.replace(/[^A-Za-zÀ-ú ]/g, " ").trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?";

  return (
    <div className="shell">
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? "open" : ""}`} aria-label="Menu principal">
        <div className="sidebar-head">
          <LogoSlot />
          <span className="product-name">
            <strong>Bynext Admin</strong> · {area === "master" ? "Painel Master" : "Portal do cliente"}
          </span>
        </div>
        <nav className="nav">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} className={isActive(item.href) ? "active" : ""} onClick={() => setOpen(false)}>
              <Icon name={item.icon} />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="user-chip">
            <div className="avatar">{initials}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 560, overflow: "hidden", textOverflow: "ellipsis" }}>{user.nome}</div>
              <div className="muted small">{user.detalhe}</div>
            </div>
          </div>
          <Link href="/definir-senha" className="btn btn-ghost" style={{ marginTop: 10, paddingLeft: 0 }}>
            <span style={{ width: 16, height: 16, display: "block" }}><Icon name="key" /></span>
            Trocar senha
          </Link>
          <form action={sairAction}>
            <button type="submit" className="btn btn-ghost" style={{ paddingLeft: 0 }}>
              <span style={{ width: 16, height: 16, display: "block" }}><Icon name="logout" /></span>
              Sair
            </button>
          </form>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="btn btn-secondary" style={{ width: 40, padding: 0 }} onClick={() => setOpen(true)} aria-label="Abrir menu">
            <span style={{ width: 20, height: 20, display: "block" }}><Icon name="menu" /></span>
          </button>
          <LogoSlot />
          <div className="avatar">{initials}</div>
        </header>
        <main className="content">{children}</main>
        <footer className="signature">Painel desenvolvido e gerenciado por Bynext Soluções Digitais</footer>
      </div>
    </div>
  );
}
