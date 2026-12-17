"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Escopo } from "@/lib/treino/relatorio";

const ESCOPOS: { valor: Escopo; rotulo: string }[] = [
  { valor: "dia", rotulo: "Dia" },
  { valor: "semana", rotulo: "Semana" },
  { valor: "mes", rotulo: "Mês" },
];

function deslocar(iso: string, escopo: Escopo, passo: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  const data = new Date(Date.UTC(a, m - 1, d));
  if (escopo === "mes") {
    data.setUTCDate(1);
    data.setUTCMonth(data.getUTCMonth() + passo);
  } else {
    data.setUTCDate(data.getUTCDate() + passo * (escopo === "dia" ? 1 : 7));
  }
  return data.toISOString().slice(0, 10);
}

// Barra de cima da página de relatório (não sai no PDF): voltar, escolher
// dia, semana ou mês, e gerar o PDF pela impressão do navegador.
export function BarraRelatorio({
  voltar,
  escopo,
  data,
  rotulo,
  escolhePeriodo,
  nomeArquivo,
}: {
  voltar: string;
  escopo: Escopo;
  data: string;
  rotulo: string;
  // Planos sem calendário (blocos) não têm dia, semana nem mês pra escolher.
  escolhePeriodo: boolean;
  // Vira o nome sugerido do arquivo PDF (o navegador usa o título da página).
  nomeArquivo: string;
}) {
  const router = useRouter();
  const ir = (e: Escopo, d: string) => router.push(`?escopo=${e}&data=${d}`);

  function gerarPdf() {
    const titulo = document.title;
    document.title = nomeArquivo;
    window.print();
    document.title = titulo;
  }

  const botao = "min-h-[40px] rounded-md border border-white/20 px-3 text-sm transition-colors hover:bg-white/10";

  return (
    <div className="sticky top-0 z-10 bg-pista text-white print:hidden">
      <div className="mx-auto flex w-full max-w-[210mm] flex-wrap items-center gap-2 px-4 py-3">
        <Link href={voltar} className="mr-auto flex min-h-[40px] items-center text-sm text-white/70 hover:text-white">
          ← Voltar
        </Link>
        <button
          type="button"
          onClick={gerarPdf}
          className="min-h-[40px] rounded-md bg-white px-4 text-sm font-semibold text-ink transition-colors hover:bg-white/85"
        >
          Baixar PDF
        </button>

        {escolhePeriodo && (
          <div className="flex w-full flex-wrap items-center gap-2">
            <div className="flex overflow-hidden rounded-md border border-white/20" role="group" aria-label="Período">
              {ESCOPOS.map((e) => (
                <button
                  key={e.valor}
                  type="button"
                  aria-pressed={e.valor === escopo}
                  onClick={() => ir(e.valor, data)}
                  className={`min-h-[40px] px-3 text-sm ${e.valor === escopo ? "bg-white text-ink" : "hover:bg-white/10"}`}
                >
                  {e.rotulo}
                </button>
              ))}
            </div>
            <button type="button" aria-label="Anterior" onClick={() => ir(escopo, deslocar(data, escopo, -1))} className={botao}>
              ‹
            </button>
            <input
              type="date"
              value={data}
              onChange={(e) => e.target.value && ir(escopo, e.target.value)}
              aria-label="Data"
              className="min-h-[40px] rounded-md border border-white/20 bg-pista px-2 text-sm text-white [color-scheme:dark]"
            />
            <button type="button" aria-label="Próximo" onClick={() => ir(escopo, deslocar(data, escopo, 1))} className={botao}>
              ›
            </button>
            <span className="text-sm text-white/80">{rotulo}</span>
          </div>
        )}

        <p className="w-full text-[11px] text-white/75">
          Em “Baixar PDF”, escolha <strong className="text-white/75">Salvar como PDF</strong> no destino da impressão.
        </p>
      </div>
    </div>
  );
}
