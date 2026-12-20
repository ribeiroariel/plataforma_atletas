"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { registrarExercicio, removerExercicio } from "@/lib/actions/exercicio";
import { numero, paceParaMinutos } from "@/lib/actions/valores";
import type { UnidadeRegistravel } from "@/lib/planilha/parseTreino";
import {
  duracaoPrescrita,
  ehContinuo,
  ehIsometria,
  metricaServidorParaOpcao,
  opcaoParaMetricaServidor,
  sugerirMetricas,
  type OpcaoMetrica,
} from "@/lib/planilha/sugerirMetrica";
import {
  detectarDescanso,
  detectarNumeroSeries,
  detectarReps,
  distanciaDoTiro,
  formatarNumero,
  novoRecorde,
  rotuloOpcao,
  textoDoRegistro,
  textoValorRegistro,
  unidadeOpcao,
  valorParaServidor,
  type RegistroExercicio,
} from "@/lib/treino/registros";
import { salvarEsforcoSerie } from "@/lib/actions/detalhes";
import { idDoExercicio } from "@/lib/treino/ativo";
import { ROTULO_EQUIPAMENTO, identificarExercicio, type Equipamento } from "@/lib/treino/catalogo";
import { mostrador, segundosParaGravar } from "@/lib/treino/descanso";
import type { DetalheExercicio } from "@/lib/treino/detalhes";
import { gravarGuardado, useGuardado } from "@/lib/treino/guardado";
import { descreverAnilhas, estimar1RM, montarBarra } from "@/lib/treino/rm";
import { BarraAnilhas } from "@/components/ferramentas/BarraAnilhas";
import { formatarMinutos, formatarTempo } from "@/lib/tempo";
import { avaliarCargaPrescrita, repsAlvo, sugerirCarga, type EntradaRecente } from "@/lib/treino/sugestao";
import { CampoContinuo } from "./CampoContinuo";
import { CronometroFormato } from "./CronometroFormato";
import { formatoDoTexto } from "@/lib/treino/formatos";
import { Aquecimento, EsforcoSerie, MotivoAjuste, Observacao, TrocarExercicio } from "./PaineisExercicio";
import { ProgressoDaCarga } from "./ProgressoDaCarga";
import { TirosPorFora } from "./TirosPorFora";

type Status = "idle" | "salvando" | "salvo" | "erro";

const DESCANSO_PADRAO = 90;
const BARRAS = [20, 15, 10];

function Check({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" fill="none" className={className} aria-hidden>
      <path d="M2.5 6.2l2.2 2.2 4.8-4.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Relogio({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden>
      <circle cx="12" cy="13.5" r="7.5" />
      <path d="M12 9.5v4M9.5 3h5" strokeLinecap="round" />
    </svg>
  );
}

// Fora do componente de propósito: ler o relógio dentro dele confunde o
// verificador de código, que acha que é durante o desenho da tela.
function agoraMs(): number {
  return Date.now();
}

// Cronômetro aberto num tiro, prancha ou corrida: guardado no aparelho, pra
// trocar de aba ou bloquear a tela sem perder a contagem.
type CronoAberto = { serie: number; inicio: number };
function arrumarCrono(v: unknown): CronoAberto | null {
  const c = v as CronoAberto | null;
  return c && typeof c.inicio === "number" && Date.now() - c.inicio < 4 * 3_600_000 ? { serie: c.serie, inicio: c.inicio } : null;
}

const BOTAO_ACAO =
  "flex min-h-[44px] items-center rounded-full bg-white px-4 text-xs font-semibold text-ink ring-1 ring-ash transition-colors hover:bg-ash/50";

function kgTexto(kg: number): string {
  return String(Math.round(kg * 100) / 100).replace(".", ",");
}

function repsDoTexto(texto: string | undefined): number | null {
  const n = Number((texto ?? "").trim());
  return Number.isInteger(n) && n >= 1 && n <= 200 ? n : null;
}

// Um exercício do treino com seus campos de registro. A instrução da
// planilha (séries, reps, descanso) fica junto do campo onde o atleta lança
// a carga — sem precisar rolar pra outra lista.
export function ExercicioCard({
  planoId,
  sessionKey,
  ordem,
  unidade,
  detalhe,
  geral,
  data,
  salvos,
  anterior,
  recorde,
  recentes,
  leve = false,
  hrefHistorico,
  onRegistro,
  onSerieFeita,
  obterDescanso,
  onComecarSerie,
  anotacao,
  onAnotacao,
  depois = false,
  modoTiros,
  onModoTiros,
}: {
  planoId: string;
  sessionKey: string;
  ordem: number;
  unidade: UnidadeRegistravel;
  detalhe: string[];
  geral: boolean;
  data: string;
  salvos: Record<number, RegistroExercicio>;
  // O que foi registrado nesse mesmo exercício na semana anterior.
  anterior?: Record<number, RegistroExercicio>;
  // Maior carga que o atleta tinha nesse exercício ANTES desta sessão (em
  // qualquer plano). O que foi lançado hoje não entra.
  recorde?: number;
  // Treinos anteriores desse exercício (qualquer plano), do mais antigo pro
  // mais recente — base da carga sugerida.
  recentes?: EntradaRecente[];
  // Semana leve (pela planilha ou por esforço alto no último treino).
  leve?: boolean;
  hrefHistorico?: string;
  onRegistro: (serie: number, registro: RegistroExercicio | null) => void;
  // Série gravada pela primeira vez: abre o cronômetro de intervalo com o
  // descanso da planilha como referência.
  // ultima: era a última série do exercício (a pausa é entre exercícios).
  onSerieFeita: (descansoSeg: number, titulo: string, ultima: boolean) => void;
  // Descanso medido pelo cronômetro (segundos) pra gravar junto com a série
  // nova. Quem chama "consome" o valor.
  obterDescanso?: () => number | null;
  // O atleta começou uma série/tiro (cronômetro do tiro): encerra o descanso.
  onComecarSerie?: () => void;
  // Observação, troca, aquecimento e ajuste de séries. Sem isso (registro
  // geral antigo), os botões não aparecem. Devolve um aviso, se houver.
  anotacao?: DetalheExercicio;
  onAnotacao?: (novo: DetalheExercicio) => Promise<string>;
  // Treino registrado depois de feito: nada de pausa nem de intervalo medido.
  depois?: boolean;
  // Tiros cronometrados aqui ou por fora do app (undefined = ainda não disse).
  modoTiros?: "app" | "fora";
  onModoTiros?: (modo: "app" | "fora") => void;
}) {
  const sugestao = useMemo(() => sugerirMetricas(unidade.rotulo, unidade.detalhe), [unidade]);

  // A métrica de uma série já salva tem prioridade sobre a sugestão
  // automática (a planilha pode ter mudado depois do registro).
  const metricaJaSalva = Object.values(salvos)[0]?.metrica;
  const opcaoSalva = metricaJaSalva ? metricaServidorParaOpcao(metricaJaSalva, sugestao) : undefined;
  const opcoes = useMemo(
    () => (opcaoSalva && !sugestao.opcoes.includes(opcaoSalva) ? [opcaoSalva, ...sugestao.opcoes] : sugestao.opcoes),
    [sugestao, opcaoSalva],
  );

  const [opcao, setOpcao] = useState<OpcaoMetrica>(opcaoSalva ?? sugestao.opcoes[0]);
  const ehCarga = opcao === "kg";
  const ehCorporal = opcao === "corporal";
  const ehTiro = opcao === "tempo_seg";
  const ehTempo = ehTiro || opcao === "tempo_min";
  // Prancha e afins usam o mesmo campo de tempo dos tiros, mas são séries.
  const ehIso = ehTiro && ehIsometria(unidade.rotulo);
  // Trote, caminhada, corrida: tempo e distância juntos.
  const ehCorrida =
    !geral &&
    ehContinuo(unidade.rotulo, unidade.detalhe) &&
    Object.values(salvos).every((r) => r.metrica === "tempo" || r.metrica === "distancia");
  // Carga, peso corporal e tiros são registrados um a um (série ou tiro).
  const porSerie = ehCarga || ehCorporal || ehTiro;
  // Botões − e + só fazem sentido pra carga e repetições.
  const comPassos = ehCarga || ehCorporal;
  const nomeSerie = ehTiro && !ehIso ? "Tiro" : "Série";
  const letraSerie = ehTiro && !ehIso ? "T" : "S";

  const seriesSalvas = Object.keys(salvos).map(Number).filter((n) => n > 0);
  const seriesDaPlanilha = Math.max(1, detectarNumeroSeries(unidade.detalhe || unidade.rotulo));
  const [numeroSeries, setNumeroSeries] = useState(() =>
    Math.max(seriesSalvas.length ? Math.max(...seriesSalvas) : 0, anotacao?.series ?? seriesDaPlanilha),
  );
  const series = porSerie && !ehCorrida ? Array.from({ length: numeroSeries }, (_, i) => i + 1) : [1];

  const [textos, setTextos] = useState<Record<number, string>>(() => {
    const inicial: Record<number, string> = {};
    for (const [serie, registro] of Object.entries(salvos)) {
      inicial[Number(serie)] = textoDoRegistro(registro, opcaoSalva ?? sugestao.opcoes[0]);
    }
    return inicial;
  });
  const [reps, setReps] = useState<Record<number, string>>(() => {
    const inicial: Record<number, string> = {};
    for (const [serie, registro] of Object.entries(salvos)) {
      if (registro.reps) inicial[Number(serie)] = String(registro.reps);
    }
    return inicial;
  });
  const [status, setStatus] = useState<Record<number, Status>>({});
  const [erro, setErro] = useState("");
  const [copiando, setCopiando] = useState(false);
  const [verAnilhas, setVerAnilhas] = useState(false);
  const [barra, setBarra] = useState(20);
  const chaveCrono = `crono:${planoId}:${sessionKey}:${unidade.itemIndex}`;
  const crono = useGuardado<CronoAberto | null>(chaveCrono, null, arrumarCrono);
  const [agora, setAgora] = useState(0);
  const msCrono = crono ? Math.max(0, agora - crono.inicio) : 0;
  const [painel, setPainel] = useState<"tirar" | "colocar" | "trocar" | "aquecimento" | "nota" | null>(null);
  const [avisoAnotacao, setAvisoAnotacao] = useState("");
  // Série recém-gravada: pergunta o esforço e mostra a progressão dela.
  const [perguntandoEsforco, setPerguntandoEsforco] = useState<number | null>(null);
  const [ultimaGravada, setUltimaGravada] = useState<number | null>(null);
  // Tiros cronometrados aqui: ao parar o cronômetro, a pausa começa sozinha.
  // Tiro digitado à mão não abre a pausa (tem o botão "Iniciar pausa").
  const cronometrados = useRef<Set<number>>(new Set());
  // Exercício que já chega completo abre recolhido: menos rolagem até o que
  // falta (ex.: os tiros depois da academia).
  const [recolhido, setRecolhido] = useState(() => {
    const n = Object.keys(salvos).map(Number).filter((x) => x > 0).length;
    if (ehCorrida) return n > 0;
    return !geral && n > 0 && n >= (anotacao?.series ?? seriesDaPlanilha);
  });

  // Exercício ambíguo (aquecimento, educativo...) começa recolhido pra não
  // poluir a tela; os de carga ou tiro, e os que já têm registro, abertos.
  const [aberto, setAberto] = useState(
    seriesSalvas.length > 0 || geral || (!unidade.preparo && (sugestao.opcoes.length <= 3 || crono !== null)),
  );

  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const ultimoSalvo = useRef<Record<number, string>>(
    Object.fromEntries(
      Object.entries(textos).map(([serie, texto]) => [serie, `${opcao}|${texto}|${reps[Number(serie)] ?? ""}`]),
    ),
  );
  const idBase = useId();

  useEffect(() => {
    const pendentes = timers.current;
    return () => Object.values(pendentes).forEach(clearTimeout);
  }, []);

  // Cronômetro de tiro: enquanto roda, atualiza o mostrador.
  useEffect(() => {
    if (!crono) return;
    const id = setInterval(() => setAgora(agoraMs()), 47);
    return () => clearInterval(id);
  }, [crono]);

  const sugestaoCarga = useMemo(
    () =>
      recentes && recentes.length > 0
        ? sugerirCarga({ recentes, rotulo: unidade.rotulo, detalhe: unidade.detalhe, leve })
        : null,
    [recentes, unidade, leve],
  );

  // Carga escrita na planilha: que % do 1RM estimado ela é, e se fica acima
  // ou abaixo do esperado pras repetições prescritas.
  const avaliacaoCarga = useMemo(
    () =>
      recentes && recentes.length > 0
        ? avaliarCargaPrescrita({ recentes, rotulo: unidade.rotulo, detalhe: unidade.detalhe })
        : null,
    [recentes, unidade],
  );

  // Tiros descansam mais por padrão (3 min) quando a planilha não diz.
  const descanso = detectarDescanso(unidade.detalhe || unidade.rotulo) ?? (ehTiro && !ehIso ? 180 : DESCANSO_PADRAO);
  const distancia = distanciaDoTiro(`${unidade.rotulo} ${unidade.detalhe ?? ""}`);
  const temposAnteriores = Object.entries(anterior ?? {})
    .filter(([, r]) => r.metrica === "tempo")
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([, r]) => r.valor * 60);
  const temposHoje = series.filter((x) => salvos[x]?.metrica === "tempo").map((x) => salvos[x].valor * 60);
  const mediaDe = (lista: number[]) => (lista.length ? lista.reduce((t, v) => t + v, 0) / lista.length : 0);
  const repsPrescritas = detectarReps(unidade.detalhe);
  const repsAnteriores = Object.entries(anterior ?? {})
    .filter(([, r]) => r.metrica === "corporal")
    .sort(([a], [b]) => Number(a) - Number(b));
  const cargasAnteriores = Object.entries(anterior ?? {})
    .filter(([, r]) => r.metrica === "kg")
    .sort(([a], [b]) => Number(a) - Number(b));
  const feitas = series.filter((s) => salvos[s]).length;
  const completo = ehCorrida ? seriesSalvas.length > 0 : feitas === series.length;
  // Recorde do dia: sai das séries salvas agora, então corrigir uma carga
  // digitada errada (71 em vez de 70) também tira o aviso.
  const recordeBatido = novoRecorde(salvos, recorde);

  const melhor1RM = Object.values(salvos)
    .filter((r) => r.metrica === "kg" && r.reps)
    .reduce((max, r) => Math.max(max, estimar1RM(r.valor, r.reps ?? 0, unidade.rotulo)), 0);
  const cargasMontaveis = series
    .map((s) => ({ serie: s, kg: numero(textos[s] ?? "") }))
    .filter((c): c is { serie: number; kg: number } => c.kg !== null && c.kg > 0);

  function marcar(serie: number, novo: Status) {
    setStatus((atual) => ({ ...atual, [serie]: novo }));
  }

  async function remover(serie: number) {
    marcar(serie, "salvando");
    const r = await removerExercicio(planoId, sessionKey, unidade.itemIndex, serie);
    if ("erro" in r) {
      marcar(serie, "erro");
      setErro(r.erro);
      return;
    }
    delete ultimoSalvo.current[serie];
    setTextos((atual) => ({ ...atual, [serie]: "" }));
    setReps((atual) => ({ ...atual, [serie]: "" }));
    marcar(serie, "idle");
    onRegistro(serie, null);
  }

  // Devolve o erro, se não salvou. intervaloDigitado: só nos tiros por fora.
  async function salvar(
    serie: number,
    texto: string,
    opcaoUsada: OpcaoMetrica = opcao,
    repsTexto = reps[serie] ?? "",
    intervaloDigitado?: number | null,
  ): Promise<string | null> {
    clearTimeout(timers.current[serie]);
    const bruto = texto.trim();
    if (!bruto) {
      if (salvos[serie]) await remover(serie);
      return null;
    }
    const assinatura = `${opcaoUsada}|${bruto}|${repsTexto.trim()}`;
    if (ultimoSalvo.current[serie] === assinatura && !intervaloDigitado) return null;

    setErro("");
    marcar(serie, "salvando");
    const metrica = opcaoParaMetricaServidor(opcaoUsada);
    const paraServidor = valorParaServidor(bruto, opcaoUsada);
    // undefined = não mexe nas reps; null = apaga as que estavam salvas.
    const nReps = repsDoTexto(repsTexto);
    const repsParaServidor =
      opcaoUsada !== "kg" ? undefined : nReps !== null ? nReps : salvos[serie]?.reps ? null : undefined;

    // Descanso medido só vale na primeira gravação da série.
    const descansoMedido =
      !depois && !salvos[serie] && !ultimoSalvo.current[serie] ? (obterDescanso?.() ?? null) : null;
    // Registro feito depois do treino, ou de uma atividade longa (mobilidade):
    // o tempo desde o último registro não é intervalo.
    const intervalo = intervaloDigitado !== undefined ? intervaloDigitado : depois || opcaoUsada === "tempo_min" ? null : undefined;

    const r = await registrarExercicio(
      planoId,
      sessionKey,
      unidade.itemIndex,
      serie,
      metrica,
      paraServidor,
      data,
      repsParaServidor,
      descansoMedido,
      intervalo,
    );

    if ("erro" in r) {
      marcar(serie, "erro");
      setErro(r.erro);
      return r.erro;
    }

    const jaExistia = !!salvos[serie];
    const valor = metrica === "pace" ? paceParaMinutos(bruto) : numero(paraServidor);
    ultimoSalvo.current[serie] = assinatura;
    // Tempo digitado como "3:28" ou "208" volta escrito do jeito padrão (3'28'').
    if (metrica === "tempo" && valor !== null) {
      const padrao = formatarMinutos(valor);
      ultimoSalvo.current[serie] = `${opcaoUsada}|${padrao}|${repsTexto.trim()}`;
      setTextos((t) => (t[serie] === texto ? { ...t, [serie]: padrao } : t));
    }
    // "80,0" e "80.00" viram "80".
    if ((metrica === "kg" || metrica === "distancia") && valor !== null) {
      const enxuto = kgTexto(valor);
      ultimoSalvo.current[serie] = `${opcaoUsada}|${enxuto}|${repsTexto.trim()}`;
      setTextos((t) => (t[serie] === texto ? { ...t, [serie]: enxuto } : t));
    }
    marcar(serie, "salvo");
    setUltimaGravada(serie);
    if (!jaExistia && !depois && (metrica === "kg" || metrica === "corporal" || opcaoUsada === "tempo_seg")) {
      setPerguntandoEsforco(serie);
    }
    if (valor !== null) {
      // O intervalo é do momento em que a série foi gravada pela 1ª vez:
      // corrigir a carga depois mantém o que já estava.
      const intervalo = r.descanso ?? salvos[serie]?.descanso;
      onRegistro(serie, {
        ...(salvos[serie]?.esforco ? { esforco: salvos[serie].esforco } : {}),
        metrica,
        valor,
        data,
        ...(nReps && opcaoUsada === "kg" ? { reps: nReps } : {}),
        ...(intervalo ? { descanso: intervalo } : {}),
      });
    }
    const cronometrado = cronometrados.current.delete(serie);
    // Tiro digitado à mão não abre a pausa (não dá pra saber quando acabou).
    const abrePausa =
      opcaoUsada === "kg" || opcaoUsada === "corporal" || (opcaoUsada === "tempo_seg" && (cronometrado || ehIso));
    if (!jaExistia && !depois && abrePausa) {
      const ultima = series.every((s) => s === serie || !!salvos[s] || !!ultimoSalvo.current[s]);
      onSerieFeita(descanso, ultima ? "Pausa entre exercícios" : `Descanso, ${unidade.rotulo}`, ultima);
    }
    return null;
  }

  // Salva sozinho ~1s depois da última tecla: fechar o app no meio do treino
  // sem "sair" do campo não pode perder o que foi digitado.
  function digitar(serie: number, texto: string, espera = 1000) {
    setTextos((atual) => ({ ...atual, [serie]: texto }));
    if (status[serie] && status[serie] !== "idle") marcar(serie, "idle");
    clearTimeout(timers.current[serie]);
    timers.current[serie] = setTimeout(() => salvar(serie, texto), espera);
  }

  function digitarReps(serie: number, texto: string) {
    const limpo = texto.replace(/\D/g, "").slice(0, 3);
    setReps((atual) => ({ ...atual, [serie]: limpo }));
    if (status[serie] && status[serie] !== "idle") marcar(serie, "idle");
    clearTimeout(timers.current[serie]);
    const carga = textos[serie]?.trim();
    if (carga) timers.current[serie] = setTimeout(() => salvar(serie, carga, opcao, limpo), 1000);
  }

  // Sugestão de carga pra série ainda vazia: a da semana passada ou, na
  // falta, a da série de cima.
  function sugestaoDaSerie(serie: number): string {
    const base = sugestaoBase(serie);
    if (!ehCarga) return base;
    // Já fez uma série mais pesada hoje: as próximas acompanham.
    const feitasAntes = series.filter((s) => s < serie).map((s) => numero(textos[s]?.trim() || "0") ?? 0);
    const maior = Math.max(0, ...feitasAntes);
    return maior > (numero(base || "0") ?? 0) ? kgTexto(maior) : base;
  }

  function sugestaoBase(serie: number): string {
    // Prancha e mobilidade: o tempo que a planilha pede.
    if (ehIso || opcao === "tempo_min") {
      const seg = duracaoPrescrita(unidade.detalhe || unidade.rotulo);
      return seg ? formatarTempo(seg) : "";
    }
    if (ehCorporal) {
      // Peso corporal: uma repetição a mais que na semana passada (ou ~20%
      // a menos numa semana leve).
      const passada = anterior?.[serie];
      if (passada?.metrica === "corporal") {
        return String(leve ? Math.max(1, Math.round(passada.valor * 0.8)) : Math.round(passada.valor) + 1);
      }
      for (let s = serie - 1; s >= 1; s--) {
        if (textos[s]?.trim()) return textos[s].trim();
      }
      // Sem histórico: as repetições que a planilha pede.
      const prescritas = repsAlvo(unidade.detalhe || unidade.rotulo);
      return prescritas ? String(prescritas) : "";
    }
    if (!ehCarga) return "";
    if (sugestaoCarga) {
      const lista = sugestaoCarga.porSerie;
      return kgTexto(lista[serie - 1] ?? lista[lista.length - 1]);
    }
    const passada = anterior?.[serie];
    if (passada?.metrica === "kg") return String(passada.valor).replace(".", ",");
    for (let s = serie - 1; s >= 1; s--) {
      if (textos[s]?.trim()) return textos[s].trim();
    }
    // Série a mais do que na semana passada: parte da última carga de lá.
    const ultima = cargasAnteriores[cargasAnteriores.length - 1]?.[1];
    return ultima ? String(ultima.valor).replace(".", ",") : "";
  }

  function passo(serie: number, delta: number) {
    const base = numero(textos[serie] ?? "") ?? numero(sugestaoDaSerie(serie)) ?? 0;
    const partida = textos[serie]?.trim() ? base + delta : base || Math.max(0, delta);
    const novo = Math.max(0, Math.round(partida * 100) / 100);
    digitar(serie, String(novo).replace(".", ","), 700);
  }

  function confirmar(serie: number) {
    const atual = textos[serie]?.trim();
    const texto = atual || sugestaoDaSerie(serie);
    if (!texto) {
      document.getElementById(`${idBase}-${serie}`)?.focus();
      return;
    }
    if (!atual) setTextos((t) => ({ ...t, [serie]: texto }));
    void salvar(serie, texto);
  }

  async function repetirSemanaPassada() {
    setCopiando(true);
    if (cargasAnteriores.length > numeroSeries) setNumeroSeries(cargasAnteriores.length);
    for (const [chave, registro] of cargasAnteriores) {
      const serie = Number(chave);
      const texto = String(registro.valor).replace(".", ",");
      const repsTexto = registro.reps ? String(registro.reps) : "";
      setTextos((t) => ({ ...t, [serie]: texto }));
      if (repsTexto) setReps((r) => ({ ...r, [serie]: repsTexto }));
      // Um por vez: salvar em paralelo embaralha a soma do volume do dia.
      await salvar(serie, texto, "kg", repsTexto);
    }
    setCopiando(false);
  }

  async function anotar(muda: Partial<DetalheExercicio>) {
    if (!anotacao || !onAnotacao) return;
    setAvisoAnotacao(await onAnotacao({ ...anotacao, ...muda }));
  }

  // Tirar ou colocar série, sempre com o motivo.
  async function ajustarSeries(acao: "tirar" | "colocar", motivo: string) {
    setPainel(null);
    const novo = acao === "tirar" ? Math.max(1, numeroSeries - 1) : Math.min(20, numeroSeries + 1);
    if (acao === "tirar" && salvos[numeroSeries]) await remover(numeroSeries);
    setNumeroSeries(novo);
    await anotar({
      series: novo === seriesDaPlanilha ? null : novo,
      ajustes: [
        ...(anotacao?.ajustes ?? []),
        { acao, serie: acao === "tirar" ? numeroSeries : novo, motivo, em: new Date().toISOString() },
      ],
    });
  }

  async function marcarEsforco(serie: number, valor: number | null) {
    setPerguntandoEsforco(null);
    const r = await salvarEsforcoSerie(planoId, sessionKey, unidade.itemIndex, serie, valor);
    if ("erro" in r) {
      setErro(r.erro);
      return;
    }
    const { esforco: _antes, ...resto } = salvos[serie];
    void _antes;
    onRegistro(serie, valor ? { ...resto, esforco: valor } : resto);
  }

  // Treino já feito: grava de uma vez as séries vazias com o que estava
  // previsto (carga sugerida e repetições da planilha).
  async function registrarComoPrevisto() {
    setCopiando(true);
    const repsPedidas = repsAlvo(unidade.detalhe || unidade.rotulo);
    for (const serie of series) {
      if (salvos[serie]) continue;
      const texto = textos[serie]?.trim() || sugestaoDaSerie(serie);
      if (!texto) {
        setErro("Sem carga anterior pra usar: digite a primeira série.");
        break;
      }
      const repsTexto = reps[serie]?.trim() || (ehCarga && repsPedidas ? String(repsPedidas) : "");
      setTextos((t) => ({ ...t, [serie]: texto }));
      if (ehCarga) setReps((r) => ({ ...r, [serie]: repsTexto }));
      if (await salvar(serie, texto, opcao, repsTexto)) break;
    }
    setCopiando(false);
  }

  function trocarOpcao(nova: OpcaoMetrica) {
    setOpcao(nova);
    gravarGuardado(chaveCrono, null);
    setTextos((atual) => {
      const convertido: Record<number, string> = {};
      for (const serie of Object.keys(atual)) {
        const registro = salvos[Number(serie)];
        convertido[Number(serie)] = registro ? textoDoRegistro(registro, nova) : "";
      }
      return convertido;
    });
  }

  // Cronômetro de tiro: um toque inicia, outro para e já grava o tempo
  // naquele tiro. Um tiro de cada vez.
  function cronometrar(serie: number): number | null {
    if (!crono) {
      const inicio = agoraMs();
      setAgora(inicio);
      gravarGuardado<CronoAberto>(chaveCrono, { serie, inicio });
      onComecarSerie?.();
      return null;
    }
    if (crono.serie !== serie) return null;
    gravarGuardado(chaveCrono, null);
    return Math.max(0.01, segundosParaGravar(agoraMs() - crono.inicio));
  }

  function alternarCrono(serie: number) {
    const segundos = cronometrar(serie);
    if (segundos === null) return;
    cronometrados.current.add(serie);
    const texto = formatarTempo(segundos, segundos < 600 ? 2 : 0);
    setTextos((t) => ({ ...t, [serie]: texto }));
    void salvar(serie, texto);
  }

  const ehPista = ehTiro && !ehIso;
  // Antes dos tiros: cronometra aqui ou marca por fora e registra depois?
  const tiros = modoTiros ?? (depois ? "fora" : feitas > 0 || !onModoTiros ? "app" : undefined);
  const equipamento: Equipamento | null =
    unidade.original && anotacao?.substituto?.tipo && anotacao.substituto.tipo in ROTULO_EQUIPAMENTO
      ? (anotacao.substituto.tipo as Equipamento)
      : identificarExercicio(unidade.rotulo).equipamento;
  const formato = formatoDoTexto(`${unidade.rotulo} ${unidade.detalhe ?? ""}`);

  const chips = detalhe
    .flatMap((linha) => linha.split(/\||,\s+/))
    .map((c) => c.trim())
    .filter(Boolean);

  if (!aberto) {
    return (
      <li
        id={idDoExercicio(sessionKey, unidade.itemIndex)}
        className="flex scroll-mt-32 items-center gap-3 rounded-xl border border-ash bg-white/60 py-2 pr-2 pl-4"
      >
        <span className="min-w-0 flex-1 text-sm leading-snug break-words text-ink/85">
          <span className="font-semibold">{unidade.rotulo}</span>
          {chips.length > 0 && <span className="text-cinza"> {chips.join(", ")}</span>}
        </span>
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="min-h-[48px] shrink-0 rounded-full bg-white px-4 text-xs font-semibold text-ink ring-1 ring-ash transition-colors hover:bg-ash/60"
        >
          Registrar
        </button>
      </li>
    );
  }

  if (recolhido && completo) {
    return (
      <li
        id={idDoExercicio(sessionKey, unidade.itemIndex)}
        className="flex scroll-mt-32 items-center gap-3 rounded-xl border border-ok/40 bg-white py-2 pr-2 pl-4"
      >
        <span
          aria-hidden
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ok text-[11px] font-bold text-white"
        >
          ✓
        </span>
        <span className="flex min-w-0 flex-1 flex-col text-sm leading-snug break-words text-ink">
          <span className="font-semibold">{unidade.rotulo}</span>
          <span className="tabular-data flex flex-wrap gap-x-3 text-xs text-cinza">
            <span>
              {ehCorrida
                ? Object.values(salvos).map((r) => textoValorRegistro(r)).join(" em ").replace(/^(.*) em (.* km)$/, "$2 em $1")
                : porSerie
                  ? `${feitas}/${series.length} ${ehPista ? "tiros" : "séries"}`
                  : Object.values(salvos).map((r) => textoValorRegistro(r)).join(", ")}
            </span>
            {melhor1RM > 0 && <span>1RM estimado {formatarNumero(melhor1RM)} kg</span>}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setRecolhido(false)}
          className="min-h-[44px] shrink-0 rounded-full px-3 text-xs font-semibold text-cinza transition-colors hover:bg-ash/60 hover:text-ink"
        >
          Abrir
        </button>
      </li>
    );
  }

  return (
    <li
      id={idDoExercicio(sessionKey, unidade.itemIndex)}
      className={`relative scroll-mt-32 overflow-hidden rounded-2xl border bg-white transition-colors ${
        completo ? "border-ok/40" : "border-ash"
      }`}
    >
      <span
        aria-hidden
        className={`absolute inset-y-0 left-0 w-1 transition-colors ${completo ? "bg-ok" : feitas > 0 ? "bg-tartan" : "bg-transparent"}`}
      />

      <div className="flex items-start gap-3 px-4 pt-4 pb-3 sm:px-5">
        <span className="font-display w-8 shrink-0 text-3xl leading-none font-extrabold text-ink/15 tabular-nums">
          {String(ordem).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="font-display text-xl leading-tight font-bold break-words text-ink">
            {hrefHistorico ? (
              <Link href={hrefHistorico} className="underline-offset-4 hover:underline" title="Ver histórico desse exercício">
                {unidade.rotulo}
              </Link>
            ) : (
              unidade.rotulo
            )}
          </h4>
          {(equipamento || unidade.original) && (
            <p className="mt-1 text-xs text-cinza">
              {equipamento && <span className="font-semibold text-ink/75">{ROTULO_EQUIPAMENTO[equipamento]}</span>}
              {unidade.original && <span>{equipamento ? ", no" : "No"} lugar de {unidade.original}</span>}
            </p>
          )}
          {chips.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {chips.map((chip, i) => (
                <li
                  key={i}
                  className={`tabular-data rounded-md px-2 py-1 text-xs leading-tight ${
                    i === 0 ? "bg-pista text-white" : "bg-bone text-ink/70"
                  }`}
                >
                  {chip}
                </li>
              ))}
            </ul>
          )}
          {recordeBatido !== null ? (
            <p className="animate-carimbo rotulo mt-2 inline-flex items-center gap-1.5 rounded-md bg-sinal px-2 py-1 text-ink">
              ★ Novo recorde: {formatarNumero(recordeBatido)} kg
            </p>
          ) : recorde && ehCarga ? (
            <p className="mt-2 text-xs text-cinza">
              Seu recorde: <span className="font-semibold text-ink tabular-nums">{formatarNumero(recorde)} kg</span>
            </p>
          ) : null}
        </div>
        <span
          className={`tabular-data mt-0.5 flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium ${
            completo ? "bg-ok text-white" : "bg-bone text-cinza"
          }`}
        >
          {completo ? <Check className="h-3 w-3" /> : null}
          {porSerie && !ehCorrida ? `${feitas}/${series.length}` : completo ? "Feito" : "—"}
        </span>
      </div>

      <div className="flex flex-col gap-2 border-t border-ash/70 bg-bone/40 px-4 py-3 sm:px-5">
        {painel === "trocar" && (
          <TrocarExercicio
            daPlanilha={unidade.original ?? unidade.rotulo}
            trocado={!!unidade.original}
            temSeries={seriesSalvas.length > 0}
            onFechar={() => setPainel(null)}
            onTrocar={(troca) => {
              setPainel(null);
              void anotar({ substituto: troca });
            }}
          />
        )}

        {formato && <CronometroFormato inicial={formato} />}

        {opcoes.length > 1 && !ehCorrida && (
          <div role="radiogroup" aria-label="O que registrar" className="sem-barra -mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
            {opcoes.map((o) => (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={opcao === o}
                onClick={() => trocarOpcao(o)}
                className={`min-h-[44px] shrink-0 rounded-full px-4 text-xs font-semibold transition-colors ${
                  opcao === o ? "bg-pista text-white" : "bg-white text-cinza ring-1 ring-ash hover:text-ink"
                }`}
              >
                {rotuloOpcao(o)}
              </button>
            ))}
          </div>
        )}

        {ehCarga && cargasAnteriores.length > 0 && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 ring-1 ring-ash">
            <p className="min-w-0 text-xs text-cinza">
              <span className="rotulo mr-2 text-[10px] text-ink/50">Semana passada</span>
              <span className="tabular-data text-ink">
                {cargasAnteriores.map(([, r]) => `${formatarNumero(r.valor)}${r.reps ? `×${r.reps}` : ""}`).join(", ")} kg
              </span>
            </p>
            {feitas === 0 && (
              <button
                type="button"
                onClick={repetirSemanaPassada}
                disabled={copiando}
                className="min-h-[36px] shrink-0 rounded-full bg-pista px-3 text-xs font-semibold text-white transition-colors hover:bg-pista-3 disabled:opacity-50"
              >
                {copiando ? "Copiando…" : "Repetir"}
              </button>
            )}
          </div>
        )}

        {ehCarga && sugestaoCarga && feitas < series.length && (
          <div className="flex flex-col gap-1 rounded-xl bg-pista px-3 py-2.5 text-white">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className={`rotulo text-[10px] ${sugestaoCarga.leve ? "text-sinal" : "text-tartan"}`}>
                {sugestaoCarga.leve ? "Sugerido, semana leve" : "Sugerido hoje"}
              </span>
              <span className="font-display text-xl leading-none font-extrabold tabular-nums">
                {sugestaoCarga.porSerie.every((v) => v === sugestaoCarga.porSerie[0])
                  ? `${kgTexto(sugestaoCarga.topo)} kg`
                  : `${sugestaoCarga.porSerie.map(kgTexto).join(" / ")} kg`}
                {repsPrescritas ? <span className="text-sm text-white/80"> × {repsPrescritas}</span> : null}
              </span>
            </div>
            <p className="tabular-data text-[11px] leading-snug text-white/80">
              {sugestaoCarga.base === "rm" && sugestaoCarga.rm && sugestaoCarga.percentual
                ? `${Math.round(sugestaoCarga.percentual * 100)}% do 1RM estimado (${formatarNumero(sugestaoCarga.rm)} kg)`
                : `a partir da última carga (${formatarNumero(sugestaoCarga.ultimaTopo)} kg)`}
              {sugestaoCarga.ajuste > 0
                ? ", +2,5% de progressão"
                : sugestaoCarga.ajuste < 0
                  ? ", −10% de alívio"
                  : ", percentual da planilha"}
              . Já está nos campos: toque no ✓ pra usar.
            </p>
          </div>
        )}

        {ehCarga && avaliacaoCarga && (
          <p
            className={`rounded-xl px-3 py-2 text-xs ring-1 ${
              avaliacaoCarga.diferenca === null || Math.abs(avaliacaoCarga.diferenca) < 3
                ? "bg-white text-ink ring-ash"
                : avaliacaoCarga.diferenca > 0
                  ? "bg-erro/10 text-ink ring-erro/30"
                  : "bg-sinal/25 text-ink ring-sinal/50"
            }`}
          >
            <span className="rotulo mr-2 text-[10px] text-ink/60">Carga da planilha</span>
            <span className="tabular-data">
              {kgTexto(avaliacaoCarga.kg)} kg = {Math.round(avaliacaoCarga.percentualReal * 100)}% do seu 1RM estimado
            </span>
            {avaliacaoCarga.diferenca !== null && avaliacaoCarga.percentualEsperado !== null && (
              <span>
                {", "}
                {Math.abs(avaliacaoCarga.diferenca) < 3
                  ? `dentro do esperado (~${Math.round(avaliacaoCarga.percentualEsperado * 100)}%)`
                  : `${Math.round(Math.abs(avaliacaoCarga.diferenca))} pontos ${
                      avaliacaoCarga.diferenca > 0 ? "acima" : "abaixo"
                    } do esperado (~${Math.round(avaliacaoCarga.percentualEsperado * 100)}% para ${repsPrescritas || "as reps"} reps)`}
              </span>
            )}
          </p>
        )}

        {ehCorporal && repsAnteriores.length > 0 && feitas === 0 && (
          <p className="rounded-xl bg-white px-3 py-2 text-xs text-cinza ring-1 ring-ash">
            <span className="rotulo mr-2 text-[10px] text-ink/50">Semana passada</span>
            <span className="tabular-data text-ink">{repsAnteriores.map(([, r]) => r.valor).join(", ")} reps</span>
            <span>; {leve ? "semana leve: um pouco menos" : "meta de hoje: +1 rep por série"}</span>
          </p>
        )}

        {ehPista && temposAnteriores.length > 0 && feitas === 0 && (
          <p className="rounded-xl bg-white px-3 py-2 text-xs text-cinza ring-1 ring-ash">
            <span className="rotulo mr-2 text-[10px] text-ink/50">Semana passada</span>
            <span className="tabular-data text-ink">{temposAnteriores.map((t) => formatarTempo(t)).join("; ")}</span>
            <span>; média {formatarTempo(mediaDe(temposAnteriores))}</span>
          </p>
        )}

        {depois && !completo && comPassos && (
          <button
            type="button"
            onClick={registrarComoPrevisto}
            disabled={copiando}
            className="min-h-[48px] rounded-xl bg-pista px-4 text-sm font-semibold text-white transition-colors hover:bg-pista-2 disabled:opacity-50"
          >
            {copiando ? "Gravando…" : "Fiz como previsto, gravar tudo"}
          </button>
        )}

        {ehCorrida && (
          <CampoContinuo
            planoId={planoId}
            sessionKey={sessionKey}
            itemIndex={unidade.itemIndex}
            prescricao={unidade.detalhe || unidade.rotulo}
            salvos={salvos}
            data={data}
            cronometrando={crono ? mostrador(msCrono) : null}
            onCronometro={() => cronometrar(1)}
            onRegistro={onRegistro}
          />
        )}

        {ehPista && tiros === undefined && !crono && (
          <div className="flex flex-col gap-3 rounded-xl bg-white p-4 text-sm ring-1 ring-ash">
            <p className="font-semibold text-ink">Como vai marcar os tempos?</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onModoTiros?.("app")}
                className="min-h-[56px] rounded-xl bg-pista px-4 font-semibold text-white transition-colors hover:bg-pista-2"
              >
                Cronometrar aqui no app
              </button>
              <button
                type="button"
                onClick={() => onModoTiros?.("fora")}
                className="min-h-[56px] rounded-xl bg-white px-4 font-semibold text-ink ring-1 ring-ash transition-colors hover:bg-ash/50"
              >
                Por fora, e registrar depois
              </button>
            </div>
          </div>
        )}

        {ehPista && tiros === "fora" && (
          <TirosPorFora
            key={numeroSeries}
            series={series}
            salvos={salvos}
            intervaloPlanilha={descanso}
            onGravar={(serie, tempo, intervalo) => {
              setTextos((t) => ({ ...t, [serie]: tempo }));
              return salvar(serie, tempo, "tempo_seg", "", intervalo);
            }}
          />
        )}

        {(ehCorrida || (ehPista && tiros !== "app" && !crono) ? [] : series).map((serie) => {
          const st = status[serie] ?? (salvos[serie] ? "salvo" : "idle");
          const texto = textos[serie] ?? "";
          const sugerido = sugestaoDaSerie(serie);
          const salvoOk = st === "salvo" && !!salvos[serie];
          const rodando = crono?.serie === serie;
          const comCrono = ehTiro || opcao === "tempo_min";
          return (
            <div key={serie} className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5 sm:gap-2">
              {porSerie && (
                <span className="rotulo w-7 shrink-0 text-center text-cinza" aria-hidden>
                  {letraSerie}
                  {serie}
                </span>
              )}

              <div
                className={`flex min-w-0 flex-1 items-center rounded-xl bg-white ring-1 transition-shadow focus-within:ring-2 focus-within:ring-ink ${
                  st === "erro" ? "ring-erro" : rodando ? "ring-2 ring-tartan" : salvoOk ? "ring-ok/50" : "ring-ash"
                }`}
              >
                {comPassos && (
                  <button
                    type="button"
                    onClick={() => passo(serie, -1)}
                    aria-label={`Série ${serie}: tirar 1 ${ehCorporal ? "repetição" : "kg"}`}
                    className="flex h-12 w-9 shrink-0 items-center justify-center rounded-l-xl text-xl text-cinza transition-colors hover:bg-bone hover:text-ink active:bg-ash sm:w-11"
                  >
                    −
                  </button>
                )}
                <label htmlFor={`${idBase}-${serie}`} className="sr-only">
                  {ehCarga
                    ? `Carga da série ${serie} em kg`
                    : ehCorporal
                      ? `Repetições da série ${serie}`
                      : ehPista
                        ? `Tempo do tiro ${serie} (ex.: 3:28 ou 52,3)`
                      : `${rotuloOpcao(opcao)} de ${unidade.rotulo}`}
                </label>
                <input
                  id={`${idBase}-${serie}`}
                  type="text"
                  // Tempo precisa do teclado com ":" e "'" (3:28, 3'28'').
                  inputMode={opcao === "pace" || ehTempo ? "text" : ehCorporal ? "numeric" : "decimal"}
                  autoComplete="off"
                  readOnly={rodando}
                  value={rodando ? mostrador(msCrono) : texto}
                  // Tiro não tem sugestão: o tempo tem que ser o de hoje.
                  placeholder={
                    sugerido ||
                    (opcao === "pace" ? "5:30" : ehTiro && (distancia ?? 0) < 600 ? "0,00" : ehTempo ? "0'00''" : "0")
                  }
                  onChange={(e) => digitar(serie, e.target.value)}
                  onBlur={(e) => {
                    if (!rodando) void salvar(serie, e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  className={`font-display h-12 w-full min-w-0 bg-transparent text-2xl font-bold tabular-nums outline-none placeholder:text-ink/25 ${
                    porSerie ? "text-center" : "px-4"
                  } text-ink`}
                />
                <span className="rotulo shrink-0 pr-1 text-cinza">{unidadeOpcao(opcao)}</span>
                {comPassos && (
                  <button
                    type="button"
                    onClick={() => passo(serie, 1)}
                    aria-label={`Série ${serie}: somar 1 ${ehCorporal ? "repetição" : "kg"}`}
                    className="flex h-12 w-9 shrink-0 items-center justify-center rounded-r-xl text-xl text-cinza transition-colors hover:bg-bone hover:text-ink active:bg-ash sm:w-11"
                  >
                    +
                  </button>
                )}
                {!comPassos && <span className="w-3" aria-hidden />}
              </div>

              {ehCarga && (
                <label
                  className={`flex h-12 w-[4.25rem] shrink-0 items-center rounded-xl bg-white pl-2 ring-1 transition-shadow focus-within:ring-2 focus-within:ring-ink ${
                    salvoOk && salvos[serie]?.reps ? "ring-ok/50" : "ring-ash"
                  }`}
                >
                  <span className="rotulo text-[10px] text-cinza" aria-hidden>
                    ×
                  </span>
                  <span className="sr-only">Repetições da série {serie}</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={reps[serie] ?? ""}
                    placeholder={repsPrescritas || "reps"}
                    onChange={(e) => digitarReps(serie, e.target.value)}
                    onBlur={() => {
                      const carga = textos[serie]?.trim();
                      if (carga) void salvar(serie, carga);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    className="font-display h-12 w-full min-w-0 bg-transparent px-1 text-center text-xl font-bold tabular-nums text-ink outline-none placeholder:text-[11px] placeholder:font-normal placeholder:text-ink/30"
                  />
                </label>
              )}

              {comCrono && (
                <button
                  type="button"
                  onClick={() => alternarCrono(serie)}
                  disabled={!!crono && !rodando}
                  aria-label={rodando ? `Parar o cronômetro e gravar: ${nomeSerie.toLowerCase()} ${serie}` : `Cronometrar: ${nomeSerie.toLowerCase()} ${serie}`}
                  className={`flex h-12 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-bold tracking-wide uppercase transition-all active:scale-95 disabled:opacity-30 ${
                    rodando ? "animate-pulsar bg-pista text-white" : "bg-white text-ink ring-1 ring-ash hover:ring-ink/40"
                  }`}
                >
                  <Relogio className="h-4 w-4" />
                  {rodando ? "Parar" : "Iniciar"}
                </button>
              )}

              <button
                type="button"
                onClick={() => confirmar(serie)}
                disabled={st === "salvando" || rodando}
                aria-label={salvoOk ? `${nomeSerie} ${serie} registrado` : `Registrar ${nomeSerie.toLowerCase()} ${serie}`}
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-all active:scale-95 ${
                  salvoOk
                    ? "bg-ok text-white"
                    : st === "salvando"
                      ? "animate-pulsar bg-pista/70 text-white"
                      : texto.trim() || sugerido
                        ? "bg-tartan text-white hover:bg-tartan-escuro"
                        : "bg-white text-cinza/60 ring-1 ring-ash"
                }`}
              >
                <Check className={`h-5 w-5 ${salvoOk ? "animate-carimbo" : ""}`} />
              </button>
            </div>

            {salvoOk && perguntandoEsforco === serie ? (
              <EsforcoSerie
                nome={`${letraSerie}${serie}`}
                valor={salvos[serie]?.esforco}
                onEscolher={(v) => marcarEsforco(serie, v)}
                onFechar={() => setPerguntandoEsforco(null)}
              />
            ) : salvoOk && porSerie && !geral ? (
              <p className="flex items-center gap-4 pl-9 text-xs text-cinza">
                {salvos[serie]?.descanso ? (
                  <span className="tabular-nums">Descanso antes {formatarTempo(salvos[serie].descanso ?? 0)}</span>
                ) : null}
                <button
                  type="button"
                  onClick={() => setPerguntandoEsforco(serie)}
                  className="-my-1 min-h-[40px] font-semibold text-ink/75 underline-offset-4 hover:underline"
                >
                  {salvos[serie]?.esforco ? `Esforço ${salvos[serie].esforco}` : "Marcar esforço"}
                </button>
              </p>
            ) : null}
            </div>
          );
        })}

        {ehCarga && ultimaGravada !== null && salvos[ultimaGravada]?.metrica === "kg" && (
          <ProgressoDaCarga
            serie={ultimaGravada}
            registro={salvos[ultimaGravada]}
            previsto={
              avaliacaoCarga?.kg ??
              (sugestaoCarga ? (sugestaoCarga.porSerie[ultimaGravada - 1] ?? sugestaoCarga.topo) : null)
            }
            recentes={recentes ?? []}
            maiorHoje={Math.max(...Object.values(salvos).filter((r) => r.metrica === "kg").map((r) => r.valor))}
          />
        )}

        {ehPista && temposHoje.length > 0 && (
          <dl className="grid grid-cols-3 gap-2 rounded-xl bg-pista p-3 text-white">
            {(() => {
              const melhor = Math.min(...temposHoje);
              const media = mediaDe(temposHoje);
              const mediaAntes = mediaDe(temposAnteriores);
              const dif = temposAnteriores.length ? media - mediaAntes : null;
              const queda = temposHoje.length > 1 ? temposHoje[temposHoje.length - 1] - temposHoje[0] : null;
              return [
                { r: "Melhor", v: formatarTempo(melhor), d: distancia ? `${(distancia / melhor).toFixed(2).replace(".", ",")} m/s` : undefined },
                {
                  r: "Média",
                  v: formatarTempo(media),
                  d: dif !== null ? `${dif <= 0 ? "−" : "+"}${formatarTempo(Math.abs(dif))} vs sem. passada` : undefined,
                  bom: dif !== null && dif <= 0,
                },
                {
                  r: "Queda",
                  v: queda !== null ? `${queda > 0 ? "+" : queda < 0 ? "−" : ""}${formatarTempo(Math.abs(queda))}` : "—",
                  d: queda !== null ? "do 1º ao último tiro" : "precisa de 2 tiros",
                },
              ].map((n) => (
                <div key={n.r} className="flex min-w-0 flex-col">
                  <dd className="font-display truncate text-xl leading-none font-extrabold tabular-nums">{n.v}</dd>
                  <dt className="rotulo mt-1 text-[9px] text-white/75">{n.r}</dt>
                  {n.d && (
                    <span className={`tabular-data mt-0.5 text-[10px] ${"bom" in n ? (n.bom ? "text-ok" : "text-sinal") : "text-white/75"}`}>
                      {n.d}
                    </span>
                  )}
                </div>
              ));
            })()}
          </dl>
        )}

        {ehCarga && verAnilhas && (
          <div className="flex flex-col gap-2 rounded-xl bg-white px-3 py-3 ring-1 ring-ash">
            <div className="flex items-center justify-between gap-3">
              <span className="rotulo text-[10px] text-ink/60">Anilhas de cada lado</span>
              <div role="radiogroup" aria-label="Peso da barra" className="flex gap-1">
                {BARRAS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    role="radio"
                    aria-checked={barra === b}
                    onClick={() => setBarra(b)}
                    className={`tabular-data h-8 rounded-full px-2.5 text-[11px] transition-colors ${
                      barra === b ? "bg-pista text-white" : "bg-bone text-cinza hover:text-ink"
                    }`}
                  >
                    barra {b}
                  </button>
                ))}
              </div>
            </div>
            {cargasMontaveis.length === 0 ? (
              <p className="text-xs text-cinza">Digite a carga de uma série para ver a montagem.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {cargasMontaveis.map(({ serie, kg }) => {
                  const m = montarBarra(kg, barra);
                  return (
                    <li key={serie} className="flex flex-col gap-1">
                      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                        <span className="rotulo w-6 text-[10px] text-cinza">S{serie}</span>
                        <span className="font-display text-lg leading-none font-bold tabular-nums">
                          {kg <= barra ? "só a barra" : descreverAnilhas(m.porLado)}
                        </span>
                        <span className="tabular-data text-[11px] text-cinza">de cada lado · {formatarNumero(m.montada, 2)} kg</span>
                        {m.acima > 0 && (
                          <span className="tabular-data rounded bg-sinal px-1.5 py-0.5 text-[10px] text-ink">
                            arredondado +{formatarNumero(m.acima, 2)} kg
                          </span>
                        )}
                      </p>
                      <BarraAnilhas
                        compacto
                        porLado={m.porLado}
                        rotulo={`Série ${serie}: ${descreverAnilhas(m.porLado)} de cada lado`}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {(painel === "tirar" || painel === "colocar") && (
          <MotivoAjuste
            acao={painel}
            nome={nomeSerie.toLowerCase()}
            aviso={painel === "tirar" && salvos[numeroSeries] ? `${nomeSerie} ${numeroSeries} já está gravada e vai ser apagada.` : undefined}
            onCancelar={() => setPainel(null)}
            onConfirmar={(motivo) => ajustarSeries(painel, motivo)}
          />
        )}

        {ehCarga && anotacao && (painel === "aquecimento" || anotacao.aquecimento.length > 0) && (
          <Aquecimento
            series={anotacao.aquecimento}
            cargaDeTrabalho={numero(textos[1]?.trim() || sugestaoDaSerie(1) || "0") || null}
            onMudar={(aquecimento) => anotar({ aquecimento })}
          />
        )}

        {anotacao && (painel === "nota" || anotacao.nota) && (
          <Observacao valor={anotacao.nota} onSalvar={(nota) => anotar({ nota })} />
        )}

        {anotacao && anotacao.ajustes.length > 0 && (
          <ul className="flex flex-col gap-0.5 text-xs text-cinza">
            {anotacao.ajustes.map((a, i) => (
              <li key={i}>
                {nomeSerie} {a.serie} {a.acao === "tirar" ? "a menos" : "a mais"}: {a.motivo}
              </li>
            ))}
          </ul>
        )}
        {avisoAnotacao && <p className="text-xs text-tartan-escuro">{avisoAnotacao}</p>}

        <div className="flex min-h-[28px] flex-wrap items-center justify-between gap-x-3 gap-y-2">
          {anotacao ? (
            <div className="flex flex-wrap gap-2">
              {porSerie && !ehCorrida && numeroSeries < 20 && (
                <button type="button" onClick={() => setPainel((p) => (p === "colocar" ? null : "colocar"))} className={BOTAO_ACAO}>
                  + {nomeSerie}
                </button>
              )}
              {ehPista && onModoTiros && tiros && (
                <button type="button" onClick={() => onModoTiros(tiros === "app" ? "fora" : "app")} className={BOTAO_ACAO}>
                  {tiros === "app" ? "Marquei por fora" : "Cronometrar aqui"}
                </button>
              )}
              {ehPista && feitas > 0 && !completo && !crono && !depois && (
                <button
                  type="button"
                  onClick={() => onSerieFeita(descanso, "Descanso entre tiros", false)}
                  className={BOTAO_ACAO}
                >
                  Iniciar pausa
                </button>
              )}
              {completo && !geral && (
                <button
                  type="button"
                  onClick={() => setRecolhido(true)}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-full bg-ok px-4 text-xs font-bold text-white transition-colors hover:bg-ok/85"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden>
                    <path d="M6 15l6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Recolher
                </button>
              )}
              {porSerie && !ehCorrida && numeroSeries > 1 && (
                <button type="button" onClick={() => setPainel((p) => (p === "tirar" ? null : "tirar"))} className={BOTAO_ACAO}>
                  Tirar {nomeSerie.toLowerCase()}
                </button>
              )}
              {ehCarga && anotacao.aquecimento.length === 0 && (
                <button
                  type="button"
                  onClick={() => setPainel((p) => (p === "aquecimento" ? null : "aquecimento"))}
                  className={BOTAO_ACAO}
                >
                  Aquecimento
                </button>
              )}
              {!anotacao.nota && (
                <button type="button" onClick={() => setPainel((p) => (p === "nota" ? null : "nota"))} className={BOTAO_ACAO}>
                  Observação
                </button>
              )}
              {!ehPista && !ehCorrida && !unidade.preparo && (
                <button type="button" onClick={() => setPainel((p) => (p === "trocar" ? null : "trocar"))} className={BOTAO_ACAO}>
                  Trocar exercício
                </button>
              )}
              {ehCarga && (
              <button
                type="button"
                onClick={() => setVerAnilhas((v) => !v)}
                aria-expanded={verAnilhas}
                className={BOTAO_ACAO}
              >
                {verAnilhas ? "Esconder anilhas" : "Anilhas"}
              </button>
              )}
            </div>
          ) : (
            <span />
          )}
          <p aria-live="polite" className={`text-right text-xs ${erro ? "text-erro" : "text-cinza"}`}>
            {erro ||
              (Object.values(status).includes("salvando")
                ? "Salvando…"
                : melhor1RM > 0
                  ? `1RM estimado: ${formatarNumero(melhor1RM)} kg`
                  : feitas > 0
                    ? "Salvo automaticamente"
                    : "")}
          </p>
        </div>
      </div>
    </li>
  );
}
