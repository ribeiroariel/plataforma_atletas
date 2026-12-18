import { dataCurta, diaDaSemanaLongo } from "@/lib/datas";
import { estimar1RM } from "@/lib/treino/rm";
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

const th = "border-b border-black px-1.5 py-1 text-left font-semibold";
const td = "border-b border-neutral-300 px-1.5 py-1 align-top";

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
    return lista.map((r) => `${formatarNumero(r.valor)} kg${r.reps ? ` × ${reps(r)}` : ""}`).join(" · ");
  }
  if (iguais && lista.length > 1 && lista[0].metrica === "corporal")
    return `${lista.length} séries de ${formatarNumero(lista[0].valor)} reps`;
  if (lista.every((r) => r.metrica === "tempo")) {
    const seg = lista.map((r) => r.valor * 60);
    const casas = casasDosTempos(seg);
    return seg.map((s) => formatarTempo(s, casas)).join(" · ");
  }
  return lista.map((r) => textoValorRegistro(r)).join(", ");
}

function observacao(feitos: Record<number, RegistroExercicio>): string {
  const lista = Object.values(feitos);
  if (lista.length > 1 && lista.every((r) => r.metrica === "tempo")) {
    const t = lista.map((r) => r.valor * 60);
    const casas = casasDosTempos(t);
    return `Melhor ${formatarTempo(Math.min(...t), casas)} · média ${formatarTempo(t.reduce((a, b) => a + b, 0) / t.length, casas)}`;
  }
  const rm = lista.reduce(
    (m, r) =>
      r.metrica === "kg" && r.reps
        ? Math.max(m, estimar1RM(r.valor, r.reps))
        : m,
    0,
  );
  return rm > 0 ? `1RM est. ${formatarNumero(rm)} kg` : "";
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
  const linha2 = [
    situacao(s, registros),
    s.horario && `${s.horario.inicio}–${s.horario.fim}`,
    f && `Esforço ${f.esforco} (de 1 a 10)`,
    f && f.sono !== null && `Sono ${f.sono} (de 1 a 5)`,
    f && f.dor !== null && `Dor ${f.dor} (de 0 a 10)`,
  ].filter(Boolean);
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
      <p className="mt-0.5 mb-1.5 break-after-avoid text-[9.5px] text-neutral-600">
        {linha2.join(" · ")}
      </p>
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
            <col className="w-[5%]" />
            <col className="w-[31%]" />
            <col className="w-[22%]" />
            <col className="w-[25%]" />
            <col className="w-[17%]" />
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
                const titulo = b.tipo === "periodo" || b.tipo === "subtitulo";
                return (
                  <tr key={i} className="break-inside-avoid">
                    <td
                      colSpan={5}
                      className={`${td} ${titulo ? "bg-neutral-100 font-semibold" : "text-neutral-600"}`}
                    >
                      {b.texto}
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
                .flatMap((l) => l.split(/\|/))
                .map((c) => c.trim())
                .filter(Boolean)
                .join("; ");
              return (
                <tr key={i} className="break-inside-avoid">
                  <td className={`${td} tabular-nums text-neutral-500`}>
                    {++n}
                  </td>
                  <td className={td}>
                    {item.geral
                      ? "Registro geral da sessão"
                      : item.unidade.rotulo}
                  </td>
                  <td className={`${td} text-neutral-600`}>{prescricao}</td>
                  <td className={`${td} tabular-nums`}>
                    {textoSeries(feitos)}
                  </td>
                  <td className={`${td} text-neutral-600`}>
                    {observacao(feitos)}
                  </td>
                </tr>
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
  const rodape = `@media print { @page { @bottom-left { content: ${textoCss(`${r.atleta} · ${r.periodo.rotulo.toUpperCase()}`)}; } } }`;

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
            ["Esforço", "de 1 a 10", "1 = passeio · 10 = no limite", "quanto MAIOR, mais pesado foi o treino"],
            ["Sono", "de 1 a 5", "1 = péssimo · 5 = ótimo", "quanto MAIOR, melhor foi a noite"],
            ["Dor", "de 0 a 10", "0 = nenhuma · 10 = insuportável", "quanto MAIOR, mais dor"],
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
        {r.temHorario && <span>Horário: do primeiro ao último registro feito no dia do treino.</span>}
        <span>
          {r.atleta} · {r.plano} · gerado em {r.geradoEm.toUpperCase()}
        </span>
      </footer>
    </article>
  );
}
