"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { GraficoExercicio } from "@/components/evolucao/GraficoExercicio";
import { segundosTexto } from "@/lib/treino/registros";
import type { GraficoCarga, GraficoTiro } from "@/lib/treino/relatorio";

// Medida fixa dos gráficos do relatório: duas colunas dentro dos 180 mm úteis
// de uma folha A4. Medida fixa (sem ResponsiveContainer) porque a impressão
// não espera o gráfico se redimensionar para a largura do papel.
const TAMANHO = { largura: 312, altura: 156 };

const CINZA = "#8B8F97";
const TARTAN = "#E6411A";
const INK = "#0D0F12";

function dataCurta(iso: string) {
  const [, mes, dia] = iso.split("-");
  return `${dia}/${mes}`;
}

function Legenda({ itens }: { itens: { cor: string; tracejado?: boolean; texto: string }[] }) {
  return (
    <p className="rotulo flex flex-wrap items-center gap-3 text-[8.5px] text-cinza">
      {itens.map((i) => (
        <span key={i.texto} className="flex items-center gap-1.5">
          {i.cor !== "transparent" && (
            <span aria-hidden className="w-4" style={{ borderTop: `2px ${i.tracejado ? "dashed" : "solid"} ${i.cor}` }} />
          )}
          {i.texto}
        </span>
      ))}
    </p>
  );
}

function Cartao({ titulo, sub, legenda, children }: { titulo: string; sub: string; legenda: React.ReactNode; children: React.ReactNode }) {
  return (
    <figure className="break-inside-avoid rounded-xl bg-white p-3 ring-1 ring-ash">
      <figcaption className="mb-1 flex flex-col gap-1">
        <span className="font-display text-base leading-tight font-extrabold break-words uppercase">{titulo}</span>
        <span className="tabular-data text-[9.5px] text-cinza">{sub}</span>
        {legenda}
      </figcaption>
      {children}
    </figure>
  );
}

export function GraficosCarga({ graficos }: { graficos: GraficoCarga[] }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {graficos.map((g) => {
        const ultimo = g.pontos[g.pontos.length - 1];
        const primeiro = g.pontos[0];
        const variacao = ((ultimo.maior - primeiro.maior) / primeiro.maior) * 100;
        const temRM = g.pontos.some((p) => p.rm);
        return (
          <Cartao
            key={g.nome}
            titulo={g.nome}
            sub={`${g.pontos.length} treinos · ${primeiro.maior.toLocaleString("pt-BR")} → ${ultimo.maior.toLocaleString("pt-BR")} kg (${variacao >= 0 ? "+" : ""}${variacao.toFixed(0)}%)`}
            legenda={
              <Legenda
                itens={[
                  { cor: TARTAN, texto: "maior carga (kg)" },
                  ...(temRM ? [{ cor: INK, tracejado: true, texto: "1RM est." }] : []),
                ]}
              />
            }
          >
            <GraficoExercicio pontos={g.pontos} tamanho={TAMANHO} />
          </Cartao>
        );
      })}
    </div>
  );
}

// Tempos dos tiros: eixo invertido, pra "subir" no gráfico ser "mais rápido",
// igual à carga.
export function GraficosTiros({ graficos }: { graficos: GraficoTiro[] }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {graficos.map((g) => {
        const melhor = Math.min(...g.pontos.map((p) => p.melhor));
        return (
          <Cartao
            key={g.distancia}
            titulo={`Tiros de ${g.distancia.toLocaleString("pt-BR")} m`}
            sub={
              g.porData
                ? `${g.pontos.length} treinos · melhor ${segundosTexto(melhor)}${melhor < 60 ? " s" : ""}`
                : `Tiro a tiro do único treino registrado · melhor ${segundosTexto(melhor)}${melhor < 60 ? " s" : ""}`
            }
            legenda={
              <Legenda
                itens={[
                  { cor: TARTAN, texto: g.porData ? "melhor tiro" : "tempo de cada tiro" },
                  ...(g.porData ? [{ cor: INK, tracejado: true, texto: "média dos tiros" }] : []),
                  { cor: "transparent", texto: "↑ mais rápido" },
                ]}
              />
            }
          >
            <LineChart
              data={g.pontos}
              width={TAMANHO.largura}
              height={TAMANHO.altura}
              margin={{ top: 12, right: 12, left: -6, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke={CINZA} strokeOpacity={0.2} />
              <XAxis
                dataKey="rotulo"
                tickFormatter={g.porData ? dataCurta : undefined}
                tick={{ fontSize: 11, fill: CINZA }}
                axisLine={{ stroke: CINZA, strokeOpacity: 0.3 }}
                tickLine={false}
                minTickGap={20}
              />
              <YAxis
                reversed
                tickFormatter={(v: number) => segundosTexto(v).replace(/,\d+$/, "")}
                tick={{ fontSize: 11, fill: CINZA }}
                axisLine={false}
                tickLine={false}
                width={50}
                domain={["auto", "auto"]}
              />
              {g.porData && (
                <Line
                  type="monotone"
                  dataKey="media"
                  stroke={INK}
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  isAnimationActive={false}
                />
              )}
              <Line
                type="monotone"
                dataKey="melhor"
                stroke={TARTAN}
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: TARTAN, stroke: "#fff", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </Cartao>
        );
      })}
    </div>
  );
}
