"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { OpcaoPeriodo } from "@/lib/treino/relatorio";

// Barra de cima da página de relatório (não sai no PDF): voltar, escolher o
// período e gerar o PDF pela impressão do navegador ("Salvar como PDF").
export function BarraRelatorio({
  voltar,
  opcoes,
  periodo,
  de,
  ate,
  nomeArquivo,
}: {
  voltar: string;
  opcoes: OpcaoPeriodo[];
  periodo: string;
  de?: string;
  ate?: string;
  // Vira o nome sugerido do arquivo PDF (o navegador usa o título da página).
  nomeArquivo: string;
}) {
  const router = useRouter();
  const [escolha, setEscolha] = useState(periodo);
  const [inicio, setInicio] = useState(de ?? "");
  const [fim, setFim] = useState(ate ?? "");

  function trocar(valor: string) {
    setEscolha(valor);
    if (valor !== "datas") router.push(`?periodo=${valor}`);
  }

  function aplicarDatas(e: React.FormEvent) {
    e.preventDefault();
    if (inicio && fim) router.push(`?periodo=datas&de=${inicio}&ate=${fim}`);
  }

  function gerarPdf() {
    const titulo = document.title;
    document.title = nomeArquivo;
    window.print();
    document.title = titulo;
  }

  return (
    <div className="raias sticky top-0 z-10 bg-ink text-white print:hidden">
      <div className="mx-auto flex w-full max-w-[210mm] flex-wrap items-center gap-3 px-4 py-3">
        <Link
          href={voltar}
          className="rotulo -ml-2 flex min-h-[44px] items-center gap-1.5 rounded-full px-2 text-white/60 transition-colors hover:text-white"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
            <path d="M15 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Voltar
        </Link>

        {opcoes.length > 0 && (
          <label className="flex min-w-0 flex-1 items-center gap-2">
            <span className="rotulo shrink-0 text-white/50">Período</span>
            <select
              value={escolha}
              onChange={(e) => trocar(e.target.value)}
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/20 bg-ink-2 px-3 text-sm text-white"
            >
              {opcoes.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </select>
          </label>
        )}

        <button
          type="button"
          onClick={gerarPdf}
          className="flex min-h-[48px] items-center gap-2 rounded-full bg-tartan px-5 text-sm font-bold tracking-wide uppercase transition-colors hover:bg-tartan-escuro"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
            <path d="M12 4v11M7 11l5 5 5-5M5 20h14" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Baixar PDF
        </button>

        {escolha === "datas" && (
          <form onSubmit={aplicarDatas} className="flex w-full flex-wrap items-center gap-2">
            <input
              type="date"
              value={inicio}
              onChange={(e) => setInicio(e.target.value)}
              aria-label="De"
              className="min-h-[44px] rounded-xl border border-white/20 bg-ink-2 px-3 text-sm text-white [color-scheme:dark]"
            />
            <span className="rotulo text-white/50">até</span>
            <input
              type="date"
              value={fim}
              onChange={(e) => setFim(e.target.value)}
              aria-label="Até"
              className="min-h-[44px] rounded-xl border border-white/20 bg-ink-2 px-3 text-sm text-white [color-scheme:dark]"
            />
            <button
              type="submit"
              disabled={!inicio || !fim}
              className="min-h-[44px] rounded-full border border-white/25 px-4 text-sm font-bold tracking-wide uppercase transition-colors hover:bg-white hover:text-ink disabled:opacity-40"
            >
              Aplicar
            </button>
          </form>
        )}

        <p className="w-full text-[11px] text-white/50">
          Em “Baixar PDF”, escolha <strong className="text-white/75">Salvar como PDF</strong> no destino da impressão.
        </p>
      </div>
    </div>
  );
}
