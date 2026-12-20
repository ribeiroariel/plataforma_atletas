"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CHAVE_ATIVO,
  EVENTO_VOLTAR,
  arrumarAtivo,
  idDoExercicio,
  useNaTela,
  type PedidoVoltar,
  type TreinoAtivo,
} from "@/lib/treino/ativo";
import {
  DESCANSO_MAX_MS,
  SEM_DESCANSO,
  arrumarDescanso,
  chaveDescanso,
  continuar,
  mostrador,
  passouMs,
  pausar,
  segundosParaGravar,
  type EstadoDescanso,
} from "@/lib/treino/descanso";
import { gravarGuardado, useGuardado } from "@/lib/treino/guardado";
import {
  SEM_PERIODOS,
  arrumarPeriodos,
  chavePeriodos,
  formatarDuracao,
  tempoDoBloco,
  type CronoBloco,
} from "@/lib/treino/periodos";
import { formatarTempo } from "@/lib/tempo";

// Fora dos componentes: o verificador de código reclama de ler o relógio
// durante o desenho da tela.
function agoraMs(): number {
  return Date.now();
}

// Cronômetro de bloco esquecido aberto não fica assombrando o site.
const BLOCO_MAX_MS = 12 * 3_600_000;

// Relógio que redesenha sozinho: rápido enquanto aparecem centésimos, uma
// vez por quarto de segundo depois.
function useAgora(ligado: boolean, rapidoAte: number | null): number {
  const [agora, setAgora] = useState(0);
  const rapido = rapidoAte !== null && agora < rapidoAte;
  useEffect(() => {
    const tique = () => setAgora(agoraMs());
    const primeiro = setTimeout(tique, 0);
    if (!ligado) return () => clearTimeout(primeiro);
    const id = setInterval(tique, rapido ? 47 : 250);
    return () => {
      clearTimeout(primeiro);
      clearInterval(id);
    };
  }, [ligado, rapido]);
  return agora;
}

// Cronômetros do treino, em qualquer aba da área do atleta. Na tela do treino,
// o descanso abre num painel; fechado (ou em outra aba), vira uma ilha com o
// descanso e o tempo do bloco. Tocar nela volta pro exercício.
export function IlhaTreino() {
  const ativo = useGuardado<TreinoAtivo | null>(CHAVE_ATIVO, null, arrumarAtivo);
  return ativo ? <Ilha key={`${ativo.planoId}|${ativo.sessao}`} ativo={ativo} /> : null;
}

function Ilha({ ativo }: { ativo: TreinoAtivo }) {
  const router = useRouter();
  const pathname = usePathname();
  const naTela = useNaTela() === `${ativo.planoId}|${ativo.sessao}`;
  const chave = chaveDescanso(ativo.planoId, ativo.sessao);
  const { timer, pendente } = useGuardado(chave, SEM_DESCANSO, arrumarDescanso);
  const { cronos } = useGuardado(chavePeriodos(ativo.planoId, ativo.sessao), SEM_PERIODOS, arrumarPeriodos);
  const bloco: CronoBloco | undefined = cronos[ativo.parte];

  const descansoAndando = !!timer && timer.pausadoEm === null;
  const blocoAndando = !!bloco && bloco.pausadoEm === null;
  const agora = useAgora(
    descansoAndando || blocoAndando,
    descansoAndando ? timer.inicio + timer.pausadoMs + 60_000 : null,
  );
  if (agora === 0) return null;

  const descansoVale = timer && agora - timer.inicio <= DESCANSO_MAX_MS ? timer : null;
  const blocoVale = bloco && agora - bloco.inicio <= BLOCO_MAX_MS ? bloco : null;
  const msDescanso = descansoVale ? passouMs(descansoVale, agora) : 0;
  const textoBloco = blocoVale ? formatarDuracao(tempoDoBloco(blocoVale, agora)) : null;

  function mudar(novo: EstadoDescanso | null, guardado: number | null = null) {
    gravarGuardado(chave, novo || guardado !== null ? { timer: novo, pendente: guardado } : null);
  }

  if (naTela && descansoVale && !ativo.minimizado) {
    return (
      <Painel
        key={descansoVale.inicio}
        estado={descansoVale}
        ms={msDescanso}
        bloco={textoBloco}
        onPausar={() => mudar(pausar(descansoVale, agoraMs()))}
        onContinuar={() => mudar(continuar(descansoVale, agoraMs()))}
        onEncerrar={() => mudar(null, segundosParaGravar(passouMs(descansoVale, agoraMs())))}
        onMinimizar={() => gravarGuardado(CHAVE_ATIVO, { ...ativo, minimizado: true })}
      />
    );
  }

  const mostraDescanso = descansoVale || (naTela && pendente !== null);
  if (!mostraDescanso && !(blocoVale && (blocoAndando || !naTela))) return null;

  function voltar() {
    if (naTela && descansoVale) {
      gravarGuardado(CHAVE_ATIVO, { ...ativo, minimizado: false });
      return;
    }
    const pagina = `/atleta/treinos/${ativo.planoId}`;
    if (pathname === pagina) {
      const detail: PedidoVoltar = { sessao: ativo.sessao, item: ativo.item };
      window.dispatchEvent(new CustomEvent(EVENTO_VOLTAR, { detail }));
      return;
    }
    const alvo = ativo.item !== null ? `#${idDoExercicio(ativo.sessao, ativo.item)}` : "";
    router.push(`${pagina}?sessao=${encodeURIComponent(ativo.sessao)}${alvo}`);
  }

  const passou = descansoVale && !descansoVale.entreExercicios && msDescanso >= descansoVale.alvo * 1000;
  return (
    <button
      type="button"
      onClick={voltar}
      aria-label={naTela && descansoVale ? "Abrir o descanso" : `Voltar para o treino: ${ativo.titulo}`}
      className={`fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-50 flex min-h-[56px] -translate-x-1/2 items-center gap-4 rounded-full px-5 text-white shadow-2xl shadow-ink/40 ring-1 ring-white/15 transition-transform active:scale-[0.98] md:bottom-6 print:hidden ${
        passou ? "bg-ok" : "bg-pista"
      }`}
    >
      {mostraDescanso && (
        <Dado
          rotulo={!descansoVale ? "Descanso feito" : descansoVale.pausadoEm !== null ? "Pausado" : "Descanso"}
          valor={descansoVale ? mostrador(msDescanso) : formatarTempo(pendente ?? 0)}
        />
      )}
      {mostraDescanso && textoBloco && <span aria-hidden className="h-8 w-px bg-white/20" />}
      {textoBloco && <Dado rotulo="Treino" valor={textoBloco} />}
      {!naTela && (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
          <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <span className="flex min-w-[4.25rem] flex-col items-start text-left">
      <span className="text-xs leading-none text-white/75">{rotulo}</span>
      <span className="font-display mt-1 text-xl leading-none font-bold tabular-nums">{valor}</span>
    </span>
  );
}

function Painel({
  estado,
  ms,
  bloco,
  onPausar,
  onContinuar,
  onEncerrar,
  onMinimizar,
}: {
  estado: EstadoDescanso;
  ms: number;
  bloco: string | null;
  onPausar: () => void;
  onContinuar: () => void;
  // Vai fazer a série: o tempo fica guardado pra próxima série gravada.
  onEncerrar: () => void;
  onMinimizar: () => void;
}) {
  const pausado = estado.pausadoEm !== null;
  const comMeta = !estado.entreExercicios && estado.alvo > 0;
  const cumprido = comMeta && ms >= estado.alvo * 1000;

  // Vibra uma vez quando o descanso da planilha se cumpre.
  useEffect(() => {
    if (cumprido && "vibrate" in navigator) navigator.vibrate([180, 90, 180]);
  }, [cumprido]);

  // Dois tamanhos de letra só: o tempo, grande, e o resto igual.
  return (
    <div
      role="timer"
      aria-live="off"
      aria-label={estado.titulo}
      className={`animate-subir fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md flex-col gap-3 rounded-2xl p-4 text-sm text-white shadow-2xl shadow-ink/40 ring-1 ring-white/10 md:right-6 md:bottom-6 md:left-auto md:mx-0 md:w-[24rem] print:hidden ${
        cumprido && !pausado ? "bg-ok" : "bg-pista"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate font-semibold">{estado.titulo}</p>
        <button
          type="button"
          onClick={onMinimizar}
          aria-label="Diminuir o cronômetro"
          className="-my-2 -mr-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/15"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
            <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      <p className={`font-display text-center text-7xl leading-none font-bold tabular-nums ${pausado ? "opacity-60" : ""}`}>
        {mostrador(ms)}
      </p>

      {comMeta && (
        <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
          <div
            className={`h-full rounded-full ${cumprido ? "bg-white" : "bg-tartan"}`}
            style={{ width: `${Math.min(100, ms / estado.alvo / 10)}%` }}
          />
        </div>
      )}
      <p className="flex justify-between gap-3 text-white/85 tabular-nums">
        <span>
          {pausado ? "Pausado" : comMeta ? (cumprido ? "Descanso cumprido" : `Planilha: ${formatarTempo(estado.alvo)}`) : "Até a próxima série"}
        </span>
        {bloco && <span>Treino {bloco}</span>}
      </p>

      <div className={`grid gap-2 ${estado.entreExercicios ? "" : "grid-cols-2"}`}>
        <button
          type="button"
          onClick={pausado ? onContinuar : onPausar}
          className="min-h-[48px] rounded-full bg-white/15 px-4 font-semibold transition-colors hover:bg-white/25"
        >
          {pausado ? "Continuar" : "Pausar"}
        </button>
        {!estado.entreExercicios && (
          <button
            type="button"
            onClick={onEncerrar}
            className="min-h-[48px] rounded-full bg-white px-4 font-semibold text-ink transition-colors hover:bg-white/90"
          >
            Começar a série
          </button>
        )}
      </div>
    </div>
  );
}
