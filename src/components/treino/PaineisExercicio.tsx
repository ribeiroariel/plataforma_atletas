"use client";

import { useEffect, useId, useRef, useState } from "react";
import { numero } from "@/lib/actions/valores";
import {
  PADROES,
  ROTULO_EQUIPAMENTO,
  buscarNoCatalogo,
  exerciciosParecidos,
  identificarExercicio,
  type Equipamento,
  type ExercicioCatalogo,
} from "@/lib/treino/catalogo";
import type { SerieAquecimento } from "@/lib/treino/detalhes";
import { formatarNumero } from "@/lib/treino/registros";

const CAIXA = "flex flex-col gap-3 rounded-xl bg-white p-3 text-sm ring-1 ring-ash";
const CAMPO =
  "min-h-[48px] w-full rounded-xl bg-bone px-3 text-base text-ink ring-1 ring-ash outline-none placeholder:text-ink/40 focus:ring-2 focus:ring-tartan";
const PRINCIPAL =
  "min-h-[48px] rounded-xl bg-pista px-4 font-semibold text-white transition-colors hover:bg-pista-2 disabled:opacity-40";
const SECUNDARIO = "min-h-[48px] rounded-xl px-4 font-medium text-cinza transition-colors hover:bg-ash/50 hover:text-ink";

// ---------------------------------------------------------------- Motivo

const MOTIVOS = {
  tirar: ["Cansaço", "Dor ou desconforto", "Falta de tempo", "Equipamento ocupado", "O treinador pediu", "Técnica caiu"],
  colocar: ["Estava leve", "O treinador pediu", "Compensar série ruim", "Mais volume", "Série interrompida"],
};

// Tirar ou colocar série pede o motivo: uma opção pronta ou um texto.
export function MotivoAjuste({
  acao,
  nome,
  aviso,
  onConfirmar,
  onCancelar,
}: {
  acao: "tirar" | "colocar";
  nome: string; // "série" ou "tiro"
  aviso?: string;
  onConfirmar: (motivo: string) => void;
  onCancelar: () => void;
}) {
  const [escolhido, setEscolhido] = useState("");
  const [texto, setTexto] = useState("");
  const id = useId();
  const motivo = [escolhido, texto.trim()].filter(Boolean).join(": ");
  return (
    <div className={CAIXA}>
      <p className="font-semibold text-ink">
        {acao === "tirar" ? `Por que tirar ${nome === "tiro" ? "o último tiro" : "a última série"}?` : `Por que mais ${nome === "tiro" ? "um tiro" : "uma série"}?`}
      </p>
      {aviso && <p className="text-erro">{aviso}</p>}
      <div className="flex flex-wrap gap-2">
        {MOTIVOS[acao].map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={escolhido === m}
            onClick={() => setEscolhido((v) => (v === m ? "" : m))}
            className={`min-h-[44px] rounded-full px-4 font-medium transition-colors ${
              escolhido === m ? "bg-pista text-white" : "bg-bone text-ink ring-1 ring-ash hover:bg-ash/60"
            }`}
          >
            {m}
          </button>
        ))}
      </div>
      <label htmlFor={id} className="sr-only">
        Outro motivo
      </label>
      <input
        id={id}
        value={texto}
        maxLength={200}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Outro motivo ou um detalhe"
        className={CAMPO}
      />
      <div className="flex gap-2">
        <button type="button" disabled={motivo.length < 3} onClick={() => onConfirmar(motivo)} className={`${PRINCIPAL} flex-1`}>
          {acao === "tirar" ? "Tirar" : "Colocar"}
        </button>
        <button type="button" onClick={onCancelar} className={SECUNDARIO}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ Observação

// Salva sozinha ao parar de digitar ou ao sair do campo.
export function Observacao({ valor, onSalvar }: { valor: string; onSalvar: (texto: string) => void }) {
  const [texto, setTexto] = useState(valor);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const salvo = useRef(valor);
  const id = useId();

  function guardar(t: string) {
    if (espera.current) clearTimeout(espera.current);
    if (t.trim() === salvo.current.trim()) return;
    salvo.current = t;
    onSalvar(t);
  }
  useEffect(
    () => () => {
      if (espera.current) clearTimeout(espera.current);
    },
    [],
  );

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        Observação
      </label>
      <textarea
        id={id}
        rows={2}
        maxLength={1000}
        value={texto}
        onChange={(e) => {
          const t = e.target.value;
          setTexto(t);
          if (espera.current) clearTimeout(espera.current);
          espera.current = setTimeout(() => guardar(t), 1200);
        }}
        onBlur={(e) => guardar(e.target.value)}
        placeholder="O que vale lembrar deste exercício. Vai para o PDF e para o treinador."
        className={`${CAMPO} py-2.5`}
      />
    </div>
  );
}

// ------------------------------------------------- Séries de aquecimento

// Não entram na soma de carga nem no recorde.
export function Aquecimento({
  series,
  cargaDeTrabalho,
  onMudar,
}: {
  series: SerieAquecimento[];
  // Carga da 1ª série de trabalho, pra sugerir 50%, 70% e 85% dela.
  cargaDeTrabalho: number | null;
  onMudar: (series: SerieAquecimento[]) => void;
}) {
  const [kg, setKg] = useState("");
  const [reps, setReps] = useState("");
  const nKg = numero(kg);
  const nReps = Number(reps);
  const pronto = kg.trim() !== "" && nKg !== null && nKg > 0 && Number.isInteger(nReps) && nReps > 0;

  const arredondar = (v: number) => Math.max(2.5, Math.round(v / 2.5) * 2.5);
  const sugeridas: SerieAquecimento[] = cargaDeTrabalho
    ? [
        { kg: arredondar(cargaDeTrabalho * 0.5), reps: 8 },
        { kg: arredondar(cargaDeTrabalho * 0.7), reps: 5 },
        { kg: arredondar(cargaDeTrabalho * 0.85), reps: 2 },
      ].filter((s, i, l) => s.kg < cargaDeTrabalho && (i === 0 || s.kg > l[i - 1].kg))
    : [];

  return (
    <div className={CAIXA}>
      <p className="font-semibold text-ink">
        Séries de aquecimento <span className="font-normal text-cinza">(não contam na carga do treino)</span>
      </p>
      {series.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {series.map((s, i) => (
            <li key={i} className="flex items-center rounded-full bg-bone pl-4 tabular-nums ring-1 ring-ash">
              {formatarNumero(s.kg, 2)} kg × {s.reps}
              <button
                type="button"
                onClick={() => onMudar(series.filter((_, j) => j !== i))}
                aria-label={`Apagar o aquecimento de ${formatarNumero(s.kg, 2)} kg`}
                className="flex h-11 w-11 items-center justify-center text-lg text-cinza hover:text-erro"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {series.length < 8 && (
        <div className="flex items-center gap-2">
          <input
            value={kg}
            onChange={(e) => setKg(e.target.value.replace(/[^\d.,]/g, "").slice(0, 6))}
            inputMode="decimal"
            placeholder="kg"
            aria-label="Carga do aquecimento em kg"
            className={CAMPO}
          />
          <span className="text-cinza">×</span>
          <input
            value={reps}
            onChange={(e) => setReps(e.target.value.replace(/\D/g, "").slice(0, 3))}
            inputMode="numeric"
            placeholder="reps"
            aria-label="Repetições do aquecimento"
            className={CAMPO}
          />
          <button
            type="button"
            disabled={!pronto}
            onClick={() => {
              onMudar([...series, { kg: nKg!, reps: nReps }]);
              setKg("");
              setReps("");
            }}
            className={`${PRINCIPAL} shrink-0`}
          >
            Incluir
          </button>
        </div>
      )}
      {series.length === 0 && sugeridas.length > 0 && (
        <button type="button" onClick={() => onMudar(sugeridas)} className={`${SECUNDARIO} text-left ring-1 ring-ash`}>
          Usar {sugeridas.map((s) => `${formatarNumero(s.kg, 2)} kg × ${s.reps}`).join(", ")}
        </button>
      )}
    </div>
  );
}

// ----------------------------------------------------- Trocar exercício

function Opcao({ e, onEscolher }: { e: ExercicioCatalogo; onEscolher: (e: ExercicioCatalogo) => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onEscolher(e)}
        className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl bg-bone px-3 py-2 text-left ring-1 ring-ash transition-colors hover:bg-ash/60"
      >
        <span className="font-semibold text-ink">{e.nome}</span>
        <span className="shrink-0 text-xs text-cinza">{ROTULO_EQUIPAMENTO[e.equipamento]}</span>
      </button>
    </li>
  );
}

export function TrocarExercicio({
  daPlanilha,
  trocado,
  temSeries,
  onTrocar,
  onFechar,
}: {
  daPlanilha: string;
  trocado: boolean;
  temSeries: boolean;
  // null = volta para o da planilha.
  onTrocar: (troca: { nome: string; tipo: string } | null) => void;
  onFechar: () => void;
}) {
  const parecidos = exerciciosParecidos(daPlanilha);
  const { padrao, equipamento } = identificarExercicio(daPlanilha);
  const [buscando, setBuscando] = useState(parecidos.length === 0);
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<Equipamento>(equipamento ?? "livre");
  const achados = buscarNoCatalogo(busca);
  const escolher = (e: ExercicioCatalogo) => onTrocar({ nome: e.nome, tipo: e.equipamento });

  return (
    <div className={CAIXA}>
      <div>
        <p className="font-semibold text-ink">Trocar {daPlanilha}</p>
        {padrao && !buscando && <p className="text-cinza">{PADROES[padrao]}</p>}
        {temSeries && <p className="mt-1 text-erro">As séries já gravadas passam a contar no exercício novo.</p>}
      </div>

      {!buscando ? (
        <>
          <ul className="flex max-h-[22rem] flex-col gap-2 overflow-y-auto">
            {parecidos.map((e) => (
              <Opcao key={e.nome} e={e} onEscolher={escolher} />
            ))}
          </ul>
          <button type="button" onClick={() => setBuscando(true)} className={PRINCIPAL}>
            Nenhum desses, quero buscar
          </button>
        </>
      ) : (
        <>
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value.slice(0, 100))}
            placeholder="Buscar pelo nome ou tipo (ex.: remada polia)"
            aria-label="Buscar exercício"
            autoComplete="off"
            className={CAMPO}
          />
          {achados.length > 0 && (
            <ul className="flex max-h-[18rem] flex-col gap-2 overflow-y-auto">
              {achados.map((e) => (
                <Opcao key={e.nome} e={e} onEscolher={escolher} />
              ))}
            </ul>
          )}
          {busca.trim().length >= 3 && (
            <div className="flex flex-col gap-2 border-t border-ash pt-3">
              <p className="text-ink">
                Não achou? Registre como <strong>{busca.trim()}</strong>:
              </p>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as Equipamento)}
                aria-label="Tipo do exercício"
                className={CAMPO}
              >
                {(Object.keys(ROTULO_EQUIPAMENTO) as Equipamento[]).map((k) => (
                  <option key={k} value={k}>
                    {ROTULO_EQUIPAMENTO[k]}
                  </option>
                ))}
              </select>
              <button type="button" onClick={() => onTrocar({ nome: busca.trim(), tipo })} className={PRINCIPAL}>
                Usar este nome
              </button>
            </div>
          )}
          {parecidos.length > 0 && (
            <button type="button" onClick={() => setBuscando(false)} className={SECUNDARIO}>
              Ver os parecidos
            </button>
          )}
        </>
      )}

      <div className="flex flex-wrap gap-2">
        {trocado && (
          <button type="button" onClick={() => onTrocar(null)} className={`${SECUNDARIO} ring-1 ring-ash`}>
            Voltar para o da planilha
          </button>
        )}
        <button type="button" onClick={onFechar} className={SECUNDARIO}>
          Fechar
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------- Esforço da série

export function EsforcoSerie({
  nome,
  valor,
  onEscolher,
  onFechar,
}: {
  nome: string; // "S2", "T5"
  valor: number | undefined;
  onEscolher: (v: number | null) => void;
  onFechar: () => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5 rounded-xl bg-white p-2 ring-1 ring-ash">
      <legend className="sr-only">Esforço da {nome}</legend>
      <div className="flex items-center justify-between gap-2 px-1 text-xs text-cinza">
        <span>
          <span className="font-semibold text-ink">Esforço da {nome}</span> 1 = muito leve, 10 = no limite
        </span>
        <button type="button" onClick={onFechar} className="-my-2 min-h-[44px] px-2 font-medium hover:text-ink">
          Pular
        </button>
      </div>
      <div className="flex gap-1">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={valor === n}
            onClick={() => onEscolher(valor === n ? null : n)}
            className={`font-display h-12 min-w-0 flex-1 rounded-lg text-lg font-bold tabular-nums transition-colors ${
              valor === n ? "bg-pista text-white" : "bg-bone text-ink/70 hover:bg-ash"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
