import Link from "next/link";

// Atalho para o relatório em PDF de um plano. "contorno" é o botão fino dos
// cabeçalhos escuros; "cheio" é o botão de pílula do painel do treinador.
export function BotaoExportarPdf({ planoId, estilo = "contorno" }: { planoId: string; estilo?: "contorno" | "pilula" }) {
  const icone = (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M7 3h7l5 5v13H7z" strokeLinejoin="round" />
      <path d="M14 3v5h5M10 13h6M10 17h6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  return estilo === "pilula" ? (
    <Link
      href={`/relatorio/${planoId}`}
      className="flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 px-5 text-sm font-bold tracking-wide uppercase transition-colors hover:bg-white hover:text-ink"
    >
      {icone}
      Exportar PDF
    </Link>
  ) : (
    <Link
      href={`/relatorio/${planoId}`}
      className="rotulo flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/20 px-3 text-white/70 transition-colors hover:border-white/50 hover:text-white"
    >
      {icone}
      Exportar PDF
    </Link>
  );
}
