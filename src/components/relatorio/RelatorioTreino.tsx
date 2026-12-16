import { dataCurta, diaDaSemanaLongo } from "@/lib/datas";
import { estimar1RM } from "@/lib/treino/rm";
import {
  formatarNumero,
  registrosDaSessao,
  registrosDoExercicio,
  segundosTexto,
  textoValorRegistro,
  type RegistroMapa,
} from "@/lib/treino/registros";
import type { Relatorio, SessaoRelatorio } from "@/lib/treino/relatorio";
import { GraficosCarga, GraficosTiros } from "./GraficosRelatorio";

// A folha do relatório: pensada para A4 (180 mm úteis com as margens de
// @page). Na tela aparece como uma folha sobre fundo cinza; na impressão,
// só o conteúdo.

// 28,40 s / 2:56,00
function tempoTiro(seg: number): string {
  return seg < 60 ? `${segundosTexto(seg)} s` : segundosTexto(seg);
}

function Numero({ valor, rotulo, nota }: { valor: string; rotulo: string; nota?: string }) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl bg-bone px-3 py-2.5">
      <dd className="font-display text-[26px] leading-none font-black tabular-nums">{valor}</dd>
      <dt className="rotulo mt-1 text-[8.5px] text-cinza">{rotulo}</dt>
      {nota && <span className="tabular-data mt-0.5 text-[9px] text-cinza">{nota}</span>}
    </div>
  );
}

function Selo({ sessao, registros }: { sessao: SessaoRelatorio; registros: RegistroMapa }) {
  const temRegistro = registrosDaSessao(registros, sessao.sessao.chave).length > 0;
  const [texto, classe] = sessao.concluida
    ? ["Concluído", "bg-ok text-white"]
    : temRegistro
      ? ["Parcial", "bg-sinal text-ink"]
      : ["Sem registro", "bg-bone text-cinza ring-1 ring-ash"];
  return <span className={`rotulo shrink-0 rounded-full px-2.5 py-1 text-[8.5px] ${classe}`}>{texto}</span>;
}

function Exercicios({ s, registros }: { s: SessaoRelatorio; registros: RegistroMapa }) {
  const exercicios = s.sessao.roteiro.filter((i) => i.tipo === "exercicio");
  const ordem = new Map(exercicios.map((e, i) => [e.unidade.itemIndex, i + 1]));

  return (
    <ol className="flex flex-col">
      {s.sessao.roteiro.map((item, i) => {
        if (item.tipo === "texto") {
          const b = item.bloco;
          if (b.tipo === "periodo") {
            return (
              <li key={i} className="mt-2 break-after-avoid rounded-md bg-ink px-3 py-1 first:mt-0">
                <span className="rotulo text-[9px] text-tartan">{b.texto}</span>
              </li>
            );
          }
          if (b.tipo === "subtitulo") {
            return (
              <li key={i} className="mt-2 flex break-after-avoid items-center gap-2 first:mt-0">
                <span className="rotulo text-[9px] text-ink">{b.texto}</span>
                <span aria-hidden className="h-px flex-1 bg-ash" />
              </li>
            );
          }
          return (
            <li key={i} className="py-0.5 text-[10.5px] leading-snug text-ink/60">
              {b.texto}
            </li>
          );
        }

        const feitos = registrosDoExercicio(registros, s.sessao.chave, item.unidade.itemIndex);
        const series = Object.keys(feitos)
          .map(Number)
          .sort((a, b) => a - b);
        const ehCarga = series.some((n) => feitos[n].metrica === "kg");
        const ehTiro = series.length > 1 && series.every((n) => feitos[n].metrica === "tempo");
        const porSerie = ehCarga || ehTiro || series.some((n) => feitos[n].metrica === "corporal");
        const tempos = ehTiro ? series.map((n) => feitos[n].valor * 60) : [];
        const melhor1RM = series.reduce(
          (max, n) =>
            feitos[n].metrica === "kg" && feitos[n].reps ? Math.max(max, estimar1RM(feitos[n].valor, feitos[n].reps ?? 0)) : max,
          0,
        );
        const prescricao = item.detalhe
          .flatMap((l) => l.split(/\||,\s+/))
          .map((c) => c.trim())
          .filter(Boolean)
          .join(" · ");

        return (
          <li key={i} className="flex break-inside-avoid gap-2.5 border-b border-ash/70 py-1.5 last:border-0">
            <span className="font-display w-5 shrink-0 text-lg leading-none font-extrabold text-ink/20 tabular-nums">
              {String(ordem.get(item.unidade.itemIndex) ?? 1).padStart(2, "0")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] leading-tight font-semibold break-words">
                {item.geral ? "Registro geral da sessão" : item.unidade.rotulo}
              </p>
              {prescricao && <p className="tabular-data mt-0.5 text-[9.5px] leading-snug text-cinza">{prescricao}</p>}
              {series.length > 0 ? (
                <div className="mt-1 flex flex-wrap items-baseline gap-1">
                  {series.map((n) => (
                    <span key={n} className="flex items-baseline gap-1 rounded-md bg-ok/10 px-1.5 py-0.5">
                      {porSerie && (
                        <span className="rotulo text-[7.5px] text-ok">
                          {ehTiro ? "T" : "S"}
                          {n}
                        </span>
                      )}
                      <span className="font-display text-[15px] leading-none font-extrabold tabular-nums">
                        {ehTiro ? tempoTiro(feitos[n].valor * 60) : textoValorRegistro(feitos[n])}
                        {feitos[n].reps ? <span className="text-[11px] text-ink/55">×{feitos[n].reps}</span> : null}
                      </span>
                    </span>
                  ))}
                  {ehCarga && <span className="rotulo ml-0.5 text-[8.5px] text-cinza">kg</span>}
                  {ehTiro && (
                    <span className="tabular-data ml-1 text-[9.5px] text-cinza">
                      melhor {tempoTiro(Math.min(...tempos))} · média {tempoTiro(tempos.reduce((t, v) => t + v, 0) / tempos.length)}
                    </span>
                  )}
                  {melhor1RM > 0 && (
                    <span className="tabular-data ml-1 text-[9.5px] text-cinza">1RM est. {formatarNumero(melhor1RM)} kg</span>
                  )}
                </div>
              ) : (
                <p className="mt-0.5 text-[10px] text-cinza/80">Sem registro.</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Sessao({ s, registros }: { s: SessaoRelatorio; registros: RegistroMapa }) {
  const { sessao } = s;
  const quando = s.data ? `${diaDaSemanaLongo(s.data)}, ${dataCurta(s.data)}` : sessao.rotulo;

  if (sessao.descanso || sessao.roteiro.length === 0) {
    return (
      <li className="flex break-inside-avoid items-baseline gap-3 rounded-lg px-3 py-1.5 ring-1 ring-ash/70">
        <span className="rotulo w-40 shrink-0 text-[8.5px] whitespace-nowrap text-cinza">{quando}</span>
        <span className="text-[11px] text-cinza">Descanso</span>
      </li>
    );
  }

  // Sessão sem nada feito: uma linha só, pra o relatório não encher de
  // exercícios "sem registro" (o treinador já tem a planilha).
  if (!s.concluida && !s.feedback && registrosDaSessao(registros, sessao.chave).length === 0) {
    return (
      <li className="flex break-inside-avoid items-center gap-3 rounded-lg px-3 py-1.5 ring-1 ring-ash/70">
        <span className="rotulo w-40 shrink-0 text-[8.5px] whitespace-nowrap text-cinza">{quando}</span>
        <span className="min-w-0 flex-1 truncate text-[11px] font-semibold">{sessao.titulo || sessao.rotulo}</span>
        <Selo sessao={s} registros={registros} />
      </li>
    );
  }

  const f = s.feedback;
  return (
    <li className="overflow-hidden rounded-xl ring-1 ring-ash">
      <div className="flex break-inside-avoid break-after-avoid items-start justify-between gap-3 bg-bone px-3 py-2">
        <div className="min-w-0">
          <p className="rotulo text-[8.5px] text-tartan">
            {quando}
            {sessao.nota ? <span className="text-cinza"> · {sessao.nota}</span> : null}
          </p>
          <h3 className="font-display mt-0.5 text-xl leading-none font-extrabold break-words uppercase">
            {sessao.titulo || sessao.rotulo}
          </h3>
          {(s.horario || f) && (
            <p className="tabular-data mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-ink/70">
              {s.horario && (
                <span>
                  <span className="text-cinza">Início</span> {s.horario.inicio} <span className="text-cinza">· Término</span>{" "}
                  {s.horario.fim}
                </span>
              )}
              {f && (
                <span>
                  <span className="text-cinza">Esforço</span> <strong className={f.esforco >= 9 ? "text-erro" : ""}>{f.esforco}/10</strong>
                </span>
              )}
              {f && f.sono !== null && (
                <span>
                  <span className="text-cinza">Sono</span> <strong>{f.sono}/5</strong>
                </span>
              )}
              {f && f.dor !== null && (
                <span>
                  <span className="text-cinza">Dor</span> <strong className={f.dor >= 6 ? "text-erro" : ""}>{f.dor}/10</strong>
                </span>
              )}
            </p>
          )}
        </div>
        <Selo sessao={s} registros={registros} />
      </div>
      {sessao.parametros && (
        <p className="tabular-data border-t border-ash px-3 py-1 text-[9.5px] text-cinza">{sessao.parametros}</p>
      )}
      <div className="px-3 py-1.5">
        <Exercicios s={s} registros={registros} />
      </div>
    </li>
  );
}

function Secao({ titulo, children, className = "" }: { titulo: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`flex flex-col gap-2.5 ${className}`}>
      <div className="flex break-after-avoid items-center gap-3">
        <h2 className="rotulo text-ink">{titulo}</h2>
        <span aria-hidden className="h-px flex-1 bg-ash" />
      </div>
      {children}
    </section>
  );
}

export function RelatorioTreino({ r }: { r: Relatorio }) {
  const variosGrupos = new Set(r.sessoes.map((s) => s.grupo)).size > 1 || r.periodo.valor === "datas";
  const porGrupo = new Map<number, SessaoRelatorio[]>();
  for (const s of r.sessoes) porGrupo.set(s.grupo, [...(porGrupo.get(s.grupo) ?? []), s]);
  const graficos = r.cargas.length > 0 || r.tiros.length > 0;

  return (
    <article className="flex flex-col gap-5 font-body text-ink">
      <header className="raias flex flex-col gap-3 rounded-2xl bg-ink px-5 py-4 text-white">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="rotulo text-[9px] text-tartan">Relatório de treino</p>
            <h1 className="font-display mt-1 text-[40px] leading-[0.92] font-black break-words uppercase">{r.atleta}</h1>
          </div>
          <p className="rotulo shrink-0 text-right text-[8.5px] leading-relaxed text-white/45">
            Plataforma
            <br />
            de treino
          </p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-white/15 pt-3 text-[11px]">
          <dt className="rotulo text-[8.5px] leading-[1.6] text-white/45">Plano</dt>
          <dd className="font-semibold break-words">
            {r.plano}
            {r.plano !== r.arquivo && <span className="tabular-data ml-2 text-[9.5px] font-normal text-white/45">{r.arquivo}</span>}
          </dd>
          <dt className="rotulo text-[8.5px] leading-[1.6] text-white/45">Período</dt>
          <dd className="font-semibold">{r.periodo.rotulo}</dd>
          <dt className="rotulo text-[8.5px] leading-[1.6] text-white/45">Gerado em</dt>
          <dd className="tabular-data text-white/75">{r.geradoEm}</dd>
        </dl>
      </header>

      <dl className="grid grid-cols-5 gap-2">
        <Numero valor={`${r.resumo.concluidas}/${r.resumo.planejadas}`} rotulo="Sessões concluídas" />
        <Numero valor={String(r.resumo.comRegistro)} rotulo="Sessões com registro" />
        <Numero valor={String(r.resumo.series)} rotulo="Séries registradas" />
        <Numero valor={r.resumo.kg > 0 ? formatarNumero(r.resumo.kg, 0) : "—"} rotulo="Kg somados" />
        <Numero
          valor={r.resumo.esforcoMedio !== null ? formatarNumero(r.resumo.esforcoMedio, 1) : "—"}
          rotulo="Esforço médio"
          nota={r.resumo.esforcoMedio !== null ? "escala de 1 a 10" : undefined}
        />
      </dl>

      {r.tipo === "generico" || r.tipo === null ? (
        <p className="rounded-xl bg-bone px-4 py-6 text-center text-sm text-cinza">
          Esse formato de planilha ainda não tem relatório por sessão.
        </p>
      ) : r.sessoes.length === 0 ? (
        <p className="rounded-xl bg-bone px-4 py-6 text-center text-sm text-cinza">Nenhuma sessão do plano cai nesse período.</p>
      ) : (
        [...porGrupo.entries()].map(([gi, sessoes]) => {
          const g = r.grupos[gi];
          return (
            <Secao key={gi} titulo={variosGrupos || r.tipo === "semana" ? [g.rotulo, g.subtitulo].filter(Boolean).join(" · ") : "Sessões"}>
              {g.observacoes && (
                <p className="rounded-lg bg-sinal/20 px-3 py-1.5 text-[10.5px] leading-snug">
                  <span className="rotulo mr-2 text-[8.5px]">Obs. da semana</span>
                  {g.observacoes}
                </p>
              )}
              <ul className="flex flex-col gap-2">
                {sessoes.map((s) => (
                  <Sessao key={s.sessao.chave} s={s} registros={r.registros} />
                ))}
              </ul>
            </Secao>
          );
        })
      )}

      {graficos && (
        <div className="flex break-before-page flex-col gap-5">
          {r.cargas.length > 0 && (
            <Secao titulo="Evolução das cargas">
              <GraficosCarga graficos={r.cargas} />
            </Secao>
          )}
          {r.tiros.length > 0 && (
            <Secao titulo="Evolução dos tiros">
              <GraficosTiros graficos={r.tiros} />
            </Secao>
          )}
          <p className="text-[9.5px] leading-snug text-cinza">
            Gráficos com os treinos registrados em todos os planos do atleta até o fim do período (últimos 12 de cada
            exercício).
            {r.cargas.length > 0 && " Carga: maior carga de cada treino; 1RM estimado pela fórmula de Epley quando há repetições."}
          </p>
        </div>
      )}

      {!graficos && r.resumo.series > 0 && (
        <p className="text-[9.5px] leading-snug text-cinza">
          Gráficos de evolução aparecem quando o mesmo exercício (ou tiro da mesma distância) tem registro em pelo menos
          dois treinos.
        </p>
      )}

      {r.legenda && <p className="tabular-data text-[9.5px] leading-relaxed text-cinza">{r.legenda}</p>}

      <footer className="flex flex-wrap justify-between gap-2 border-t border-ash pt-2 text-[9px] text-cinza">
        <span>
          {r.atleta} · {r.plano}
        </span>
        {r.temHorario && <span>Início e término: do primeiro ao último registro feito no dia do treino.</span>}
      </footer>
    </article>
  );
}
