"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition } from "react";
import { alternarConclusao } from "@/lib/actions/conclusoes";
import { criarObservacao } from "@/lib/actions/observations";
import type { ItemRoteiro, UnidadeRegistravel } from "@/lib/planilha/parseTreino";
import { ehIsometria, sugerirMetricas } from "@/lib/planilha/sugerirMetrica";
import { CHAVE_ATIVO, arrumarAtivo, definirNaTela, idDoExercicio, type TreinoAtivo } from "@/lib/treino/ativo";
import {
  SEM_DESCANSO,
  arrumarDescanso,
  chaveDescanso,
  novoDescanso,
  passouMs,
  segundosParaGravar,
  type DescansoSalvo,
} from "@/lib/treino/descanso";
import { detalheDe, type DetalheExercicio, type DetalhesMapa } from "@/lib/treino/detalhes";
import { gravarGuardado, lerGuardado, useGuardado } from "@/lib/treino/guardado";
import { exercicioFeito } from "@/lib/treino/ordem";
import {
  HORAS_ENTRE_PERIODOS,
  SEM_PERIODOS,
  arrumarPeriodos,
  chavePeriodos,
  dividirEmPeriodos,
  semEstimativa,
  type EstadoPeriodos,
} from "@/lib/treino/periodos";
import { salvarFeedbackSessao, salvarHorarioSessao } from "@/lib/actions/sessao";
import { dataCurta, hojeLocalIso } from "@/lib/datas";
import { compartilharResumo } from "@/lib/treino/compartilhar";
import type { FeedbackSessao } from "@/lib/treino/logs";
import type { RecenteSessao } from "@/lib/treino/historico";
import type { SessaoTela } from "@/lib/treino/montarSessoes";
import {
  chaveRegistro,
  formatarNumero,
  normalizarRotulo,
  novoRecorde,
  recordeAntesDaSessao,
  registrosDoExercicio,
  tonelagemDaSessao,
  volumeDaSessao,
  type RecordeExercicio,
  type RegistroExercicio,
  type RegistroMapa,
} from "@/lib/treino/registros";
import { ExercicioCard } from "./ExercicioCard";
import { CronometroBloco } from "./CronometroBloco";
import { EscolhaDor, Folha } from "./FechamentoPartes";

function ehTiroDaPlanilha(unidade: UnidadeRegistravel): boolean {
  return (
    sugerirMetricas(unidade.rotulo, unidade.detalhe).opcoes[0] === "tempo_seg" && !ehIsometria(unidade.rotulo)
  );
}

// Fora do componente: o verificador acha que ler o relógio é durante o desenho.
function agoraMs(): number {
  return Date.now();
}

const horaDe = (ms: number) =>
  new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false });

// "1º período – Musculação A" -> "1º período".
const nomeCurto = (titulo: string | null | undefined, reserva: string) =>
  (titulo ? semEstimativa(titulo) : reserva).split(/\s+[–—-]\s+/)[0];

function Numero({ valor, rotulo, destaque }: { valor: string; rotulo: string; destaque?: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="font-display text-3xl leading-none font-extrabold text-white tabular-nums">{valor}</span>
      <span className="rotulo mt-1 text-white/75">{rotulo}</span>
      {destaque && <span className="tabular-data mt-0.5 text-[11px] text-sinal">{destaque}</span>}
    </div>
  );
}

const NOME_ESFORCO = ["", "Muito leve", "Leve", "Leve", "Moderado", "Moderado", "Puxado", "Puxado", "Muito puxado", "Quase no limite", "No limite"];

function Escala({
  rotulo,
  ajuda,
  de,
  ate,
  valor,
  onEscolher,
  opcional = false,
}: {
  rotulo: string;
  ajuda: string;
  de: number;
  ate: number;
  valor: number | null;
  onEscolher: (v: number | null) => void;
  opcional?: boolean;
}) {
  const opcoes = Array.from({ length: ate - de + 1 }, (_, i) => de + i);
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="flex w-full items-baseline justify-between gap-3">
        <span className="rotulo text-ink">
          {rotulo}
          {opcional && <span className="text-cinza"> (opcional)</span>}
        </span>
        <span className="text-xs text-cinza">{ajuda}</span>
      </legend>
      <div className="flex gap-1">
        {opcoes.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={valor === n}
            onClick={() => onEscolher(opcional && valor === n ? null : n)}
            className={`font-display h-11 min-w-0 flex-1 rounded-lg text-lg font-extrabold tabular-nums transition-colors ${
              valor === n ? "bg-pista text-white" : "bg-bone text-ink/60 hover:bg-ash"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

// Uma sessão do treino (um dia da semana ou um bloco de pista): o roteiro da
// planilha com os campos de registro embutidos, o resumo ao vivo e o
// fechamento (como foi o treino, resumo e compartilhar).
export function SessaoPainel({
  planoId,
  sessao,
  anterior,
  registros,
  concluida,
  recordes,
  recentes = {},
  leve = null,
  feedback,
  onRegistro,
  onConcluida,
  onFeedback,
  detalhes,
  onDetalhe,
}: {
  planoId: string;
  sessao: SessaoTela;
  // A mesma sessão na semana anterior, pra servir de referência de carga.
  anterior?: SessaoTela;
  registros: RegistroMapa;
  concluida: boolean;
  // Recorde de carga de cada exercício (chave = nome normalizado).
  recordes: Record<string, RecordeExercicio>;
  // Últimos treinos de cada exercício, pra carga sugerida.
  recentes?: Record<string, RecenteSessao[]>;
  // Se for semana leve, o motivo (as sugestões de carga recuam um pouco).
  leve?: { motivo: string } | null;
  feedback?: FeedbackSessao;
  onRegistro: (itemIndex: number, serie: number, registro: RegistroExercicio | null) => void;
  onConcluida: (concluida: boolean) => void;
  onFeedback: (feedback: FeedbackSessao) => void;
  // Observações, trocas, aquecimento e ajustes de série de cada exercício.
  detalhes: DetalhesMapa;
  onDetalhe: (itemIndex: number, detalhe: DetalheExercicio) => Promise<string>;
}) {
  const [data, setData] = useState(() => {
    const hoje = hojeLocalIso();
    return sessao.data && sessao.data <= hoje ? sessao.data : hoje;
  });
  // Cronômetro de descanso + descanso encerrado que vai junto com a próxima
  // série. Fica guardado no aparelho: recarregar a página não perde.
  const chaveDesc = chaveDescanso(planoId, sessao.chave);
  // Quem desenha o cronômetro é a ilha (IlhaTreino), em qualquer aba.
  const lerDesc = () => lerGuardado<DescansoSalvo>(chaveDesc, SEM_DESCANSO, arrumarDescanso);
  function aplicarDescanso(v: DescansoSalvo | null) {
    gravarGuardado(chaveDesc, v);
  }
  function seguir(muda: Partial<TreinoAtivo>) {
    const atual = lerGuardado<TreinoAtivo | null>(CHAVE_ATIVO, null, arrumarAtivo);
    const base =
      atual && atual.planoId === planoId && atual.sessao === sessao.chave
        ? atual
        : { planoId, sessao: sessao.chave, parte: 0, item: null, minimizado: false };
    gravarGuardado<TreinoAtivo>(CHAVE_ATIVO, { ...base, titulo: sessao.titulo || sessao.rotulo, ...muda });
  }
  function pararDeSeguir() {
    const atual = lerGuardado<TreinoAtivo | null>(CHAVE_ATIVO, null, arrumarAtivo);
    if (atual?.planoId === planoId && atual.sessao === sessao.chave) gravarGuardado(CHAVE_ATIVO, null);
  }
  // O descanso acaba aqui; o tempo vai junto na próxima série.
  function encerrarDescanso() {
    const v = lerDesc();
    if (v.timer) aplicarDescanso({ timer: null, pendente: segundosParaGravar(passouMs(v.timer, agoraMs())) });
  }
  // Chamado ao gravar uma série nova: devolve o descanso medido e limpa.
  function obterDescanso(): number | null {
    const v = lerDesc();
    const seg = v.pendente ?? (v.timer ? segundosParaGravar(passouMs(v.timer, agoraMs())) : null);
    if (v.pendente !== null || v.timer) aplicarDescanso(null);
    return seg;
  }

  // Diz pra ilha que esta sessão está na tela.
  useEffect(() => {
    definirNaTela(`${planoId}|${sessao.chave}`);
    return () => definirNaTela(null);
  }, [planoId, sessao.chave]);

  // Períodos (1º/2º) e cronômetro geral de cada um.
  const chavePer = chavePeriodos(planoId, sessao.chave);
  const periodos = useGuardado<EstadoPeriodos>(chavePer, SEM_PERIODOS, arrumarPeriodos);
  const lerPer = () => lerGuardado<EstadoPeriodos>(chavePer, SEM_PERIODOS, arrumarPeriodos);
  function aplicarPeriodos(muda: (v: EstadoPeriodos) => EstadoPeriodos) {
    gravarGuardado(chavePer, muda(lerPer()));
  }
  function mudarCrono(indice: number, acao: "iniciar" | "pausar" | "continuar" | "zerar") {
    const agora = agoraMs();
    aplicarPeriodos((v) => {
      const c = v.cronos[indice];
      const cronos = { ...v.cronos };
      if (acao === "iniciar") cronos[indice] = c ?? { inicio: agora, pausadoEm: null, pausadoMs: 0 };
      else if (acao === "zerar") delete cronos[indice];
      else if (c && acao === "pausar" && c.pausadoEm === null) cronos[indice] = { ...c, pausadoEm: agora };
      else if (c && acao === "continuar" && c.pausadoEm !== null)
        cronos[indice] = { ...c, pausadoMs: c.pausadoMs + (agora - c.pausadoEm), pausadoEm: null };
      return { ...v, cronos };
    });
    if (acao === "iniciar" || acao === "continuar") seguir({ parte: indice });
  }
  // Treino de um dia que já passou abre no modo "já fiz": sem cronômetros.
  const depois = periodos.modo ? periodos.modo === "depois" : !concluida && !!sessao.data && sessao.data < hojeLocalIso();
  // Aviso no fim de um período ou do treino.
  const [folha, setFolha] = useState<{ tipo: "periodo"; parte: number } | { tipo: "fim" } | null>(null);
  const [justificando, setJustificando] = useState<number | null>(null);
  const [motivo, setMotivo] = useState("");
  const [erroLiberar, setErroLiberar] = useState("");
  const [liberando, setLiberando] = useState(false);
  const [pendente, iniciar] = useTransition();
  const [erroConcluir, setErroConcluir] = useState("");
  const [fechando, setFechando] = useState(false);
  const [esforco, setEsforco] = useState<number | null>(feedback?.esforco ?? null);
  const [sono, setSono] = useState<number | null>(feedback?.sono ?? null);
  const [dor, setDor] = useState<number | null>(feedback?.dor ?? null);
  const [dorLocal, setDorLocal] = useState(feedback?.dorLocal ?? "");
  const [dorMomento, setDorMomento] = useState(feedback?.dorMomento ?? "");
  const [avisoCompartilhar, setAvisoCompartilhar] = useState("");
  const dataId = useId();
  // Horário do treino informado pelo atleta (vazio = automático).
  const [horaInicio, setHoraInicio] = useState(feedback?.horaInicio ?? "");
  const [horaFim, setHoraFim] = useState(feedback?.horaFim ?? "");
  const [editandoHorario, setEditandoHorario] = useState(false);
  const [avisoHorario, setAvisoHorario] = useState("");
  const [salvandoHorario, setSalvandoHorario] = useState(false);

  // Ao abrir o "Como foi?": sugere o início pelo cronômetro do 1º bloco e o
  // fim pela hora de agora. O atleta corrige se quiser.
  function abrirFechamento() {
    const inicios = Object.values(lerPer().cronos).map((c) => c.inicio);
    if (!depois && !horaInicio && inicios.length > 0) setHoraInicio(horaDe(Math.min(...inicios)));
    if (!depois && !horaFim) setHoraFim(horaDe(agoraMs()));
    setFolha(null);
    setFechando(true);
    setTimeout(() => document.getElementById(`fim-${sessao.chave}`)?.scrollIntoView({ block: "start" }), 50);
  }

  async function guardarHorario() {
    setSalvandoHorario(true);
    setAvisoHorario("");
    const r = await salvarHorarioSessao(planoId, sessao.chave, horaInicio || null, horaFim || null);
    setSalvandoHorario(false);
    if ("erro" in r) {
      setAvisoHorario(r.erro);
      return;
    }
    if (feedback) onFeedback({ ...feedback, horaInicio: horaInicio || null, horaFim: horaFim || null });
    setEditandoHorario(false);
  }

  const exercicios = sessao.roteiro.filter((i) => i.tipo === "exercicio");
  const comRegistro = exercicios.filter(
    (e) => Object.keys(registrosDoExercicio(registros, sessao.chave, e.unidade.itemIndex)).length > 0,
  ).length;
  const seriesFeitas = Object.keys(registros).filter((c) => c.startsWith(`${sessao.chave}:`)).length;
  const volume = volumeDaSessao(registros, sessao.chave);
  const tonelagem = tonelagemDaSessao(registros, sessao.chave);
  const volumeAnterior = anterior ? volumeDaSessao(registros, anterior.chave) : 0;
  const delta = volume > 0 && volumeAnterior > 0 ? ((volume - volumeAnterior) / volumeAnterior) * 100 : null;
  const textoDelta = delta !== null ? `${delta >= 0 ? "+" : ""}${delta.toFixed(0)}% vs semana passada` : undefined;

  // Recordes do dia derivados das séries salvas agora, comparadas com o
  // recorde de antes da sessão: corrigir ou apagar a série tira o recorde.
  const recordesDoDia = new Map<string, { nome: string; kg: number }>();
  for (const e of exercicios) {
    if (e.geral) continue;
    const chave = normalizarRotulo(e.unidade.rotulo);
    const antes = recordeAntesDaSessao(recordes[chave], planoId, sessao.chave);
    const kg = novoRecorde(registrosDoExercicio(registros, sessao.chave, e.unidade.itemIndex), antes);
    if (kg !== null && kg > (recordesDoDia.get(chave)?.kg ?? 0)) recordesDoDia.set(chave, { nome: e.unidade.rotulo, kg });
  }
  const listaRecordes = [...recordesDoDia.values()].map((r) => [r.nome, r.kg] as const);

  // Casa cada exercício com o de mesmo nome na semana anterior (pelo nome,
  // não pela posição: o treinador pode ter trocado a ordem).
  const indiceAnterior = new Map<string, number>();
  for (const item of anterior?.roteiro ?? []) {
    if (item.tipo === "exercicio") indiceAnterior.set(normalizarRotulo(item.unidade.rotulo), item.unidade.itemIndex);
  }

  // Numeração 01, 02... só dos exercícios (os textos do roteiro não contam).
  const ordemPorItem = new Map(exercicios.map((e, i) => [e.unidade.itemIndex, i + 1]));

  const partes = dividirEmPeriodos(sessao.roteiro);
  const comPeriodos = partes.length > 1;
  const parteDoItem = new Map<number, number>();
  for (const parte of partes) {
    for (const { item } of parte.itens) if (item.tipo === "exercicio") parteDoItem.set(item.unidade.itemIndex, parte.indice);
  }
  const exerciciosDa = (indice: number) =>
    partes[indice].itens.flatMap(({ item }) => (item.tipo === "exercicio" && !item.geral ? [item.unidade] : []));
  const registrosDe = (u: UnidadeRegistravel) => registrosDoExercicio(registros, sessao.chave, u.itemIndex);
  // Mobilidade, trote inicial e alongamento dá pra registrar, mas não seguram
  // o período aberto.
  const parteFeita = (indice: number, mapa: RegistroMapa = registros) => {
    const lista = exerciciosDa(indice).filter((u) => !u.preparo);
    return (
      lista.length > 0 &&
      lista.every((u) =>
        exercicioFeito(
          u,
          registrosDoExercicio(mapa, sessao.chave, u.itemIndex),
          detalheDe(detalhes, sessao.chave, u.itemIndex).series,
        ),
      )
    );
  };
  const tudoFeito = (mapa: RegistroMapa) => partes.every((p) => exerciciosDa(p.indice).every((u) => u.preparo) || parteFeita(p.indice, mapa));
  const parteComRegistro = (indice: number) =>
    partes[indice].itens.some(
      ({ item }) => item.tipo === "exercicio" && Object.keys(registrosDe(item.unidade)).length > 0,
    );
  // O 2º período abre quando o 1º termina, quando já tem registro nele, quando
  // o treino foi concluído ou quando o atleta libera com justificativa.
  const bloqueada = (indice: number): boolean =>
    indice > 0 &&
    !concluida &&
    !depois &&
    !periodos.liberadas.includes(indice) &&
    !parteComRegistro(indice) &&
    !(parteFeita(indice - 1) || (!bloqueada(indice - 1) && exerciciosDa(indice - 1).length === 0));

  // Atalhos: cada período e o primeiro bloco de tiros (pra não rolar a página
  // toda depois da academia).
  const primeiroTiro = exercicios.find((e) => !e.geral && ehTiroDaPlanilha(e.unidade));
  const atalhos: { rotulo: string; alvo: string }[] = [
    ...(comPeriodos ? partes.map((p) => ({ rotulo: semEstimativa(p.titulo ?? `Parte ${p.indice + 1}`).split(/\s+[–—-]\s+/)[0], alvo: `parte-${sessao.chave}-${p.indice}` })) : []),
    ...(primeiroTiro
      ? [{ rotulo: "Tiros", alvo: idDoExercicio(sessao.chave, primeiroTiro.unidade.itemIndex) }]
      : []),
    ...(exercicios.length > 4 || comPeriodos ? [{ rotulo: "Concluir", alvo: `fim-${sessao.chave}` }] : []),
  ];

  function irPara(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    // Se o alvo está num período recolhido, abre antes de rolar.
    const parte = el.closest("[data-parte]")?.getAttribute("data-parte");
    if (parte !== null && parte !== undefined && periodos.recolhidas.includes(Number(parte))) {
      aplicarPeriodos((v) => ({ ...v, recolhidas: v.recolhidas.filter((n) => n !== Number(parte)) }));
    }
    requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function liberarComJustificativa(indice: number) {
    const texto = motivo.trim();
    if (texto.length < 3) {
      setErroLiberar("Escreva o motivo em poucas palavras.");
      return;
    }
    setLiberando(true);
    setErroLiberar("");
    const anteriorTitulo = partes[indice - 1]?.titulo ?? "período anterior";
    const fd = new FormData();
    fd.set("training_plan_id", planoId);
    fd.set(
      "texto",
      `[${sessao.rotulo}${sessao.data ? `, ${dataCurta(sessao.data)}` : ""}] Liberei o ${partes[indice].titulo ?? "próximo período"} antes de terminar o ${anteriorTitulo}. Motivo: ${texto}`,
    );
    // Libera mesmo se a observação não salvar: o atleta não pode ficar preso.
    await criarObservacao(null, fd).catch(() => null);
    aplicarPeriodos((v) => ({ ...v, liberadas: [...v.liberadas, indice] }));
    setLiberando(false);
    setJustificando(null);
    setMotivo("");
  }

  // Registros mais novos que os do desenho: várias séries podem ser gravadas
  // em sequência antes da tela redesenhar.
  const registrosAgora = useRef(registros);
  useEffect(() => {
    registrosAgora.current = registros;
  }, [registros]);

  // Exercício feito fora da ordem muda de lugar: guarda onde ele estava na
  // tela pra rolar junto, e o dedo continua em cima dele.
  const ancora = useRef<{ id: string; topo: number } | null>(null);
  const ordemAtual = exercicios.map((e) => e.unidade.itemIndex).join(",");
  useLayoutEffect(() => {
    const a = ancora.current;
    ancora.current = null;
    const el = a && document.getElementById(a.id);
    if (a && el) window.scrollBy({ top: el.getBoundingClientRect().top - a.topo, behavior: "instant" });
  }, [ordemAtual]);

  function aoRegistrar(itemIndex: number, serie: number, registro: RegistroExercicio | null) {
    const chave = chaveRegistro(sessao.chave, itemIndex, serie);
    const antes = registrosAgora.current;
    const novo = registro && { ...registro, criado: antes[chave]?.criado ?? new Date(agoraMs()).toISOString() };
    const agora = { ...antes };
    if (novo) agora[chave] = novo;
    else delete agora[chave];
    registrosAgora.current = agora;

    if (Object.keys(registrosDoExercicio(antes, sessao.chave, itemIndex)).length === 0) {
      const id = idDoExercicio(sessao.chave, itemIndex);
      const el = document.getElementById(id);
      ancora.current = el && { id, topo: el.getBoundingClientRect().top };
    }
    onRegistro(itemIndex, serie, novo);
    if (!registro) return;

    const parte = parteDoItem.get(itemIndex) ?? 0;
    if (!depois && !concluida) {
      // Primeira série gravada no bloco: o cronômetro do bloco começa sozinho
      // e o do bloco anterior para.
      for (const p of partes) if (p.indice !== parte && lerPer().cronos[p.indice]) mudarCrono(p.indice, "pausar");
      if (!lerPer().cronos[parte]) mudarCrono(parte, "iniciar");
      seguir({ parte, item: itemIndex });
    }
    if (concluida) return;
    if (tudoFeito(agora) && !tudoFeito(antes)) {
      setFolha({ tipo: "fim" });
    } else if (!depois && partes[parte + 1] && parteFeita(parte, agora) && !parteFeita(parte, antes) && !lerPer().juntos[parte + 1]) {
      setFolha({ tipo: "periodo", parte: parte + 1 });
    }
  }

  function aoFazerSerie(alvo: number, titulo: string, ultima: boolean) {
    // Última série do último exercício: não tem mais pausa.
    if (tudoFeito(registrosAgora.current)) {
      aplicarDescanso(null);
      return;
    }
    aplicarDescanso({ timer: novoDescanso(alvo, titulo, agoraMs(), ultima), pendente: null });
    seguir({ minimizado: false });
  }

  function escolherPeriodo(parte: number, junto: boolean) {
    const em = agoraMs();
    aplicarPeriodos((v) => ({ ...v, juntos: { ...v.juntos, [parte]: { junto, em } } }));
    setFolha(null);
    if (junto) {
      requestAnimationFrame(() => irPara(`parte-${sessao.chave}-${parte}`));
      return;
    }
    // Separado: o 1º período acabou aqui.
    aplicarDescanso(null);
    for (const p of partes) if (lerPer().cronos[p.indice]) mudarCrono(p.indice, "pausar");
    pararDeSeguir();
  }

  function desfazer() {
    setErroConcluir("");
    onConcluida(false); // otimista
    iniciar(async () => {
      const r = await alternarConclusao(planoId, sessao.chave, true);
      if ("erro" in r) {
        onConcluida(true);
        setErroConcluir(r.erro);
      }
    });
  }

  function concluir() {
    setErroConcluir("");
    aplicarDescanso(null);
    // O treino acabou: para os cronômetros dos blocos e some a ilha.
    for (const p of partes) if (lerPer().cronos[p.indice]) mudarCrono(p.indice, "pausar");
    pararDeSeguir();
    iniciar(async () => {
      const r = await alternarConclusao(planoId, sessao.chave, false);
      if ("erro" in r) {
        setErroConcluir(r.erro);
        return;
      }
      onConcluida(true);
      setFechando(false);
      if (esforco !== null) {
        // Se a parte de esforço ainda não estiver ligada no banco, o treino
        // fica concluído do mesmo jeito — só o esforço não é guardado.
        const f = await salvarFeedbackSessao(
          planoId,
          sessao.chave,
          esforco,
          sono,
          dor,
          data,
          horaInicio || null,
          horaFim || null,
          dor ? dorLocal : null,
          dor ? dorMomento : null,
        );
        if ("ok" in f)
          onFeedback({
            esforco,
            sono,
            dor,
            data,
            horaInicio: horaInicio || null,
            horaFim: horaFim || null,
            dorLocal: dor ? dorLocal : null,
            dorMomento: dor ? dorMomento : null,
          });
      }
    });
  }

  async function compartilhar() {
    setAvisoCompartilhar("");
    const numeros = [
      { valor: `${comRegistro}/${exercicios.length}`, rotulo: "Exercícios" },
      ...(volume > 0 ? [{ valor: formatarNumero(volume, 0), rotulo: "Kg somados" }] : []),
      ...(tonelagem > 0 ? [{ valor: formatarNumero(tonelagem, 0), rotulo: "Kg × reps" }] : []),
      ...(feedback ? [{ valor: `${feedback.esforco}/10`, rotulo: "Esforço" }] : []),
    ];
    const r = await compartilharResumo({
      titulo: sessao.titulo || sessao.rotulo,
      subtitulo: `${sessao.rotulo}, ${dataCurta(data)}`,
      numeros,
      recordes: listaRecordes.map(([nome, kg]) => `${nome}: ${formatarNumero(kg)} kg`),
    });
    if (r === "baixado") setAvisoCompartilhar("Imagem baixada — é só postar.");
  }

  function desenharItem(item: ItemRoteiro, i: number) {
    if (item.tipo === "texto") {
      const bloco = item.bloco;
      if (bloco.tipo === "subtitulo") {
        return (
          <li key={i} className="mt-3 flex items-center gap-3 first:mt-0">
            <span className="rotulo text-ink">{bloco.texto}</span>
            <span aria-hidden className="h-px flex-1 bg-ash" />
          </li>
        );
      }
      if (bloco.tipo === "total") {
        return (
          <li key={i} className="tabular-data w-fit rounded-md bg-sinal/30 px-2.5 py-1 text-xs font-medium text-ink">
            {bloco.texto}
          </li>
        );
      }
      return (
        <li key={i} className="px-1 text-sm leading-relaxed text-ink/75">
          {bloco.texto}
        </li>
      );
    }

    const { unidade } = item;
    const chaveNome = normalizarRotulo(unidade.rotulo);
    const idxAnterior = indiceAnterior.get(chaveNome);
    const registrosAnteriores =
      anterior && idxAnterior !== undefined
        ? registrosDoExercicio(registros, anterior.chave, idxAnterior)
        : undefined;

    return (
      <ExercicioCard
        // Trocou o exercício: o cartão recomeça com os campos do novo.
        key={`${sessao.chave}-${unidade.itemIndex}-${unidade.rotulo}`}
        planoId={planoId}
        sessionKey={sessao.chave}
        ordem={ordemPorItem.get(unidade.itemIndex) ?? 1}
        unidade={item.geral ? { ...unidade, rotulo: "Como foi essa sessão?" } : unidade}
        detalhe={item.detalhe}
        geral={item.geral}
        data={data}
        salvos={registrosDoExercicio(registros, sessao.chave, unidade.itemIndex)}
        anterior={registrosAnteriores}
        recorde={item.geral ? undefined : recordeAntesDaSessao(recordes[chaveNome], planoId, sessao.chave)}
        recentes={
          item.geral
            ? undefined
            : (recentes[chaveNome] ?? [])
                .filter((e) => !(e.planoId === planoId && e.sessionKey === sessao.chave))
                .slice(-3)
        }
        leve={!!leve}
        hrefHistorico={item.geral ? undefined : `/atleta/exercicio?nome=${encodeURIComponent(unidade.rotulo)}`}
        onRegistro={(serie, registro) => aoRegistrar(unidade.itemIndex, serie, registro)}
        onSerieFeita={aoFazerSerie}
        obterDescanso={obterDescanso}
        onComecarSerie={() => {
          encerrarDescanso();
          const parte = parteDoItem.get(unidade.itemIndex) ?? 0;
          if (concluida || depois) return;
          if (!lerPer().cronos[parte]) mudarCrono(parte, "iniciar");
          seguir({ parte, item: unidade.itemIndex });
        }}
        anotacao={item.geral ? undefined : detalheDe(detalhes, sessao.chave, unidade.itemIndex)}
        onAnotacao={(d) => onDetalhe(unidade.itemIndex, d)}
        depois={depois}
        modoTiros={periodos.tiros[unidade.itemIndex]}
        onModoTiros={(modo) => aplicarPeriodos((v) => ({ ...v, tiros: { ...v.tiros, [unidade.itemIndex]: modo } }))}
      />
    );
  }

  return (
    <section className="animate-subir flex flex-col gap-4 pb-20">
      {/* Cabeçalho da sessão com o placar ao vivo */}
      <div className="overflow-hidden rounded-2xl bg-pista text-white">
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0 flex-1">
            <p className="rotulo text-tartan">
              {sessao.rotulo}
              {sessao.data ? `, ${dataCurta(sessao.data)}` : ""}
              {sessao.nota ? <span className="text-white/75"> {sessao.nota}</span> : null}
            </p>
            <h2 className="font-display mt-1 text-3xl leading-[1.05] font-extrabold break-words uppercase sm:text-4xl">
              {sessao.titulo || sessao.rotulo}
            </h2>
          </div>
          {leve && !concluida && (
            <span className="rotulo rounded-full bg-sinal px-3 py-1.5 text-[10px] text-ink" title={leve.motivo}>
              Semana leve
            </span>
          )}
          {concluida && (
            <span className="animate-carimbo rotulo rounded-full bg-ok px-3 py-1.5 text-white">Concluído</span>
          )}
        </div>

        <div className="mt-5 grid grid-cols-3 gap-4 px-5">
          <Numero valor={`${comRegistro}/${exercicios.length}`} rotulo="Exercícios" />
          <Numero valor={String(seriesFeitas)} rotulo="Registros" />
          <Numero
            valor={volume > 0 ? formatarNumero(volume, 0) : "—"}
            rotulo="Kg somados"
            destaque={tonelagem > 0 ? `${formatarNumero(tonelagem, 0)} kg × reps` : textoDelta}
          />
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3">
          <label htmlFor={dataId} className="rotulo text-white/75">
            Dia em que treinou
          </label>
          <input
            id={dataId}
            type="date"
            value={data}
            max={hojeLocalIso()}
            onChange={(e) => e.target.value && setData(e.target.value)}
            className="tabular-data min-h-[40px] rounded-lg bg-white/10 px-3 text-sm text-white outline-none [color-scheme:dark] focus:ring-2 focus:ring-tartan"
          />
        </div>

        {!concluida && exercicios.length > 0 && (
          <div role="radiogroup" aria-label="Quando vai registrar" className="grid grid-cols-2 gap-2 border-t border-white/10 px-5 py-3">
            {[
              { modo: "durante" as const, rotulo: "Registrar durante o treino" },
              { modo: "depois" as const, rotulo: "Já fiz, registrar agora" },
            ].map((o) => {
              const on = depois === (o.modo === "depois");
              return (
                <button
                  key={o.modo}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    aplicarPeriodos((v) => ({ ...v, modo: o.modo }));
                    if (o.modo === "depois") {
                      aplicarDescanso(null);
                      for (const p of partes) if (lerPer().cronos[p.indice]) mudarCrono(p.indice, "pausar");
                      pararDeSeguir();
                    }
                  }}
                  className={`min-h-[48px] rounded-xl px-3 text-sm font-semibold transition-colors ${
                    on ? "bg-white text-ink" : "bg-white/10 text-white hover:bg-white/20"
                  }`}
                >
                  {o.rotulo}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {leve && !concluida && (
        <p className="-mt-1 rounded-xl bg-sinal/35 px-4 py-2.5 text-xs text-ink">
          <strong className="font-semibold">{leve.motivo}.</strong> As cargas sugeridas hoje estão cerca de 10% mais
          leves.
        </p>
      )}

      {atalhos.length > 1 && (
        <nav
          aria-label="Atalhos da sessão"
          className="sticky top-[52px] z-20 -mx-1 flex gap-2 overflow-x-auto bg-bone/95 px-1 py-2 backdrop-blur md:top-0"
        >
          {atalhos.map((a) => (
            <button
              key={a.alvo}
              type="button"
              onClick={() => irPara(a.alvo)}
              className="min-h-[40px] shrink-0 rounded-full bg-white px-4 text-xs font-semibold whitespace-nowrap text-ink ring-1 ring-ash transition-colors hover:bg-pista hover:text-white"
            >
              {a.rotulo}
            </button>
          ))}
        </nav>
      )}

      {/* Roteiro, dividido nos períodos da planilha */}
      {partes.map((parte) => {
        const travada = bloqueada(parte.indice);
        const feita = parteFeita(parte.indice);
        const recolhida = periodos.recolhidas.includes(parte.indice);
        const crono = periodos.cronos[parte.indice];
        const combinado = periodos.juntos[parte.indice];
        const separado = combinado && !combinado.junto && !concluida && !parteComRegistro(parte.indice) ? combinado : null;
        return (
          <section
            key={parte.indice}
            id={`parte-${sessao.chave}-${parte.indice}`}
            data-parte={parte.indice}
            className="flex scroll-mt-32 flex-col gap-2.5"
          >
            {(comPeriodos || parte.titulo || exercicios.length > 0) && (
              <div
                className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl px-4 py-2.5 ${
                  travada ? "bg-ash/70" : "bg-pista"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {feita && !travada && (
                    <span
                      aria-hidden
                      className="flex h-5 w-5 items-center justify-center rounded-full bg-ok text-[10px] font-bold text-white"
                    >
                      ✓
                    </span>
                  )}
                  <span className={`rotulo ${travada ? "text-ink/60" : "text-tartan"}`}>
                    {parte.titulo ? semEstimativa(parte.titulo) : "Treino do dia"}
                  </span>
                  {travada && <span className="text-xs text-ink/60">bloqueado</span>}
                </div>
                {!travada && (
                  <div className="flex items-center gap-1.5">
                    <CronometroBloco
                      crono={crono}
                      encerrado={concluida || depois}
                      onIniciar={() => mudarCrono(parte.indice, "iniciar")}
                      onPausar={() => mudarCrono(parte.indice, "pausar")}
                      onContinuar={() => mudarCrono(parte.indice, "continuar")}
                      onZerar={() => mudarCrono(parte.indice, "zerar")}
                    />
                    {comPeriodos && (
                      <button
                        type="button"
                        onClick={() =>
                          aplicarPeriodos((v) => ({
                            ...v,
                            recolhidas: recolhida
                              ? v.recolhidas.filter((n) => n !== parte.indice)
                              : [...v.recolhidas, parte.indice],
                          }))
                        }
                        aria-expanded={!recolhida}
                        className="flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-bold text-ink transition-colors hover:bg-white/85"
                      >
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          aria-hidden
                          className={recolhida ? "rotate-180" : ""}
                        >
                          <path d="M6 15l6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        {recolhida ? "Mostrar" : "Recolher"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {separado && !travada && (
              <div className="flex flex-col gap-2 rounded-xl bg-sinal/35 px-4 py-3 text-sm text-ink sm:flex-row sm:items-center sm:justify-between">
                <p>
                  Separado do período anterior. Descanse umas {HORAS_ENTRE_PERIODOS} horas: comece a partir das{" "}
                  <strong className="tabular-nums">{horaDe(separado.em + HORAS_ENTRE_PERIODOS * 3_600_000)}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => escolherPeriodo(parte.indice, true)}
                  className="min-h-[48px] shrink-0 rounded-xl bg-white px-4 font-semibold ring-1 ring-ash hover:bg-bone"
                >
                  Vou fazer junto
                </button>
              </div>
            )}

            {travada ? (
              <div className="flex flex-col gap-3 rounded-xl bg-white px-4 py-4 text-sm text-ink/80 ring-1 ring-ash">
                <p>
                  Abre quando o{" "}
                  <strong>{(partes[parte.indice - 1]?.titulo ?? "período anterior").split(/\s+[–—-]\s+/)[0]}</strong> terminar
                  (todas as séries registradas).
                </p>
                {justificando === parte.indice ? (
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-semibold text-ink" htmlFor={`motivo-${parte.indice}`}>
                      Por que liberar agora? O treinador vê esse motivo.
                    </label>
                    <textarea
                      id={`motivo-${parte.indice}`}
                      value={motivo}
                      onChange={(e) => setMotivo(e.target.value)}
                      rows={2}
                      maxLength={300}
                      placeholder="Ex.: academia lotada, vou fazer os tiros antes"
                      className="rounded-lg bg-bone px-3 py-2 text-sm text-ink ring-1 ring-ash outline-none focus:ring-2 focus:ring-tartan"
                    />
                    {erroLiberar && <p className="text-xs text-erro">{erroLiberar}</p>}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={liberando}
                        onClick={() => liberarComJustificativa(parte.indice)}
                        className="min-h-[48px] flex-1 rounded-xl bg-pista px-4 text-sm font-semibold text-white transition-colors hover:bg-pista-2 disabled:opacity-60"
                      >
                        {liberando ? "Liberando…" : "Liberar"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setJustificando(null);
                          setErroLiberar("");
                        }}
                        className="min-h-[48px] rounded-xl px-4 text-sm font-medium text-cinza hover:bg-ash/50"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setJustificando(parte.indice)}
                    className="min-h-[48px] w-fit rounded-xl bg-bone px-4 text-sm font-semibold text-ink ring-1 ring-ash transition-colors hover:bg-ash/60"
                  >
                    Liberar agora, com justificativa
                  </button>
                )}
              </div>
            ) : recolhida ? (
              <p className="px-1 text-xs text-cinza">
                {exerciciosDa(parte.indice).length} exercícios. Toque em “Mostrar” pra ver.
              </p>
            ) : (
              <ul className="flex flex-col gap-2.5">{parte.itens.map(({ item, i }) => desenharItem(item, i))}</ul>
            )}
          </section>
        );
      })}

      {/* Registro "geral" antigo (índice 0) de quando essa planilha ainda não
          tinha exercícios reconhecidos: segue editável, pra não ficar preso. */}
      {!exercicios.some((e) => e.unidade.itemIndex === 0) &&
        Object.keys(registrosDoExercicio(registros, sessao.chave, 0)).length > 0 && (
          <ul>
            <ExercicioCard
              planoId={planoId}
              sessionKey={sessao.chave}
              ordem={exercicios.length + 1}
              unidade={{ itemIndex: 0, rotulo: "Registro geral da sessão" }}
              detalhe={[]}
              geral
              data={data}
              salvos={registrosDoExercicio(registros, sessao.chave, 0)}
              onRegistro={(serie, registro) => aoRegistrar(0, serie, registro)}
              onSerieFeita={() => {}}
            />
          </ul>
        )}

      {sessao.parametros && (
        <p className="tabular-data rounded-xl bg-white px-4 py-3 text-xs leading-relaxed whitespace-pre-line text-ink/70 ring-1 ring-ash">
          {sessao.parametros}
        </p>
      )}

      {/* Fechamento */}
      <div id={`fim-${sessao.chave}`} className="scroll-mt-32" />
      {concluida ? (
        <div className="animate-subir flex flex-col gap-5 overflow-hidden rounded-2xl bg-pista p-5 text-white sm:p-6">
          <div>
            <p className="rotulo text-ok-claro">Treino concluído, {dataCurta(data)}</p>
            <p className="font-display mt-1 text-4xl leading-none font-black uppercase">Treino no bolso.</p>
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
            {[
              { v: `${comRegistro}/${exercicios.length}`, r: "Exercícios" },
              { v: volume > 0 ? formatarNumero(volume, 0) : "—", r: "Kg somados", d: textoDelta },
              { v: tonelagem > 0 ? formatarNumero(tonelagem, 0) : "—", r: "Kg × reps" },
              { v: feedback ? `${feedback.esforco}/10` : "—", r: "Esforço", d: feedback ? NOME_ESFORCO[feedback.esforco] : undefined },
            ].map((n) => (
              <div key={n.r} className="flex min-w-0 flex-col">
                <dd className="font-display text-4xl leading-none font-black tabular-nums">{n.v}</dd>
                <dt className="rotulo mt-1 text-white/75">{n.r}</dt>
                {n.d && <span className="tabular-data mt-0.5 text-[11px] text-sinal">{n.d}</span>}
              </div>
            ))}
          </dl>

          <div className="flex flex-col gap-2 rounded-xl bg-white/10 p-3">
            {editandoHorario ? (
              <div className="flex flex-wrap items-end gap-2">
                {[
                  { rotulo: "Começou", valor: horaInicio, mudar: setHoraInicio },
                  { rotulo: "Terminou", valor: horaFim, mudar: setHoraFim },
                ].map((c) => (
                  <label key={c.rotulo} className="flex flex-col gap-1 text-xs text-white/80">
                    {c.rotulo}
                    <input
                      type="time"
                      value={c.valor}
                      onChange={(e) => c.mudar(e.target.value)}
                      className="tabular-data min-h-[44px] rounded-lg bg-white/10 px-3 text-base text-white outline-none [color-scheme:dark] focus:ring-2 focus:ring-tartan"
                    />
                  </label>
                ))}
                <button
                  type="button"
                  onClick={guardarHorario}
                  disabled={salvandoHorario}
                  className="min-h-[44px] rounded-lg bg-white px-4 text-sm font-bold text-ink disabled:opacity-60"
                >
                  {salvandoHorario ? "Salvando…" : "Salvar"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditandoHorario(false)}
                  className="min-h-[44px] rounded-lg px-3 text-sm text-white/80 hover:text-white"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">
                  <span className="rotulo mr-2 text-white/70">Horário</span>
                  <span className="tabular-data font-semibold">
                    {feedback?.horaInicio && feedback?.horaFim
                      ? `${feedback.horaInicio} às ${feedback.horaFim}`
                      : "automático (pelos registros)"}
                  </span>
                </p>
                {feedback && (
                  <button
                    type="button"
                    onClick={() => setEditandoHorario(true)}
                    className="min-h-[40px] rounded-full border border-white/40 px-4 text-xs font-semibold transition-colors hover:bg-white/10"
                  >
                    {feedback.horaInicio ? "Corrigir horário" : "Informar horário"}
                  </button>
                )}
              </div>
            )}
            {avisoHorario && <p className="text-xs text-sinal">{avisoHorario}</p>}
          </div>

          {listaRecordes.length > 0 && (
            <ul className="flex flex-col gap-1 rounded-xl bg-sinal p-4 text-ink">
              <li className="rotulo text-[10px]">★ {listaRecordes.length === 1 ? "Novo recorde" : "Novos recordes"}</li>
              {listaRecordes.map(([nome, kg]) => (
                <li key={nome} className="font-display text-xl leading-tight font-extrabold">
                  {nome}: {formatarNumero(kg)} kg
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={compartilhar}
              className="flex min-h-[52px] items-center gap-2 rounded-xl bg-tartan px-6 text-sm font-bold tracking-wide uppercase transition-colors hover:bg-tartan-escuro"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="M12 15V4M8 8l4-4 4 4M5 14v4a2 2 0 002 2h10a2 2 0 002-2v-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Compartilhar
            </button>
            <button
              type="button"
              onClick={desfazer}
              disabled={pendente}
              className="min-h-[52px] rounded-xl px-4 text-sm font-semibold text-white/80 underline-offset-4 hover:text-white hover:underline disabled:opacity-50"
            >
              Desfazer conclusão
            </button>
            <p aria-live="polite" className="text-xs text-white/80">
              {avisoCompartilhar || erroConcluir}
            </p>
          </div>
        </div>
      ) : fechando ? (
        <div className="animate-subir flex flex-col gap-5 rounded-2xl bg-white p-5 ring-2 ring-ink sm:p-6">
          <div>
            <p className="font-display text-3xl leading-none font-extrabold uppercase">Como foi?</p>
            <p className="mt-1 text-sm text-cinza">Seu treinador usa isso pra dosar a carga das próximas semanas.</p>
          </div>

          <Escala
            rotulo="Esforço"
            ajuda={esforco ? NOME_ESFORCO[esforco] : "1 = passeio, 10 = no limite"}
            de={1}
            ate={10}
            valor={esforco}
            onEscolher={setEsforco}
          />
          <Escala
            rotulo="Sono da última noite"
            ajuda="1 = péssimo, 5 = ótimo"
            de={1}
            ate={5}
            valor={sono}
            onEscolher={setSono}
            opcional
          />
          <Escala
            rotulo="Dor"
            ajuda="0 = nenhuma, 10 = insuportável"
            de={0}
            ate={10}
            valor={dor}
            onEscolher={setDor}
            opcional
          />
          {!!dor && (
            <EscolhaDor local={dorLocal} momento={dorMomento} onLocal={setDorLocal} onMomento={setDorMomento} />
          )}

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-semibold text-ink">Horário do treino</legend>
            <div className="flex flex-wrap gap-3">
              {[
                { rotulo: "Começou", valor: horaInicio, mudar: setHoraInicio },
                { rotulo: "Terminou", valor: horaFim, mudar: setHoraFim },
              ].map((c) => (
                <label key={c.rotulo} className="flex flex-col gap-1 text-xs font-medium text-cinza">
                  {c.rotulo}
                  <input
                    type="time"
                    value={c.valor}
                    onChange={(e) => c.mudar(e.target.value)}
                    className="tabular-data min-h-[48px] rounded-xl bg-bone px-3 text-base text-ink ring-1 ring-ash outline-none focus:ring-2 focus:ring-tartan"
                  />
                </label>
              ))}
            </div>
            <p className="text-xs text-cinza">
              {depois
                ? "Escreva a hora em que treinou, se lembrar. Pode ficar em branco."
                : "Já vem preenchido pelo cronômetro e pela hora de agora. Em branco, o site calcula pelos registros."}
            </p>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={concluir}
              disabled={pendente || esforco === null}
              className="min-h-[52px] flex-1 rounded-xl bg-tartan px-6 text-sm font-bold tracking-wide text-white uppercase transition-colors hover:bg-tartan-escuro disabled:opacity-40 sm:flex-none"
            >
              {pendente ? "Salvando…" : "Concluir treino"}
            </button>
            <button
              type="button"
              onClick={() => setFechando(false)}
              className="min-h-[52px] rounded-xl px-4 text-sm font-semibold text-cinza hover:text-ink"
            >
              Voltar
            </button>
            {esforco === null && <p className="text-xs text-cinza">Escolha o esforço para concluir.</p>}
            {erroConcluir && <p className="text-xs text-erro">{erroConcluir}</p>}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl bg-white p-5 ring-1 ring-ash sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-2xl leading-tight font-extrabold uppercase">Terminou?</p>
            <p className="text-sm text-cinza">Feche o treino — os registros já estão salvos.</p>
            {erroConcluir && <p className="mt-1 text-xs text-erro">{erroConcluir}</p>}
          </div>
          <button
            type="button"
            onClick={abrirFechamento}
            className="min-h-[52px] shrink-0 rounded-xl bg-tartan px-6 text-sm font-bold tracking-wide text-white uppercase transition-all hover:bg-tartan-escuro active:scale-[0.98]"
          >
            Concluir treino
          </button>
        </div>
      )}

      {folha?.tipo === "fim" && (
        <Folha
          titulo="Último exercício feito"
          texto="Está tudo registrado. Quer concluir o treino?"
          principal={{ rotulo: "Concluir treino", aoTocar: abrirFechamento }}
          outra={{ rotulo: "Ainda não", aoTocar: () => setFolha(null) }}
        />
      )}
      {folha?.tipo === "periodo" && (
        <Folha
          titulo={`${nomeCurto(partes[folha.parte - 1]?.titulo, "Período")} feito`}
          texto={`Vai fazer o ${nomeCurto(partes[folha.parte]?.titulo, "próximo período")} agora, junto, ou separado? Separado, o ideal é descansar umas ${HORAS_ENTRE_PERIODOS} horas.`}
          principal={{ rotulo: "Fazer junto", aoTocar: () => escolherPeriodo(folha.parte, true) }}
          outra={{ rotulo: "Fazer separado", aoTocar: () => escolherPeriodo(folha.parte, false) }}
        />
      )}
    </section>
  );
}
