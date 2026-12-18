"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { formatarTempo } from "@/lib/tempo";
import type { GraficoCarga, GraficoTiro } from "@/lib/treino/relatorio";

// Medida fixa dos gráficos do relatório: duas colunas dentro dos 180 mm úteis
// de uma folha A4. Medida fixa (sem ResponsiveContainer) porque a impressão
// não espera o gráfico se redimensionar para a largura do papel.
const LARGURA = 320;
const ALTURA = 150;

const PRETO = "#000";
const CINZA = "#777";
const GRADE = "#d4d4d4";
const fonte = { fontSize: 10, fill: "#555", fontFamily: "Arial, Helvetica, sans-serif" };

function dataCurta(iso: string) {
  const [, mes, dia] = iso.split("-");
  return `${dia}/${mes}`;
}

function kg(v: number) {
  return v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

type Serie = { chave: string; nome: string; tracejada?: boolean };

// Linha simples em preto (e uma segunda tracejada em cinza), sem animação.
function Grafico({
  dados,
  x,
  formatoX,
  formatoY,
  series,
}: {
  dados: object[];
  x: string;
  formatoX?: (v: string) => string;
  formatoY: (v: number) => string;
  series: Serie[];
}) {
  return (
    <LineChart data={dados} width={LARGURA} height={ALTURA} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
      <CartesianGrid vertical={false} stroke={GRADE} />
      <XAxis dataKey={x} tickFormatter={formatoX} tick={fonte} axisLine={{ stroke: CINZA }} tickLine={false} minTickGap={18} />
      <YAxis tickFormatter={formatoY} tick={fonte} axisLine={false} tickLine={false} width={46} domain={["auto", "auto"]} />
      {series.map((s) => (
        <Line
          key={s.chave}
          type="linear"
          dataKey={s.chave}
          name={s.nome}
          stroke={s.tracejada ? CINZA : PRETO}
          strokeWidth={s.tracejada ? 1 : 1.5}
          strokeDasharray={s.tracejada ? "4 3" : undefined}
          dot={s.tracejada ? false : { r: 2, fill: PRETO, stroke: PRETO }}
          connectNulls
          isAnimationActive={false}
        />
      ))}
    </LineChart>
  );
}

function Quadro({ titulo, sub, series, children }: { titulo: string; sub: string; series: Serie[]; children: React.ReactNode }) {
  return (
    <figure className="break-inside-avoid border border-neutral-300 p-2">
      <figcaption className="mb-1">
        <p className="text-[10px] font-bold">{titulo}</p>
        <p className="text-[9px] text-neutral-600">
          {sub}
          {series.length > 1 && (
            <>
              {". "}
              {series.map((s) => `${s.tracejada ? "tracejado" : "linha"}: ${s.nome}`).join("; ")}
            </>
          )}
        </p>
      </figcaption>
      {children}
    </figure>
  );
}

export function GraficosCarga({ graficos }: { graficos: GraficoCarga[] }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {graficos.map((g) => {
        const primeiro = g.pontos[0];
        const ultimo = g.pontos[g.pontos.length - 1];
        const series: Serie[] = [
          { chave: "maior", nome: "maior carga" },
          ...(g.pontos.some((p) => p.rm) ? [{ chave: "rm", nome: "1RM est.", tracejada: true }] : []),
        ];
        return (
          <Quadro
            key={g.nome}
            titulo={g.nome}
            sub={`${g.pontos.length} treinos, de ${kg(primeiro.maior)} para ${kg(ultimo.maior)} kg`}
            series={series}
          >
            <Grafico dados={g.pontos} x="data" formatoX={dataCurta} formatoY={kg} series={series} />
          </Quadro>
        );
      })}
    </div>
  );
}

// Tempo dos tiros no eixo normal: o tempo caindo, a linha desce.
export function GraficosTiros({ graficos }: { graficos: GraficoTiro[] }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {graficos.map((g) => {
        const melhor = Math.min(...g.pontos.map((p) => p.melhor));
        const series: Serie[] = g.porData
          ? [
              { chave: "melhor", nome: "melhor tiro" },
              { chave: "media", nome: "média", tracejada: true },
            ]
          : [{ chave: "melhor", nome: "tempo de cada tiro" }];
        return (
          <Quadro
            key={g.distancia}
            titulo={`Tiros de ${g.distancia.toLocaleString("pt-BR")} m`}
            sub={
              g.porData
                ? `${g.pontos.length} treinos. Melhor: ${formatarTempo(melhor)}`
                : `Tiro a tiro do único treino registrado. Melhor: ${formatarTempo(melhor)}`
            }
            series={series}
          >
            <Grafico
              dados={g.pontos}
              x="rotulo"
              formatoX={g.porData ? dataCurta : undefined}
              formatoY={(v) => formatarTempo(Math.round(v))}
              series={series}
            />
          </Quadro>
        );
      })}
    </div>
  );
}
