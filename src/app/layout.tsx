import type { Metadata, Viewport } from "next";
import { Barlow_Semi_Condensed, Inter } from "next/font/google";
import "./globals.css";

// Títulos e números grandes: Barlow Semi Condensed, uma sans limpa de
// placar/sinalização, com algarismos tabulares. Texto, rótulos e números
// pequenos: Inter. (Antes eram Big Shoulders e IBM Plex Mono, que o Ariel
// achou com cara de "manuscrito" e difíceis de ler.)
const display = Barlow_Semi_Condensed({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700", "800", "900"],
});

const body = Inter({
  variable: "--font-body",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Plataforma de Treinamento",
  description: "Acompanhamento de treinos para atletas e treinador",
  applicationName: "Treinos",
  // No iPhone, "Adicionar à Tela de Início" abre em tela cheia.
  appleWebApp: { capable: true, title: "Treinos", statusBarStyle: "black-translucent" },
};

// Cor da barra do sistema no celular, igual ao topo escuro do site.
export const viewport: Viewport = {
  themeColor: "#0d0f12",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${display.variable} ${body.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
