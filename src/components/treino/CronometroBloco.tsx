"use client";

import { useEffect, useState } from "react";
import { formatarDuracao, tempoDoBloco, type CronoBloco } from "@/lib/treino/periodos";

function agoraMs(): number {
  return Date.now();
}

// Cronômetro geral do bloco (período) — quanto tempo o bloco está levando.
// Começa sozinho na primeira série gravada no bloco, ou no "Iniciar".
export function CronometroBloco({
  crono,
  escuro = true,
  encerrado = false,
  onIniciar,
  onPausar,
  onContinuar,
  onZerar,
}: {
  crono: CronoBloco | undefined;
  escuro?: boolean;
  // Treino concluído: só mostra o tempo, sem botões.
  encerrado?: boolean;
  onIniciar: () => void;
  onPausar: () => void;
  onContinuar: () => void;
  onZerar: () => void;
}) {
  const [ms, setMs] = useState(0);
  const pausado = crono?.pausadoEm != null;

  useEffect(() => {
    if (!crono) return;
    const tique = () => setMs(tempoDoBloco(crono, agoraMs()));
    const primeiro = setTimeout(tique, 0);
    if (pausado) return () => clearTimeout(primeiro);
    const id = setInterval(tique, 1000);
    return () => {
      clearTimeout(primeiro);
      clearInterval(id);
    };
  }, [crono, pausado]);

  const botao = `min-h-[40px] rounded-full px-3 text-xs font-semibold transition-colors ${
    escuro ? "bg-white/10 text-white hover:bg-white/20" : "bg-ash/60 text-ink hover:bg-ash"
  }`;

  if (!crono && encerrado) return null;
  if (!crono) {
    return (
      <button type="button" onClick={onIniciar} className={botao} aria-label="Iniciar o cronômetro do bloco">
        Iniciar cronômetro
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <span
        role="timer"
        aria-label={`Tempo do bloco: ${formatarDuracao(ms)}${pausado ? ", pausado" : ""}`}
        className={`font-display min-w-[4.5rem] text-right text-xl leading-none font-bold tabular-nums ${
          pausado && !encerrado ? "animate-pulsar" : ""
        } ${escuro ? "text-white" : "text-ink"}`}
      >
        {formatarDuracao(ms)}
      </span>
      {encerrado ? null : pausado ? (
        <button type="button" onClick={onContinuar} className={botao} aria-label="Continuar o cronômetro do bloco">
          ▶
        </button>
      ) : (
        <button type="button" onClick={onPausar} className={botao} aria-label="Pausar o cronômetro do bloco">
          ❚❚
        </button>
      )}
      {pausado && !encerrado && (
        <button type="button" onClick={onZerar} className={botao} aria-label="Zerar o cronômetro do bloco">
          Zerar
        </button>
      )}
    </div>
  );
}
