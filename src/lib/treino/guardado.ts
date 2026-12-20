"use client";

import { useSyncExternalStore } from "react";

// Valores guardados no aparelho (cronômetros, escolhas do treino) e vistos
// por mais de uma parte do site ao mesmo tempo: a tela do treino e a ilha
// flutuante, que aparece em todas as abas. Quem grava avisa quem está vendo.

const EVENTO = "guardado-mudou";
const cache = new Map<string, { bruto: string | null; valor: unknown }>();
// Aparelho sem armazenamento (aba anônima etc.): segue só em memória.
const memoria = new Map<string, unknown>();

// `vazio` e `arrumar` precisam ser constantes de módulo (mesma referência).
export function lerGuardado<T>(chave: string, vazio: T, arrumar?: (v: unknown) => T): T {
  if (memoria.has(chave)) return memoria.get(chave) as T;
  let bruto: string | null = null;
  try {
    bruto = localStorage.getItem(chave);
  } catch {
    return vazio;
  }
  const antes = cache.get(chave);
  if (antes && antes.bruto === bruto) return antes.valor as T;
  let valor = vazio;
  if (bruto) {
    try {
      const lido = JSON.parse(bruto) as unknown;
      valor = arrumar ? arrumar(lido) : (lido as T);
    } catch {
      valor = vazio;
    }
  }
  cache.set(chave, { bruto, valor });
  return valor;
}

export function gravarGuardado<T>(chave: string, valor: T | null): void {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, JSON.stringify(valor));
    memoria.delete(chave);
  } catch {
    if (valor === null) memoria.delete(chave);
    else memoria.set(chave, valor);
  }
  window.dispatchEvent(new Event(EVENTO));
}

function assinar(avisar: () => void) {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
  };
}

export function useGuardado<T>(chave: string, vazio: T, arrumar?: (v: unknown) => T): T {
  return useSyncExternalStore(
    assinar,
    () => lerGuardado(chave, vazio, arrumar),
    () => vazio,
  );
}
