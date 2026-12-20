"use client";

import { useSyncExternalStore } from "react";

// O treino em andamento: é o que a ilha flutuante acompanha em qualquer aba.
export type TreinoAtivo = {
  planoId: string;
  sessao: string;
  titulo: string;
  parte: number; // período cujo cronômetro aparece
  item: number | null; // último exercício mexido, pra voltar de onde parou
  minimizado: boolean; // o atleta fechou o painel do descanso
};

export const CHAVE_ATIVO = "treino-ativo";

export function arrumarAtivo(v: unknown): TreinoAtivo | null {
  const a = v as Partial<TreinoAtivo> | null;
  if (!a || typeof a.planoId !== "string" || typeof a.sessao !== "string") return null;
  return {
    planoId: a.planoId,
    sessao: a.sessao,
    titulo: typeof a.titulo === "string" ? a.titulo : "Treino",
    parte: typeof a.parte === "number" ? a.parte : 0,
    item: typeof a.item === "number" ? a.item : null,
    minimizado: !!a.minimizado,
  };
}

// Qual sessão está aberta agora nesta janela ("plano|sessão").
let naTela: string | null = null;
const ouvintes = new Set<() => void>();

export function definirNaTela(v: string | null) {
  naTela = v;
  ouvintes.forEach((f) => f());
}

export function useNaTela(): string | null {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f);
      return () => ouvintes.delete(f);
    },
    () => naTela,
    () => null,
  );
}

export function idDoExercicio(sessao: string, item: number): string {
  return `ex-${sessao}-${item}`;
}

// Pedido da ilha pra a tela do treino trocar de dia e rolar até o exercício.
export const EVENTO_VOLTAR = "voltar-ao-treino";
export type PedidoVoltar = { sessao: string; item: number | null };
