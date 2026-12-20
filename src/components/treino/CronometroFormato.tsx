"use client";

import { useEffect, useRef, useState } from "react";
import { mostrador } from "@/lib/treino/descanso";
import { NOME_FORMATO, PADRAO_FORMATO, duracaoTotal, momento, type Formato, type TipoFormato } from "@/lib/treino/formatos";
import { formatarTempo } from "@/lib/tempo";

function agoraMs(): number {
  return Date.now();
}

type Estado = { inicio: number; pausadoEm: number | null; pausadoMs: number };

const PREPARO = 5; // segundos de contagem antes de valer

function Ajuste({ rotulo, valor, passo, min, max, texto, onMudar }: {
  rotulo: string;
  valor: number;
  passo: number;
  min: number;
  max: number;
  texto: string;
  onMudar: (v: number) => void;
}) {
  const botao = "flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-xl font-semibold hover:bg-white/25 disabled:opacity-30";
  return (
    <div className="flex items-center justify-between gap-3">
      <span>{rotulo}</span>
      <span className="flex items-center gap-2">
        <button type="button" className={botao} disabled={valor <= min} onClick={() => onMudar(Math.max(min, valor - passo))} aria-label={`${rotulo}: menos`}>
          −
        </button>
        <span className="min-w-[4rem] text-center font-semibold tabular-nums">{texto}</span>
        <button type="button" className={botao} disabled={valor >= max} onClick={() => onMudar(Math.min(max, valor + passo))} aria-label={`${rotulo}: mais`}>
          +
        </button>
      </span>
    </div>
  );
}

// Cronômetro dos formatos especiais. Avisa a troca de fase com vibração e
// dois bipes (o som só toca depois do toque em "Começar").
export function CronometroFormato({ inicial, livre = false }: { inicial: Formato; livre?: boolean }) {
  const [f, setF] = useState(inicial);
  const [estado, setEstado] = useState<Estado | null>(null);
  const [agora, setAgora] = useState(0);
  const [parcial, setParcial] = useState(0); // rodadas contadas no AMRAP
  const audio = useRef<AudioContext | null>(null);
  const andando = !!estado && estado.pausadoEm === null;

  const ms = estado ? Math.max(0, (estado.pausadoEm ?? agora) - estado.inicio - estado.pausadoMs) : 0;
  const seg = ms / 1000 - PREPARO;
  const total = duracaoTotal(f);
  const m = seg >= 0 ? momento(f, seg) : null;
  const acabou = m?.fase === "Acabou";
  const marca = !estado ? "" : m ? `${m.fase}${m.rodada}` : "preparo";

  useEffect(() => {
    if (!andando || acabou) return;
    const id = setInterval(() => setAgora(agoraMs()), 47);
    return () => clearInterval(id);
  }, [andando, acabou]);

  useEffect(() => {
    if (!marca || marca === "preparo") return;
    if ("vibrate" in navigator) navigator.vibrate(marca.startsWith("Acabou") ? [300, 120, 300] : 180);
    const ctx = audio.current;
    if (!ctx) return;
    for (const atraso of marca.startsWith("Acabou") ? [0, 0.25, 0.5] : [0, 0.2]) {
      const som = ctx.createOscillator();
      const volume = ctx.createGain();
      som.frequency.value = marca.startsWith("Descanso") ? 520 : 880;
      volume.gain.value = 0.15;
      som.connect(volume).connect(ctx.destination);
      som.start(ctx.currentTime + atraso);
      som.stop(ctx.currentTime + atraso + 0.12);
    }
  }, [marca]);

  useEffect(
    () => () => {
      void audio.current?.close();
    },
    [],
  );

  function comecar() {
    audio.current ??= new AudioContext();
    const t = agoraMs();
    setAgora(t);
    setParcial(0);
    setEstado({ inicio: t, pausadoEm: null, pausadoMs: 0 });
  }
  function alternar() {
    const t = agoraMs();
    setAgora(t);
    setEstado((e) =>
      !e ? e : e.pausadoEm === null ? { ...e, pausadoEm: t } : { ...e, pausadoEm: null, pausadoMs: e.pausadoMs + t - e.pausadoEm },
    );
  }

  const botao = "min-h-[48px] flex-1 rounded-full px-4 font-semibold transition-colors";
  const grande = !estado
    ? total > 0
      ? mostrador(Math.max(60_000, total * 1000))
      : "0:00"
    : !m
      ? String(Math.ceil(-seg))
      : m.falta !== null
        ? mostrador(m.falta * 1000)
        : mostrador(seg * 1000);

  return (
    <div className={`flex flex-col gap-4 rounded-2xl p-4 text-sm text-white ${m?.fase === "Descanso" || acabou ? "bg-ok" : "bg-pista"}`}>
      {livre && !estado ? (
        <div className="flex flex-wrap gap-2">
          {(Object.keys(NOME_FORMATO) as TipoFormato[]).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={f.tipo === t}
              onClick={() => setF(PADRAO_FORMATO[t])}
              className={`min-h-[48px] rounded-full px-4 font-semibold ${f.tipo === t ? "bg-white text-ink" : "bg-white/15 hover:bg-white/25"}`}
            >
              {NOME_FORMATO[t]}
            </button>
          ))}
        </div>
      ) : (
        <p className="font-semibold">{NOME_FORMATO[f.tipo]}</p>
      )}

      <div className="text-center">
        <p>
          {!estado
            ? total > 0
              ? "Duração total"
              : "Conta para cima até você parar"
            : !m
              ? "Prepare-se"
              : m.rodada > 0 && !acabou
                ? `${m.fase}, rodada ${m.rodada} de ${f.rodadas}`
                : m.fase}
        </p>
        <p className="font-display mt-2 text-7xl leading-none font-bold tabular-nums">{grande}</p>
      </div>

      {!estado && (
        <div className="flex flex-col gap-2">
          {f.tipo === "tabata" && (
            <>
              <Ajuste rotulo="Esforço" valor={f.trabalho} passo={5} min={5} max={300} texto={formatarTempo(f.trabalho)} onMudar={(v) => setF({ ...f, trabalho: v })} />
              <Ajuste rotulo="Descanso" valor={f.descanso} passo={5} min={5} max={300} texto={formatarTempo(f.descanso)} onMudar={(v) => setF({ ...f, descanso: v })} />
            </>
          )}
          {f.tipo === "emom" && (
            <Ajuste rotulo="Uma rodada a cada" valor={f.trabalho} passo={15} min={15} max={600} texto={formatarTempo(f.trabalho)} onMudar={(v) => setF({ ...f, trabalho: v })} />
          )}
          {(f.tipo === "tabata" || f.tipo === "emom") && (
            <Ajuste rotulo="Rodadas" valor={f.rodadas} passo={1} min={1} max={60} texto={String(f.rodadas)} onMudar={(v) => setF({ ...f, rodadas: v })} />
          )}
          {(f.tipo === "amrap" || f.tipo === "fortime") && (
            <Ajuste
              rotulo={f.tipo === "amrap" ? "Duração" : "Tempo-limite"}
              valor={f.limite}
              passo={60}
              min={f.tipo === "amrap" ? 60 : 0}
              max={7200}
              texto={f.limite ? formatarTempo(f.limite) : "sem"}
              onMudar={(v) => setF({ ...f, limite: v })}
            />
          )}
        </div>
      )}

      {estado && f.tipo === "amrap" && m && (
        <button type="button" onClick={() => setParcial((n) => n + 1)} disabled={acabou} className={`${botao} bg-white/15 hover:bg-white/25 disabled:opacity-70`}>
          {parcial} {parcial === 1 ? "rodada feita" : "rodadas feitas"}
          {acabou ? "" : ", tocar para somar"}
        </button>
      )}

      <div className="flex gap-2">
        {!estado ? (
          <button type="button" onClick={comecar} className={`${botao} bg-white text-ink hover:bg-white/90`}>
            Começar
          </button>
        ) : (
          <>
            {!acabou && (
              <button type="button" onClick={alternar} className={`${botao} bg-white text-ink hover:bg-white/90`}>
                {andando ? (f.tipo === "fortime" || f.tipo === "afap" ? "Terminei" : "Pausar") : "Continuar"}
              </button>
            )}
            <button type="button" onClick={() => setEstado(null)} className={`${botao} bg-white/15 hover:bg-white/25`}>
              Recomeçar
            </button>
          </>
        )}
      </div>
    </div>
  );
}
