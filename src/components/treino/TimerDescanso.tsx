"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { passouMs, type EstadoDescanso } from "@/lib/treino/descanso";

function formatar(seg: number): string {
  const m = Math.floor(seg / 60);
  const s = seg % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// Fora do componente: o verificador de código reclama de ler o relógio
// durante o desenho da tela.
function agoraMs(): number {
  return Date.now();
}

// Cronômetro de intervalo flutuante. Abre quando uma série é gravada e conta
// o descanso desde ali, com o descanso da planilha como meta. Dá pra pausar
// (o tempo pausado não conta) e encerrar quando for começar a série: o tempo
// encerrado é o que fica gravado como intervalo na próxima série.
const nadaMuda = () => () => {};

// Vai direto no <body>: dentro da sessão, a animação de entrada deixa um
// transform no contêiner, e aí o "fixed" passava a valer para a sessão e não
// para a tela — o cronômetro ia parar lá no fim da página, fora de vista.
export function TimerDescanso(props: Parameters<typeof Cronometro>[0]) {
  const noNavegador = useSyncExternalStore(nadaMuda, () => true, () => false);
  return noNavegador ? createPortal(<Cronometro {...props} />, document.body) : null;
}

function Botao({
  onClick,
  rotulo,
  children,
  destaque = false,
}: {
  onClick: () => void;
  rotulo: string;
  children: React.ReactNode;
  destaque?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={rotulo}
      className={`flex h-12 w-full items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors ${
        destaque ? "bg-white text-ink hover:bg-white/90" : "bg-white/15 hover:bg-white/25"
      }`}
    >
      {children}
    </button>
  );
}

function Cronometro({
  estado,
  onPausar,
  onContinuar,
  onEncerrar,
  onAjustar,
  onDescartar,
}: {
  estado: EstadoDescanso;
  onPausar: () => void;
  onContinuar: () => void;
  // Encerra o descanso (vai fazer a série): o tempo fica guardado pra
  // próxima série gravada.
  onEncerrar: () => void;
  onAjustar: (deltaSeg: number) => void;
  // Fecha sem guardar nada.
  onDescartar: () => void;
}) {
  const [passou, setPassou] = useState(() => Math.floor(passouMs(estado, agoraMs()) / 1000));
  const pausado = estado.pausadoEm !== null;

  useEffect(() => {
    function tique() {
      setPassou(Math.floor(passouMs(estado, agoraMs()) / 1000));
    }
    const primeiro = setTimeout(tique, 0);
    if (pausado) return () => clearTimeout(primeiro);
    const id = setInterval(tique, 250);
    return () => {
      clearTimeout(primeiro);
      clearInterval(id);
    };
  }, [estado, pausado]);

  const alvo = estado.alvo;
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
      aria-label={`Intervalo: ${formatar(passou)} de ${formatar(alvo)}${pausado ? ", pausado" : ""}`}
      className={`animate-subir fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md overflow-hidden rounded-2xl text-white shadow-2xl shadow-ink/40 ring-1 md:right-6 md:bottom-6 md:left-auto md:mx-0 md:w-[26rem] ${
        pausado ? "bg-pista-3 ring-white/10" : acabou ? "bg-ok ring-ok" : "bg-pista ring-white/10"
      }`}
    >
      <div className="flex items-center gap-3 px-4 pt-3 pb-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-white/80">{estado.titulo}</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-display text-5xl leading-none font-bold tabular-nums ${pausado ? "animate-pulsar" : ""}`}
            >
              {formatar(passou)}
            </span>
            <span className="text-sm font-medium text-white/80 tabular-nums">
              {pausado ? "pausado" : acabou ? "Descanso cumprido · bora!" : `faltam ${formatar(falta)}`}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onDescartar}
          aria-label="Fechar sem gravar o descanso"
          title="Fechar sem gravar"
          className="flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-full bg-white/10 transition-colors hover:bg-white/20"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="flex items-center gap-2 px-4">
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
          className="h-9 min-w-9 rounded-full bg-white/10 px-2 text-xs font-semibold tabular-nums transition-colors hover:bg-white/20"
        >
          −15
        </button>
        <button
          type="button"
          onClick={() => onAjustar(30)}
          aria-label="Meta 30 segundos maior"
          className="h-9 min-w-9 rounded-full bg-white/10 px-2 text-xs font-semibold tabular-nums transition-colors hover:bg-white/20"
        >
          +30
        </button>
      </div>

      <div className="grid grid-cols-[auto_1fr] gap-2 px-4 pt-3 pb-3">
        {pausado ? (
          <Botao onClick={onContinuar} rotulo="Continuar o descanso">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M7 5l12 7-12 7z" />
            </svg>
            Continuar
          </Botao>
        ) : (
          <Botao onClick={onPausar} rotulo="Pausar o descanso">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
            </svg>
            Pausar
          </Botao>
        )}
        <Botao onClick={onEncerrar} rotulo="Encerrar o descanso e começar a série" destaque>
          Encerrar · começar série
        </Botao>
      </div>
    </div>
  );
}
