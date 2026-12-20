"use client";

import { useState } from "react";
import { formatarTempo, lerTempo } from "@/lib/tempo";
import type { RegistroExercicio } from "@/lib/treino/registros";

const CAMPO =
  "font-display h-12 w-full min-w-0 rounded-xl bg-white px-2 text-center text-xl font-bold text-ink tabular-nums ring-1 ring-ash outline-none placeholder:text-ink/25 focus:ring-2 focus:ring-ink";

// Tiros cronometrados fora do app (relógio, alguém na pista): uma tabela só,
// com o tempo e o intervalo de cada um, e um botão pra gravar tudo.
export function TirosPorFora({
  series,
  salvos,
  intervaloPlanilha,
  onGravar,
}: {
  series: number[];
  salvos: Record<number, RegistroExercicio>;
  intervaloPlanilha: number;
  // Devolve o erro, se não salvou.
  onGravar: (serie: number, tempo: string, intervalo: number | null) => Promise<string | null>;
}) {
  const [tempos, setTempos] = useState<Record<number, string>>(() =>
    Object.fromEntries(series.filter((s) => salvos[s]?.metrica === "tempo").map((s) => [s, formatarTempo(salvos[s].valor * 60)])),
  );
  const [pausas, setPausas] = useState<Record<number, string>>(() =>
    Object.fromEntries(series.filter((s) => salvos[s]?.descanso).map((s) => [s, formatarTempo(salvos[s].descanso ?? 0)])),
  );
  const [colando, setColando] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [aviso, setAviso] = useState("");

  function colar(texto: string) {
    const lista = texto.split(/[\n;]+|\s+/).map((t) => t.trim()).filter((t) => lerTempo(t, "seg") !== null);
    if (lista.length === 0) return;
    setTempos((v) => ({ ...v, ...Object.fromEntries(lista.slice(0, series.length).map((t, i) => [series[i], t])) }));
    setColando(false);
  }

  async function gravarTudo() {
    setAviso("");
    const ruins = series.filter(
      (s) => (tempos[s]?.trim() && lerTempo(tempos[s], "seg") === null) || (pausas[s]?.trim() && lerTempo(pausas[s], "seg") === null),
    );
    if (ruins.length > 0) {
      setAviso(`Confira o tiro ${ruins.join(", ")}: escreva como 14,28 ou 1:05,3.`);
      return;
    }
    setGravando(true);
    let gravados = 0;
    // Um por vez: salvar em paralelo embaralha o total do dia.
    for (const s of series) {
      const tempo = tempos[s]?.trim();
      if (!tempo) continue;
      const erro = await onGravar(s, tempo, pausas[s]?.trim() ? lerTempo(pausas[s], "seg") : null);
      if (erro) {
        setAviso(`Parou no tiro ${s}: ${erro}`);
        setGravando(false);
        return;
      }
      gravados++;
    }
    setGravando(false);
    setAviso(gravados ? `${gravados} ${gravados === 1 ? "tiro gravado" : "tiros gravados"}.` : "Digite pelo menos um tempo.");
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[3rem_1fr_1fr] items-center gap-2 text-center text-xs font-semibold text-cinza">
        <span>Tiro</span>
        <span>Tempo</span>
        <span>Intervalo antes</span>
      </div>
      {series.map((s, i) => (
        <div key={s} className="grid grid-cols-[3rem_1fr_1fr] items-center gap-2">
          <span className={`font-display text-center text-xl font-bold tabular-nums ${salvos[s] ? "text-ok" : "text-ink/60"}`}>{s}</span>
          <input
            value={tempos[s] ?? ""}
            onChange={(e) => setTempos((v) => ({ ...v, [s]: e.target.value }))}
            placeholder="0,00"
            aria-label={`Tempo do tiro ${s}`}
            autoComplete="off"
            className={CAMPO}
          />
          {i === 0 ? (
            <span className="text-center text-sm text-cinza">início</span>
          ) : (
            <input
              value={pausas[s] ?? ""}
              onChange={(e) => setPausas((v) => ({ ...v, [s]: e.target.value }))}
              placeholder={formatarTempo(intervaloPlanilha)}
              aria-label={`Intervalo antes do tiro ${s}`}
              autoComplete="off"
              className={CAMPO}
            />
          )}
        </div>
      ))}

      {colando && (
        <textarea
          rows={3}
          autoFocus
          onChange={(e) => colar(e.target.value)}
          placeholder="Cole os tempos aqui, um por linha"
          aria-label="Colar os tempos"
          className="rounded-xl bg-white px-3 py-2 text-base ring-1 ring-ash outline-none focus:ring-2 focus:ring-ink"
        />
      )}
      <div className="flex flex-wrap gap-2 text-sm">
        <button
          type="button"
          onClick={gravarTudo}
          disabled={gravando}
          className="min-h-[48px] flex-1 rounded-xl bg-tartan px-4 font-bold text-white transition-colors hover:bg-tartan-escuro disabled:opacity-50"
        >
          {gravando ? "Gravando…" : "Gravar os tiros"}
        </button>
        <button
          type="button"
          onClick={() =>
            setPausas((v) => ({
              ...v,
              ...Object.fromEntries(series.slice(1).filter((s) => !v[s]?.trim()).map((s) => [s, formatarTempo(intervaloPlanilha)])),
            }))
          }
          className="min-h-[48px] rounded-xl bg-white px-4 font-semibold text-ink ring-1 ring-ash hover:bg-ash/50"
        >
          Intervalo da planilha em todos
        </button>
        <button
          type="button"
          onClick={() => setColando((v) => !v)}
          className="min-h-[48px] rounded-xl bg-white px-4 font-semibold text-ink ring-1 ring-ash hover:bg-ash/50"
        >
          Colar tempos
        </button>
      </div>
      <p aria-live="polite" className="text-xs text-cinza">
        {aviso}
      </p>
    </div>
  );
}
