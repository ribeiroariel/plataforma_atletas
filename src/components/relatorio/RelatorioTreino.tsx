import { Fragment } from "react";
import { dataCurta, diaDaSemanaLongo } from "@/lib/datas";
import {
  formatarNumero,
  registrosDaSessao,
  registrosDoExercicio,
  textoValorRegistro,
  type RegistroMapa,
  type RegistroExercicio,
} from "@/lib/treino/registros";
import type { Relatorio, SessaoRelatorio } from "@/lib/treino/relatorio";
import { formatarTempo } from "@/lib/tempo";
import { semEstimativa } from "@/lib/treino/periodos";
import { detalheDe } from "@/lib/treino/detalhes";
import { ehIsometria } from "@/lib/planilha/sugerirMetrica";

// Tiros de uma série escritos todos com as mesmas casas: se um tiro tem
// centésimos, todos têm (1'28,40'' e não 1'28,4'' ao lado de 1'41,31'').
function casasDosTempos(segundos: number[]): number {
  return segundos.some((s) => Math.round(s * 100) % 100 !== 0) ? 2 : 0;
}
import { GraficosCarga, GraficosTiros } from "./GraficosRelatorio";

// A folha do relatório, em formato de planilha: uma fonte só, preto e cinza,
// tabelas com filete fino. Pensada para A4 (180 mm úteis com as margens de
// @page); na tela aparece como uma folha sobre fundo cinza.

// Inline porque o globals.css dá a fonte de destaque do site a h1/h2/h3 fora
// de camada, e nenhuma classe utilitária vence essa regra.
const FONTE = { fontFamily: "Arial, Helvetica, sans-serif" };

// Cabeçalho escuro, linhas com mais respiro e filete claro entre elas.
const th = "bg-neutral-800 px-2 py-1.5 text-left text-[8.5px] font-semibold tracking-wide text-white uppercase";
const td = "border-b border-neutral-200 px-2 py-1.5 align-top";

function situacao(s: SessaoRelatorio, registros: RegistroMapa): string {
  if (s.concluida) return "Concluída";
  return registrosDaSessao(registros, s.sessao.chave).length > 0
    ? "Parcial"
    : "Não registrada";
}

function quando(s: SessaoRelatorio): string {
  return s.data
    ? `${diaDaSemanaLongo(s.data)}, ${dataCurta(s.data)}`.toUpperCase()
    : s.sessao.rotulo;
}

// Séries em texto corrido: "4 × 10 com 40 kg" quando todas são iguais;
// senão uma lista "40×10, 45×8, 50×6 kg".
function textoSeries(feitos: Record<number, RegistroExercicio>): string {
  const lista = Object.keys(feitos)
    .map(Number)
    .sort((a, b) => a - b)
    .map((n) => feitos[n]);
  if (lista.length === 0) return "—";
  const kg = lista.every((r) => r.metrica === "kg");
  const iguais = lista.every(
    (r) =>
      r.valor === lista[0].valor &&
      r.reps === lista[0].reps &&
      r.metrica === lista[0].metrica,
  );
  // Sempre "kg" colado na carga e "reps" escrito: "45×14 kg" dava a
  // impressão de 14 kg com 45 repetições.
  if (kg) {
    const reps = (r: RegistroExercicio) => (r.reps ? `${r.reps} reps` : "");
    if (iguais)
      return lista[0].reps
        ? `${lista.length} ${lista.length > 1 ? "séries" : "série"} de ${lista[0].reps} reps com ${formatarNumero(lista[0].valor)} kg`
        : `${lista.length} ${lista.length > 1 ? "séries" : "série"} com ${formatarNumero(lista[0].valor)} kg`;
    if (lista.every((r) => r.valor === lista[0].valor))
      return `${lista.length} séries com ${formatarNumero(lista[0].valor)} kg (${lista.map((r) => r.reps ?? "?").join(", ")} reps)`;
    return lista.map((r) => `${formatarNumero(r.valor)} kg${r.reps ? ` × ${reps(r)}` : ""}`).join("; ");
  }
  if (iguais && lista.length > 1 && lista[0].metrica === "corporal")
    return `${lista.length} séries de ${formatarNumero(lista[0].valor)} reps`;
  if (lista.every((r) => r.metrica === "tempo")) {
    const seg = lista.map((r) => r.valor * 60);
    const casas = casasDosTempos(seg);
    return seg.map((s) => formatarTempo(s, casas)).join("; ");
  }
  return lista.map((r) => textoValorRegistro(r)).join(", ");
}

function Realizado({ feitos }: { feitos: Record<number, RegistroExercicio> }) {
  const series = Object.keys(feitos)
    .map(Number)
    .sort((a, b) => a - b);
  const lista = series.map((k) => feitos[k]);
  const kg = lista.length > 1 && lista.every((r) => r.metrica === "kg");
  const comEsforco = lista.some((r) => r.esforco);
  const iguais = !comEsforco && lista.every((r) => r.valor === lista[0].valor && r.reps === lista[0].reps);
  if (!kg || iguais) return <>{textoSeries(feitos)}</>;
  return (
    <table className="border-collapse">
      <tbody>
        {lista.map((r, i) => (
          <tr key={i}>
            <td className="pr-2 text-[8.5px] text-neutral-500">Série {series[i]}</td>
            <td className="pr-1 text-right font-semibold">{formatarNumero(r.valor)} kg</td>
            <td className="text-neutral-700">
              {r.reps ? `× ${r.reps} reps` : ""}
              {r.esforco ? <span className="text-neutral-500">, esforço {r.esforco}</span> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Prescrição da planilha em linhas: a primeira (séries × reps) em negrito.
function Prescricao({ partes }: { partes: string[] }) {
  return (
    <div className="flex flex-col gap-0.5">
      {partes.map((p, i) => (
        <span key={i} className={i === 0 ? "font-semibold text-black" : "text-neutral-600"}>
          {p}
        </span>
      ))}
    </div>
  );
}

// Tiros de um exercício (todos os registros em tempo), com o número real de
// cada um: faltando o 7º, o 8º continua sendo o 8º.
type Tiro = { serie: number; seg: number; descanso?: number };
function temposDosTiros(feitos: Record<number, RegistroExercicio>, rotulo: string): Tiro[] | null {
  const series = Object.keys(feitos)
    .map(Number)
    .sort((a, b) => a - b);
  if (series.length < 2 || ehIsometria(rotulo) || !series.every((s) => feitos[s].metrica === "tempo")) return null;
  return series.map((s) => ({ serie: s, seg: feitos[s].valor * 60, descanso: feitos[s].descanso }));
}

// Tabela dos tiros: uma coluna por tiro (até 12 por linha, todas com a mesma
// largura) e, ao lado, melhor e média em destaque.
const POR_LINHA = 12;

function TabelaTiros({ tiros }: { tiros: Tiro[] }) {
  const segundos = tiros.map((t) => t.seg);
  const casas = casasDosTempos(segundos);
  const comIntervalo = tiros.some((t) => t.descanso);
  const melhor = Math.min(...segundos);
  const media = segundos.reduce((a, b) => a + b, 0) / segundos.length;
  const colunas = Math.min(POR_LINHA, segundos.length);
  const linhas: number[][] = [];
  for (let i = 0; i < segundos.length; i += colunas) {
    linhas.push(Array.from({ length: colunas }, (_, j) => i + j));
  }
  const cel = "border border-neutral-400 px-1 py-0.5 text-center tabular-nums";
  return (
    <div className="flex items-start gap-3">
      <table className="flex-1 table-fixed border-collapse text-[9px]">
        <tbody>
          {linhas.map((indices, l) => (
            <Fragment key={l}>
              <tr>
                {indices.map((i) =>
                  i < segundos.length ? (
                    <th key={i} className={`${cel} bg-neutral-100 font-semibold`}>
                      Tiro {tiros[i].serie}
                    </th>
                  ) : (
                    <th key={i} />
                  ),
                )}
              </tr>
              <tr>
                {indices.map((i) =>
                  i < segundos.length ? (
                    <td key={i} className={`${cel} ${segundos[i] === melhor ? "font-bold" : ""}`}>
                      {formatarTempo(segundos[i], casas)}
                    </td>
                  ) : (
                    <td key={i} />
                  ),
                )}
              </tr>
              {comIntervalo && (
                <tr>
                  {indices.map((i) =>
                    i < segundos.length ? (
                      <td key={i} className={`${cel} text-[8px] text-neutral-600`}>
                        {tiros[i].descanso ? `int. ${formatarTempo(tiros[i].descanso!)}` : "—"}
                      </td>
                    ) : (
                      <td key={i} />
                    ),
                  )}
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      <table className="w-[24%] shrink-0 table-fixed border-collapse text-[9px]">
        <tbody>
          <tr>
            <th className={`${cel} bg-neutral-800 font-semibold text-white`}>Melhor</th>
            <th className={`${cel} bg-neutral-800 font-semibold text-white`}>Média</th>
          </tr>
          <tr>
            <td className={`${cel} text-[10.5px] font-bold`}>{formatarTempo(melhor, casas)}</td>
            <td className={`${cel} text-[10.5px] font-bold`}>{formatarTempo(media, casas || 2)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// Nota da sessão em destaque: número grande numa caixa, escala embaixo.
function Nota({ nome, valor, escala }: { nome: string; valor: number; escala: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5 border-2 border-black px-2 py-0.5">
      <span className="text-[8.5px] font-bold tracking-wide uppercase">{nome}</span>
      <span className="text-[14px] leading-none font-bold tabular-nums">{valor}</span>
      <span className="text-[8.5px] text-neutral-600">{escala}</span>
    </span>
  );
}

function DetalheSessao({
  s,
  registros,
}: {
  s: SessaoRelatorio;
  registros: RegistroMapa;
}) {
  const { sessao } = s;
  const f = s.feedback;

  // O "registro geral" que o site oferece em sessões sem exercício só entra
  // se tiver algo registrado.
  const roteiro = sessao.roteiro.filter(
    (i) =>
      i.tipo === "texto" ||
      !i.geral ||
      Object.keys(registrosDoExercicio(registros, sessao.chave, i.unidade.itemIndex)).length > 0,
  );
  const temExercicio = roteiro.some((i) => i.tipo === "exercicio");
  let n = 0;

  return (
    <section>
      <h3 style={FONTE} className="break-after-avoid border-b border-black pb-0.5 text-[11px] font-bold">
        {quando(s)} <span className="font-normal">— {sessao.titulo || sessao.rotulo}</span>
      </h3>
      <div className="mt-1 mb-1.5 flex break-after-avoid flex-wrap items-center gap-2 text-[9.5px]">
        <span className="font-semibold">{situacao(s, registros)}</span>
        {s.horario && (
          <span className="text-neutral-700 tabular-nums">
            das {s.horario.inicio} às {s.horario.fim}
          </span>
        )}
        {f && <Nota nome="Esforço" valor={f.esforco} escala="de 1 a 10" />}
        {f && f.sono !== null && <Nota nome="Sono" valor={f.sono} escala="de 1 a 5" />}
        {f && f.dor !== null && <Nota nome="Dor" valor={f.dor} escala="de 0 a 10" />}
        {f && !!f.dor && (f.dorLocal || f.dorMomento) && (
          <span className="text-neutral-700">{[f.dorLocal, f.dorMomento?.toLowerCase()].filter(Boolean).join("; ")}</span>
        )}
      </div>
      {!temExercicio ? (
        roteiro.map((item, i) =>
          item.tipo === "texto" ? (
            <p key={i} className="text-[9.5px] text-neutral-600">
              {item.bloco.texto}
            </p>
          ) : null,
        )
      ) : (
        <table className="w-full table-fixed border-collapse text-[9.5px]">
          <colgroup>
            <col className="w-[4%]" />
            <col className="w-[30%]" />
            <col className="w-[24%]" />
            <col className="w-[30%]" />
            <col className="w-[12%]" />
          </colgroup>
          <thead>
            <tr>
              <th className={th}>#</th>
              <th className={th}>Exercício</th>
              <th className={th}>Prescrição</th>
              <th className={th}>Realizado</th>
              <th className={th}>Obs.</th>
            </tr>
          </thead>
          <tbody>
            {roteiro.map((item, i) => {
              if (item.tipo === "texto") {
                const b = item.bloco;
                const estilo =
                  b.tipo === "periodo"
                    ? "border-t-2 border-t-black bg-neutral-200 text-[9.5px] font-bold tracking-wide uppercase"
                    : b.tipo === "subtitulo"
                      ? "bg-neutral-100 font-semibold"
                      : "text-neutral-600 italic";
                return (
                  <tr key={i} className="break-inside-avoid break-after-avoid">
                    <td colSpan={5} className={`${td} ${estilo}`}>
                      {b.tipo === "periodo" ? semEstimativa(b.texto) : b.texto}
                    </td>
                  </tr>
                );
              }
              const feitos = registrosDoExercicio(
                registros,
                sessao.chave,
                item.unidade.itemIndex,
              );
              const prescricao = item.detalhe
                .flatMap((l) => l.split(/\||,\s+(?=pausa|descanso|intervalo|RIR|RPE)/i))
                .map((c) => c.trim())
                .filter(Boolean);
              const tiros = temposDosTiros(feitos, item.unidade.rotulo);
              const anotado = detalheDe(s.detalhes, sessao.chave, item.unidade.itemIndex);
              const obs = [
                anotado.nota.trim(),
                ...anotado.ajustes.map((a) => `Série ${a.serie} ${a.acao === "tirar" ? "a menos" : "a mais"}: ${a.motivo}`),
              ].filter(Boolean);
              return (
                <Fragment key={i}>
                  <tr className={`break-inside-avoid ${++n % 2 === 0 ? "bg-neutral-50" : ""}`}>
                    <td className={`${td} font-bold tabular-nums text-neutral-500`}>{n}</td>
                    <td className={`${td} font-semibold`}>
                      {item.geral ? "Registro geral da sessão" : item.unidade.rotulo}
                      {item.unidade.original && (
                        <span className="block text-[8.5px] font-normal text-neutral-600">no lugar de {item.unidade.original}</span>
                      )}
                    </td>
                    <td className={td}>
                      <Prescricao partes={prescricao} />
                    </td>
                    <td className={`${td} tabular-nums`}>
                      {tiros ? `${tiros.length} tiros (tabela abaixo)` : <Realizado feitos={feitos} />}
                      {anotado.aquecimento.length > 0 && (
                        <span className="mt-0.5 block text-[8.5px] text-neutral-600">
                          Aquecimento: {anotado.aquecimento.map((a) => `${formatarNumero(a.kg, 2)} kg × ${a.reps}`).join(", ")}
                        </span>
                      )}
                    </td>
                    <td className={`${td} text-[8.5px] whitespace-pre-line`}>{obs.join("\n")}</td>
                  </tr>
                  {tiros && (
                    <tr className={`break-inside-avoid ${n % 2 === 0 ? "bg-neutral-50" : ""}`}>
                      <td className={td} />
                      <td colSpan={4} className={td}>
                        <TabelaTiros tiros={tiros} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Titulo({ children }: { children: React.ReactNode }) {
  return (
    <h2 style={FONTE} className="break-after-avoid text-[12px] font-bold tracking-wide uppercase">
      {children}
    </h2>
  );
}

export function RelatorioTreino({ r }: { r: Relatorio }) {
  const treinaveis = r.sessoes.filter(
    (s) => !s.sessao.descanso && s.sessao.roteiro.length > 0,
  );
  const comAtividade = treinaveis.filter(
    (s) =>
      s.concluida ||
      s.feedback ||
      registrosDaSessao(r.registros, s.sessao.chave).length > 0,
  );
  const graficos = r.cargas.length > 0 || r.tiros.length > 0;
  const resumo: [string, string][] = [
    ["Sessões concluídas", `${r.resumo.concluidas} de ${r.resumo.planejadas}`],
    ["Séries registradas", String(r.resumo.series)],
    [
      "Carga total",
      r.resumo.kg > 0 ? `${formatarNumero(r.resumo.kg, 0)} kg` : "—",
    ],
    [
      "Esforço médio",
      r.resumo.esforcoMedio !== null
        ? `${formatarNumero(r.resumo.esforcoMedio, 1)} (de 1 a 10)`
        : "—",
    ],
  ];

  // Rodapé de cada folha impressa com atleta e período. Vai como CSS porque
  // o conteúdo das margens da página só se define em @page.
  const textoCss = (t: string) => `"${t.replace(/["\\\n]/g, " ")}"`;
  const rodape = `@media print { @page { @bottom-left { content: ${textoCss(`${r.atleta} — ${r.periodo.rotulo.toUpperCase()}`)}; } } }`;

  return (
    <article style={FONTE} className="flex flex-col gap-5 text-[10px] leading-snug text-black">
      <style>{rodape}</style>
      <header className="border-b-2 border-black pb-2">
        <div className="flex items-baseline justify-between gap-4">
          <h1 style={FONTE} className="text-[18px] font-bold">Relatório de treino</h1>
          <span className="text-[11px] font-semibold tracking-wide">{r.periodo.rotulo.toUpperCase()}</span>
        </div>
        <table className="mt-2 border-collapse text-[10px]">
          <tbody>
            {[
              ["Atleta", r.atleta],
              ["Plano", r.plano],
            ].map(([k, v]) => (
              <tr key={k}>
                <td className="py-0.5 pr-4 text-neutral-500">{k}</td>
                <td className="py-0.5 font-semibold">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </header>

      <table className="w-full table-fixed border-collapse text-center">
        <thead>
          <tr>
            {resumo.map(([k]) => (
              <th
                key={k}
                className="border border-neutral-400 bg-neutral-100 px-1.5 py-1 text-[9px] font-semibold"
              >
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {resumo.map(([k, v]) => (
              <td
                key={k}
                className="border border-neutral-400 px-1.5 py-1.5 text-[12px] font-semibold tabular-nums"
              >
                {v}
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      {/* As três escalas andam em sentidos diferentes: esforço alto é treino
          pesado, sono alto é noite boa. A legenda evita ler errado. */}
      <table className="w-full border-collapse text-[9px] break-inside-avoid">
        <caption className="pb-1 text-left text-[9px] font-bold tracking-wide uppercase">Como ler as escalas</caption>
        <tbody>
          {[
            ["Esforço", "de 1 a 10", "1 = passeio, 10 = no limite", "quanto MAIOR, mais pesado foi o treino"],
            ["Sono", "de 1 a 5", "1 = péssimo, 5 = ótimo", "quanto MAIOR, melhor foi a noite"],
            ["Dor", "de 0 a 10", "0 = nenhuma, 10 = insuportável", "quanto MAIOR, mais dor"],
          ].map(([nome, faixa, extremos, sentido]) => (
            <tr key={nome}>
              <td className="border border-neutral-400 px-1.5 py-0.5 font-semibold">{nome}</td>
              <td className="border border-neutral-400 px-1.5 py-0.5 whitespace-nowrap">{faixa}</td>
              <td className="border border-neutral-400 px-1.5 py-0.5">{extremos}</td>
              <td className="border border-neutral-400 px-1.5 py-0.5">{sentido}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {r.tipo === "generico" || r.tipo === null ? (
        <p className="text-neutral-600">
          Esse formato de planilha ainda não tem relatório por sessão.
        </p>
      ) : treinaveis.length === 0 ? (
        <p className="text-neutral-600">
          Nenhuma sessão do plano cai nesse período.
        </p>
      ) : (
        <>
          {treinaveis.length > 1 && (
            <section className="flex flex-col gap-1.5">
              <Titulo>Sessões do período</Titulo>
              <table className="w-full border-collapse text-[9.5px]">
                <thead>
                  <tr>
                    <th className={th}>Data</th>
                    <th className={th}>Sessão</th>
                    <th className={th}>Situação</th>
                    <th className={th}>Horário</th>
                    <th className={`${th} text-center whitespace-nowrap`}>Esforço (1–10)</th>
                    <th className={`${th} text-center whitespace-nowrap`}>Sono (1–5)</th>
                    <th className={`${th} text-center whitespace-nowrap`}>Dor (0–10)</th>
                  </tr>
                </thead>
                <tbody>
                  {treinaveis.map((s) => (
                    <tr key={s.sessao.chave} className="break-inside-avoid">
                      <td className={`${td} whitespace-nowrap`}>{quando(s)}</td>
                      <td className={td}>
                        {s.sessao.titulo || s.sessao.rotulo}
                      </td>
                      <td className={`${td} whitespace-nowrap`}>
                        {situacao(s, r.registros)}
                      </td>
                      <td className={`${td} whitespace-nowrap tabular-nums`}>
                        {s.horario
                          ? `${s.horario.inicio}–${s.horario.fim}`
                          : "—"}
                      </td>
                      <td className={`${td} text-center tabular-nums`}>
                        {s.feedback ? s.feedback.esforco : "—"}
                      </td>
                      <td className={`${td} text-center tabular-nums`}>
                        {s.feedback?.sono ?? "—"}
                      </td>
                      <td className={`${td} text-center tabular-nums`}>
                        {s.feedback?.dor ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {comAtividade.length > 0 ? (
            <section className="flex flex-col gap-4">
              <Titulo>Detalhe das sessões</Titulo>
              {comAtividade.map((s) => (
                <DetalheSessao
                  key={s.sessao.chave}
                  s={s}
                  registros={r.registros}
                />
              ))}
            </section>
          ) : (
            <p className="text-neutral-600">
              Nenhuma sessão registrada nesse período.
            </p>
          )}
        </>
      )}

      {graficos && (
        <section className="flex flex-col gap-3">
          {r.cargas.length > 0 && (
            <>
              <Titulo>Evolução das cargas</Titulo>
              <GraficosCarga graficos={r.cargas} />
            </>
          )}
          {r.tiros.length > 0 && (
            <>
              <Titulo>Evolução dos tiros</Titulo>
              <GraficosTiros graficos={r.tiros} />
            </>
          )}
          <p className="text-[9px] text-neutral-500">
            Treinos registrados em todos os planos do atleta até o fim do
            período (últimos 12 de cada exercício).
            {r.cargas.length > 0 &&
              " Carga: maior carga de cada treino; 1RM estimado pela fórmula de Brzycki (até 10 repetições) ou de Mayhew (11 a 20)."}
            {r.tiros.length > 0 &&
              " Tiros: quanto mais baixo o ponto, mais rápido."}
          </p>
        </section>
      )}

      <footer className="flex flex-col gap-0.5 border-t border-neutral-400 pt-1 text-[8.5px] text-neutral-500">
        {r.temHorario && <span>Horário: o informado pelo atleta; se não informado, do primeiro ao último registro feito no dia do treino.</span>}
        <span>
          {r.atleta} — {r.plano}. Gerado em {r.geradoEm.toUpperCase()}.
        </span>
      </footer>
    </article>
  );
}
