"use client";

import { useState } from "react";
import { registrarExercicio, removerExercicio } from "@/lib/actions/exercicio";
import { distanciaPrescrita, duracaoPrescrita } from "@/lib/planilha/sugerirMetrica";
import { formatarTempo, lerTempo } from "@/lib/tempo";
import type { RegistroExercicio } from "@/lib/treino/registros";

const CAMPO =
  "font-display h-12 w-full min-w-0 rounded-xl bg-white px-3 text-2xl font-bold text-ink tabular-nums ring-1 ring-ash outline-none placeholder:text-ink/30 focus:ring-2 focus:ring-ink";

function kmDoTexto(texto: string): number | null {
  const m = texto.trim().toLowerCase().match(/^(\d+(?:[.,]\d+)?)\s*(km|m)?$/);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  return m[2] === "m" ? n / 1000 : n;
}

const kmTexto = (km: number) => String(Math.round(km * 1000) / 1000).replace(".", ",");

// Trote, caminhada, corrida e bicicleta: tempo e distância juntos. O que a
// planilha pede já vem sugerido; falta só o outro.
// No banco são dois registros do mesmo exercício (um "tempo", um "distancia").
export function CampoContinuo({
  planoId,
  sessionKey,
  itemIndex,
  prescricao,
  salvos,
  data,
  cronometrando,
  onCronometro,
  onRegistro,
}: {
  planoId: string;
  sessionKey: string;
  itemIndex: number;
  prescricao: string;
  salvos: Record<number, RegistroExercicio>;
  data: string;
  // Tempo correndo no cronômetro (já escrito), ou null se está parado.
  cronometrando: string | null;
  // Liga, ou desliga e devolve os segundos medidos.
  onCronometro: () => number | null;
  onRegistro: (serie: number, registro: RegistroExercicio | null) => void;
}) {
  const vaga = (metrica: "tempo" | "distancia"): number => {
    const ja = Object.keys(salvos).map(Number).find((s) => salvos[s].metrica === metrica);
    if (ja) return ja;
    const preferida = metrica === "tempo" ? 1 : 2;
    return salvos[preferida] ? 3 - preferida : preferida;
  };
  const tempoSalvo = salvos[vaga("tempo")]?.metrica === "tempo" ? salvos[vaga("tempo")].valor * 60 : null;
  const kmSalvo = salvos[vaga("distancia")]?.metrica === "distancia" ? salvos[vaga("distancia")].valor : null;

  const [tempo, setTempo] = useState(tempoSalvo !== null ? formatarTempo(tempoSalvo) : "");
  const [km, setKm] = useState(kmSalvo !== null ? kmTexto(kmSalvo) : "");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const segPedido = duracaoPrescrita(prescricao);
  const kmPedido = distanciaPrescrita(prescricao);
  const tudoSalvo = tempoSalvo !== null || kmSalvo !== null;
  const ritmo = tempoSalvo && kmSalvo ? tempoSalvo / kmSalvo : null;

  async function gravar(textoTempo = tempo) {
    setErro("");
    // Campo vazio vale o que a planilha pede.
    const seg = textoTempo.trim() ? lerTempo(textoTempo, "min") : segPedido;
    const dist = km.trim() ? kmDoTexto(km) : kmPedido;
    if (textoTempo.trim() && !seg) return setErro("Escreva o tempo como 12:30 ou 12'30''.");
    if (km.trim() && !dist) return setErro("Escreva a distância em km, como 2,4.");
    if (!seg && !dist) return setErro("Preencha o tempo ou a distância.");
    setSalvando(true);
    const partes = [
      { metrica: "tempo" as const, valor: seg ? seg / 60 : null, serie: vaga("tempo") },
      { metrica: "distancia" as const, valor: dist, serie: vaga("distancia") },
    ];
    for (const p of partes) {
      if (!p.valor) continue;
      const r = await registrarExercicio(
        planoId, sessionKey, itemIndex, p.serie, p.metrica, String(p.valor), data,
        undefined, undefined,
        // Sem intervalo: o tempo desde o último registro inclui a própria corrida.
        null,
      );
      if ("erro" in r) {
        setErro(r.erro);
        setSalvando(false);
        return;
      }
      onRegistro(p.serie, { ...salvos[p.serie], metrica: p.metrica, valor: p.valor, data });
    }
    if (seg) setTempo(formatarTempo(seg));
    if (dist) setKm(kmTexto(dist));
    setSalvando(false);
  }

  async function apagar() {
    setSalvando(true);
    for (const s of Object.keys(salvos).map(Number)) {
      const r = await removerExercicio(planoId, sessionKey, itemIndex, s);
      if ("erro" in r) {
        setErro(r.erro);
        setSalvando(false);
        return;
      }
      onRegistro(s, null);
    }
    setTempo("");
    setKm("");
    setSalvando(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs font-semibold text-cinza">
          Tempo
          <input
            value={cronometrando ?? tempo}
            readOnly={cronometrando !== null}
            onChange={(e) => setTempo(e.target.value)}
            placeholder={segPedido ? formatarTempo(segPedido) : "0'00''"}
            autoComplete="off"
            className={CAMPO}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-cinza">
          Distância (km)
          <input
            value={km}
            onChange={(e) => setKm(e.target.value)}
            inputMode="decimal"
            placeholder={kmPedido ? kmTexto(kmPedido) : "0,0"}
            autoComplete="off"
            className={CAMPO}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button
          type="button"
          onClick={() => gravar()}
          disabled={salvando || cronometrando !== null}
          className={`min-h-[48px] flex-1 rounded-xl px-4 font-bold text-white transition-colors disabled:opacity-50 ${
            tudoSalvo ? "bg-ok hover:bg-ok/85" : "bg-tartan hover:bg-tartan-escuro"
          }`}
        >
          {salvando ? "Gravando…" : tudoSalvo ? "Salvo, gravar mudança" : "Gravar"}
        </button>
        <button
          type="button"
          onClick={() => {
            const seg = onCronometro();
            if (seg === null) return;
            const texto = formatarTempo(seg);
            setTempo(texto);
            void gravar(texto);
          }}
          className={`min-h-[48px] rounded-xl px-4 font-semibold ${
            cronometrando !== null ? "bg-pista text-white" : "bg-white text-ink ring-1 ring-ash hover:bg-ash/50"
          }`}
        >
          {cronometrando !== null ? "Parar e gravar" : "Cronometrar"}
        </button>
        {tudoSalvo && (
          <button type="button" onClick={apagar} disabled={salvando} className="min-h-[48px] px-3 font-medium text-cinza hover:text-erro">
            Apagar
          </button>
        )}
      </div>
      {ritmo !== null && (
        <p className="text-sm text-ink">
          Ritmo: <strong className="tabular-nums">{formatarTempo(Math.round(ritmo))} por km</strong>
        </p>
      )}
      {erro && (
        <p role="alert" className="text-xs text-erro">
          {erro}
        </p>
      )}
    </div>
  );
}
