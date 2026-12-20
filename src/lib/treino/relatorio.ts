import type { SupabaseClient } from "@supabase/supabase-js";
import { parseTreino } from "@/lib/planilha/parseTreino";
import { dataCurta, diaDaSemanaLongo, hojeBrasilIso, segundaDaSemana, somarDias, tituloDoPlano } from "@/lib/datas";
import type { PontoExercicio } from "@/components/evolucao/GraficoExercicio";
import { gruposDaSemana, gruposDosBlocos, type GrupoTela, type SessaoTela } from "./montarSessoes";
import { buscarFeedbackDoPlano, buscarRegistrosDoPlano, type FeedbackSessao } from "./logs";
import { buscarHistorico, buscarHistoricoTiros } from "./historico";
import { buscarDetalhesDoPlano, type DetalhesMapa } from "./detalhes";
import { comTrocas, naOrdemFeita } from "./ordem";
import { estimar1RM } from "./rm";
import {
  distanciaDoTiro,
  normalizarRotulo,
  registrosDaSessao,
  registrosDoExercicio,
  volumeDaSessao,
  type RegistroMapa,
} from "./registros";

// Relatório de treino para exportar em PDF: o que o atleta fez num período
// de um plano (cargas, tempos, conclusão, esforço) e a evolução das cargas e
// dos tiros até o fim desse período. Tudo lido com o cliente do usuário
// logado, então o RLS decide o que aparece: o atleta vê os próprios planos e o
// treinador só os dos atletas vinculados a ele em coach_athletes.

const FUSO = "America/Sao_Paulo";
const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO });
const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });

// Até quantos gráficos de carga cabem com folga numa página A4.
const MAX_GRAFICOS_CARGA = 6;
// Pontos por gráfico: os treinos mais recentes até o fim do período.
const MAX_PONTOS = 12;

export type Escopo = "dia" | "semana" | "mes";

export type Horario = { inicio: string; fim: string };

export type SessaoRelatorio = {
  grupo: number; // índice da semana (ou 0 no modo blocos)
  sessao: SessaoTela;
  data?: string;
  concluida: boolean;
  feedback?: FeedbackSessao;
  horario?: Horario;
  detalhes: DetalhesMapa;
};

export type GraficoCarga = { nome: string; pontos: PontoExercicio[] };

export type PontoTiro = { rotulo: string; melhor: number; media?: number };
// porData: um ponto por treino (melhor e média do dia); senão, um ponto por
// tiro do único treino que existe (T1, T2...).
export type GraficoTiro = { distancia: number; porData: boolean; pontos: PontoTiro[] };

export type Relatorio = {
  planoId: string;
  atletaId: string;
  atletaUserId: string | null;
  atleta: string;
  plano: string;
  arquivo: string;
  tipo: "semana" | "blocos" | "generico" | null;
  // escopo e data de referência (o dia, um dia da semana ou do mês).
  periodo: { escopo: Escopo; data: string; rotulo: string; de: string; ate: string };
  // Primeira e última data do plano, pra limitar a escolha na tela.
  limites?: { de: string; ate: string };
  sessoes: SessaoRelatorio[];
  registros: RegistroMapa;
  resumo: {
    planejadas: number;
    concluidas: number;
    comRegistro: number;
    series: number;
    kg: number;
    esforcoMedio: number | null;
  };
  temHorario: boolean;
  cargas: GraficoCarga[];
  tiros: GraficoTiro[];
  geradoEm: string;
};

export type BuscaRelatorio = { escopo?: string; data?: string };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function ano(iso: string): string {
  return iso.slice(0, 4);
}

// "8 a 14 dez 2026", "29 dez 2026 a 4 jan 2027".
export function intervaloTexto(de: string, ate: string): string {
  if (de === ate) return `${dataCurta(de)} ${ano(de)}`;
  return ano(de) === ano(ate)
    ? `${dataCurta(de)} a ${dataCurta(ate)} ${ano(ate)}`
    : `${dataCurta(de)} ${ano(de)} a ${dataCurta(ate)} ${ano(ate)}`;
}

// Início e término do treino a partir da hora dos registros: do primeiro
// registro feito no dia do treino até o último (ou até a conclusão). Só vale
// quando o atleta registrou durante o treino; lançado tudo de uma vez ou em
// outro dia, não dá pra saber o horário e o relatório não mostra nada.
function calcularHorario(
  dia: string | undefined,
  marcas: { criado: string; alterado: string }[],
  concluidoEm?: string,
): Horario | undefined {
  if (!dia) return undefined;
  const doDia = (t: string) => fmtDia.format(new Date(t)) === dia;
  const inicios = marcas.map((m) => m.criado).filter(doDia).map((t) => new Date(t).getTime());
  const fins = [...marcas.map((m) => m.alterado), ...(concluidoEm ? [concluidoEm] : [])]
    .filter(doDia)
    .map((t) => new Date(t).getTime());
  if (inicios.length === 0 || fins.length === 0) return undefined;
  const inicio = Math.min(...inicios);
  const fim = Math.max(...fins);
  const minutos = (fim - inicio) / 60_000;
  if (minutos < 5 || minutos > 14 * 60) return undefined;
  return { inicio: fmtHora.format(new Date(inicio)), fim: fmtHora.format(new Date(fim)) };
}

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function ultimoDiaDoMes(iso: string): string {
  const [a, m] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(a, m, 0));
  return d.toISOString().slice(0, 10);
}

// Dia, semana (segunda a domingo) ou mês que contém a data de referência.
export function limitesDoPeriodo(escopo: Escopo, data: string): Relatorio["periodo"] {
  if (escopo === "dia") {
    const [a, m, d] = data.split("-").map(Number);
    return { escopo, data, de: data, ate: data, rotulo: `${diaDaSemanaLongo(data)}, ${d} de ${MESES[m - 1]} de ${a}` };
  }
  if (escopo === "mes") {
    const de = `${data.slice(0, 7)}-01`;
    const [a, m] = data.split("-").map(Number);
    const nome = MESES[m - 1];
    return { escopo, data, de, ate: ultimoDiaDoMes(data), rotulo: `${nome[0].toUpperCase()}${nome.slice(1)} de ${a}` };
  }
  const de = segundaDaSemana(data);
  const ate = somarDias(de, 6);
  return { escopo, data, de, ate, rotulo: `Semana de ${intervaloTexto(de, ate)}` };
}

export async function montarRelatorio(
  supabase: SupabaseClient,
  planoId: string,
  busca: BuscaRelatorio,
): Promise<Relatorio | null> {
  const { data: plano } = await supabase
    .from("training_plans")
    .select("id, athlete_id, nome_arquivo, arquivo_url, data_criacao, data_inicio")
    .eq("id", planoId)
    .maybeSingle();
  if (!plano) return null;

  const [{ data: atleta }, { data: arquivo }, registros, feedbacks, { data: conclusoes }, { data: marcas }, historico, historicoTiros, detalhes] =
    await Promise.all([
      supabase.from("athletes").select("id, nome, user_id").eq("id", plano.athlete_id).maybeSingle(),
      supabase.storage.from("training-plans").download(plano.arquivo_url),
      buscarRegistrosDoPlano(supabase, plano.id),
      buscarFeedbackDoPlano(supabase, plano.id),
      supabase.from("training_completions").select("session_key, completed_at").eq("training_plan_id", plano.id),
      supabase.from("exercise_logs").select("session_key, created_at, updated_at").eq("training_plan_id", plano.id),
      buscarHistorico(supabase, plano.athlete_id),
      buscarHistoricoTiros(supabase, plano.athlete_id),
      buscarDetalhesDoPlano(supabase, plano.id),
    ]);
  if (!atleta) return null;

  let treino: ReturnType<typeof parseTreino> | null = null;
  if (arquivo) {
    try {
      treino = parseTreino(Buffer.from(await arquivo.arrayBuffer()));
    } catch {
      treino = null;
    }
  }
  const tipo = treino?.tipo ?? null;
  const grupos: GrupoTela[] =
    treino?.tipo === "semana"
      ? gruposDaSemana(treino, plano.data_inicio ?? plano.data_criacao, plano.data_inicio)
      : treino?.tipo === "blocos"
        ? gruposDosBlocos(treino)
        : [];

  const concluidas = new Map((conclusoes ?? []).map((c) => [c.session_key as string, c.completed_at as string]));
  const marcasPorSessao = new Map<string, { criado: string; alterado: string }[]>();
  for (const m of marcas ?? []) {
    const lista = marcasPorSessao.get(m.session_key) ?? [];
    lista.push({ criado: m.created_at, alterado: m.updated_at ?? m.created_at });
    marcasPorSessao.set(m.session_key, lista);
  }

  const hoje = hojeBrasilIso();
  const datasDoPlano = grupos.flatMap((g) => g.sessoes.filter((x) => !x.antesDoInicio).map((x) => x.data)).filter((d): d is string => !!d).sort();
  const limites = datasDoPlano.length ? { de: datasDoPlano[0], ate: datasDoPlano[datasDoPlano.length - 1] } : undefined;
  const escopo: Escopo = busca.escopo === "dia" || busca.escopo === "mes" ? busca.escopo : "semana";
  // Sem data escolhida: hoje, se cai dentro do plano; senão o último dia com
  // treino registrado; senão o começo do plano.
  const comAtividade = grupos
    .flatMap((g) => g.sessoes)
    .filter((x) => x.data && (concluidas.has(x.chave) || registrosDaSessao(registros, x.chave).length > 0))
    .map((x) => x.data as string)
    .sort();
  const dataRef =
    busca.data && ISO.test(busca.data)
      ? busca.data
      : limites && hoje >= limites.de && hoje <= limites.ate
        ? hoje
        : (comAtividade[comAtividade.length - 1] ?? limites?.de ?? hoje);
  const periodo: Relatorio["periodo"] =
    tipo === "semana"
      ? limitesDoPeriodo(escopo, dataRef)
      : { escopo, data: dataRef, de: dataRef, ate: dataRef, rotulo: "Sessão inteira" };

  // Sessões do período, na ordem do plano. Dias antes da data de início do
  // plano não entram.
  const sessoes: SessaoRelatorio[] = [];
  grupos.forEach((g, gi) => {
    for (const daPlanilha of g.sessoes) {
      if (daPlanilha.antesDoInicio) continue;
      // Como na tela: exercícios trocados e na ordem em que foram feitos.
      const sessao = {
        ...daPlanilha,
        roteiro: naOrdemFeita(comTrocas(daPlanilha.roteiro, daPlanilha.chave, detalhes), daPlanilha.chave, registros),
      };
      if (tipo === "semana" && (!sessao.data || sessao.data < periodo.de || sessao.data > periodo.ate)) continue;
      const daSessao = registrosDaSessao(registros, sessao.chave);
      const data = sessao.data ?? daSessao.map((r) => r.data).sort()[0];
      sessoes.push({
        grupo: gi,
        sessao,
        data,
        concluida: concluidas.has(sessao.chave),
        feedback: feedbacks[sessao.chave],
        detalhes,
        horario:
          feedbacks[sessao.chave]?.horaInicio && feedbacks[sessao.chave]?.horaFim
            ? { inicio: feedbacks[sessao.chave].horaInicio!, fim: feedbacks[sessao.chave].horaFim! }
            : calcularHorario(
                daSessao[0]?.data ?? data,
                marcasPorSessao.get(sessao.chave) ?? [],
                concluidas.get(sessao.chave),
              ),
      });
    }
  });

  const treinaveis = sessoes.filter((s) => !s.sessao.descanso && s.sessao.roteiro.length > 0);
  const comFeedback = treinaveis.filter((s) => s.feedback);
  const resumo = {
    planejadas: treinaveis.length,
    concluidas: treinaveis.filter((s) => s.concluida).length,
    comRegistro: treinaveis.filter((s) => registrosDaSessao(registros, s.sessao.chave).length > 0).length,
    series: treinaveis.reduce((t, s) => t + registrosDaSessao(registros, s.sessao.chave).length, 0),
    kg: treinaveis.reduce((t, s) => t + volumeDaSessao(registros, s.sessao.chave), 0),
    esforcoMedio: comFeedback.length
      ? comFeedback.reduce((t, s) => t + (s.feedback?.esforco ?? 0), 0) / comFeedback.length
      : null,
  };

  // Gráficos: só os exercícios e tiros que aparecem no período, com a
  // evolução de todos os planos do atleta até o fim do período.
  const fim = [tipo === "semana" ? periodo.ate : undefined, ...treinaveis.map((s) => s.data)].filter((d): d is string => !!d).sort().pop() ?? hoje;
  const exerciciosDeCarga = new Map<string, number>(); // chave -> séries no período
  const distancias = new Set<number>();
  for (const s of treinaveis) {
    for (const item of s.sessao.roteiro) {
      if (item.tipo !== "exercicio") continue;
      const feitos = Object.values(registrosDoExercicio(registros, s.sessao.chave, item.unidade.itemIndex));
      const kg = feitos.filter((r) => r.metrica === "kg").length;
      if (kg > 0) {
        const chave = normalizarRotulo(item.unidade.rotulo);
        exerciciosDeCarga.set(chave, (exerciciosDeCarga.get(chave) ?? 0) + kg);
      }
      const distancia = distanciaDoTiro(`${item.unidade.rotulo} ${item.unidade.detalhe ?? ""}`);
      if (distancia && feitos.some((r) => r.metrica === "tempo")) distancias.add(distancia);
    }
  }

  const cargas: GraficoCarga[] = historico
    .filter((h) => exerciciosDeCarga.has(h.chave))
    .map((h) => {
      const porDia = new Map<string, PontoExercicio>();
      for (const e of h.entradas) {
        if (e.data > fim) continue;
        const maior = Math.max(...e.series.map((s) => s.kg));
        const soma = e.series.reduce((t, s) => t + s.kg, 0);
        const rms = e.series.filter((s) => s.reps).map((s) => estimar1RM(s.kg, s.reps ?? 0));
        const rm = rms.length ? Math.round(Math.max(...rms) * 10) / 10 : undefined;
        const antes = porDia.get(e.data);
        porDia.set(e.data, {
          data: e.data,
          maior: Math.max(maior, antes?.maior ?? 0),
          soma: soma + (antes?.soma ?? 0),
          ...(rm || antes?.rm ? { rm: Math.max(rm ?? 0, antes?.rm ?? 0) } : {}),
        });
      }
      return { nome: h.nome, pontos: [...porDia.values()].sort((a, b) => a.data.localeCompare(b.data)).slice(-MAX_PONTOS) };
    })
    .filter((g) => g.pontos.length > 1)
    .sort(
      (a, b) =>
        (exerciciosDeCarga.get(normalizarRotulo(b.nome)) ?? 0) - (exerciciosDeCarga.get(normalizarRotulo(a.nome)) ?? 0) ||
        b.pontos.length - a.pontos.length,
    )
    .slice(0, MAX_GRAFICOS_CARGA);

  const media = (v: number[]) => v.reduce((t, x) => t + x, 0) / v.length;
  const tiros: GraficoTiro[] = historicoTiros
    .filter((h) => distancias.has(h.distancia))
    .map((h): GraficoTiro | null => {
      const porDia = new Map<string, number[]>();
      for (const e of h.entradas) {
        if (e.data > fim) continue;
        porDia.set(e.data, [...(porDia.get(e.data) ?? []), ...e.tempos]);
      }
      const dias = [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-MAX_PONTOS);
      if (dias.length > 1) {
        return {
          distancia: h.distancia,
          porData: true,
          pontos: dias.map(([data, tempos]) => ({ rotulo: data, melhor: Math.min(...tempos), media: media(tempos) })),
        };
      }
      const tempos = dias[0]?.[1] ?? [];
      if (tempos.length < 2) return null;
      return { distancia: h.distancia, porData: false, pontos: tempos.map((t, i) => ({ rotulo: `T${i + 1}`, melhor: t })) };
    })
    .filter((g): g is GraficoTiro => g !== null);

  const agora = new Date();
  const geradoEm = `${dataCurta(hoje)} ${ano(hoje)}, ${fmtHora.format(agora)}`;
  const tituloPlanilha = treino?.titulo?.trim();

  return {
    planoId: plano.id,
    atletaId: atleta.id,
    atletaUserId: atleta.user_id ?? null,
    atleta: atleta.nome,
    plano: tituloPlanilha && tituloPlanilha.length <= 80 ? tituloPlanilha : tituloDoPlano(plano.nome_arquivo),
    arquivo: plano.nome_arquivo,
    tipo,
    periodo,
    limites,
    sessoes,
    registros,
    resumo,
    temHorario: sessoes.some((s) => s.horario),
    cargas,
    tiros,
    geradoEm,
  };
}
