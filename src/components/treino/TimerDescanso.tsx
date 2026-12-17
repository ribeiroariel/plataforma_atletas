"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

function formatar(seg: number): string {
  const m = Math.floor(seg / 60);
  const s = seg % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// Cronômetro de intervalo flutuante. Abre quando uma série é gravada e conta
// o tempo desde ali (o mesmo intervalo que fica salvo na série seguinte),
// com o descanso da planilha como meta. Guarda o instante de início (e não
// "quantos segundos passaram") pra continuar certo mesmo se o celular
// bloquear a tela ou o navegador pausar os timers no meio.
const nadaMuda = () => () => {};

// Vai direto no <body>: dentro da sessão, a animação de entrada deixa um
// transform no contêiner, e aí o "fixed" passava a valer para a sessão e não
// para a tela — o cronômetro ia parar lá no fim da página, fora de vista.
export function TimerDescanso(props: Parameters<typeof Cronometro>[0]) {
  const noNavegador = useSyncExternalStore(nadaMuda, () => true, () => false);
  return noNavegador ? createPortal(<Cronometro {...props} />, document.body) : null;
}

function Cronometro({
  inicio,
  alvo,
  titulo,
  onAjustar,
  onFechar,
}: {
  inicio: number;
  alvo: number;
  titulo: string;
  onAjustar: (deltaSeg: number) => void;
  onFechar: () => void;
}) {
  const [passou, setPassou] = useState(() => Math.max(0, Math.floor((Date.now() - inicio) / 1000)));

  useEffect(() => {
    function tique() {
      setPassou(Math.max(0, Math.floor((Date.now() - inicio) / 1000)));
    }
    tique();
    const id = setInterval(tique, 250);
    return () => clearInterval(id);
  }, [inicio]);

  const acabou = passou >= alvo;

  // Vibra uma vez quando o descanso da planilha se cumpre.
  useEffect(() => {
    if (acabou && typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate([180, 90, 180]);
    }
  }, [acabou]);

  const fracao = alvo > 0 ? Math.min(1, passou / alvo) : 1;
  const falta = Math.max(0, alvo - passou);

  return (
    <div
      role="timer"
      aria-live="off"
      aria-label={`Intervalo: ${formatar(passou)} de ${formatar(alvo)}`}
      className={`animate-subir fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md overflow-hidden rounded-2xl text-white shadow-2xl shadow-ink/40 ring-1 md:right-6 md:bottom-6 md:left-auto md:mx-0 md:w-96 ${
        acabou ? "bg-ok ring-ok" : "bg-pista ring-white/10"
      }`}
    >
      <div className="flex items-center gap-3 px-4 pt-3 pb-2.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-white/80">{titulo}</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-5xl leading-none font-bold tabular-nums">{formatar(passou)}</span>
            <span className="text-sm font-medium text-white/80 tabular-nums">
              {acabou ? "Descanso cumprido · bora!" : `faltam ${formatar(falta)}`}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onFechar}
          aria-label="Fechar cronômetro"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="flex items-center gap-2 px-4 pb-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/20">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ease-linear ${acabou ? "bg-white" : "bg-tartan"}`}
            style={{ width: `${fracao * 100}%` }}
          />
        </div>
        <span className="text-xs font-medium text-white/80 tabular-nums">meta {formatar(alvo)}</span>
        <button
          type="button"
          onClick={() => onAjustar(-15)}
          aria-label="Meta 15 segundos menor"
          className="h-12 min-w-12 rounded-full bg-white/15 px-3 text-sm font-semibold tabular-nums transition-colors hover:bg-white/25"
        >
          −15
        </button>
        <button
          type="button"
          onClick={() => onAjustar(30)}
          aria-label="Meta 30 segundos maior"
          className="h-12 min-w-12 rounded-full bg-white/15 px-3 text-sm font-semibold tabular-nums transition-colors hover:bg-white/25"
        >
          +30
        </button>
      </div>
    </div>
  );
}
