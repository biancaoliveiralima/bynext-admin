import type { Metadata } from "next";
import { connection } from "next/server";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Bynext Admin", template: "%s · Bynext Admin" },
  description: "Gerencie o conteúdo do seu site em um só lugar.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Todas as páginas são geradas na hora: necessário para o nonce da CSP (ver proxy.ts).
  await connection();
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
