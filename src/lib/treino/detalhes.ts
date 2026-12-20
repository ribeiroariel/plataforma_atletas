import type { SupabaseClient } from "@supabase/supabase-js";

// O que o atleta anota em cada exercício além das séries: observação, troca
// de exercício, séries de aquecimento e o motivo de tirar ou colocar série.

export type SerieAquecimento = { kg: number; reps: number };
export type AjusteSerie = { acao: "tirar" | "colocar"; serie: number; motivo: string; em: string };

export type DetalheExercicio = {
  nota: string;
  substituto: { nome: string; tipo: string } | null;
  aquecimento: SerieAquecimento[];
  // Séries que o atleta decidiu fazer, se mudou o previsto.
  series: number | null;
  ajustes: AjusteSerie[];
};

export const DETALHE_VAZIO: DetalheExercicio = { nota: "", substituto: null, aquecimento: [], series: null, ajustes: [] };

// chave = `${sessionKey}:${itemIndex}`
export type DetalhesMapa = Record<string, DetalheExercicio>;

export function chaveDetalhe(sessionKey: string, itemIndex: number): string {
  return `${sessionKey}:${itemIndex}`;
}

export function detalheDe(mapa: DetalhesMapa, sessionKey: string, itemIndex: number): DetalheExercicio {
  return mapa[chaveDetalhe(sessionKey, itemIndex)] ?? DETALHE_VAZIO;
}

function numeroFinito(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Arruma o que veio do banco, do aparelho ou do navegador. Também é a
// validação do servidor: nada fora do formato passa.
export function arrumarDetalhe(bruto: unknown): DetalheExercicio {
  const v = (bruto ?? {}) as Partial<Record<keyof DetalheExercicio, unknown>>;
  const sub = v.substituto as { nome?: unknown; tipo?: unknown } | null | undefined;
  const nome = typeof sub?.nome === "string" ? sub.nome.trim().slice(0, 120) : "";
  const series = numeroFinito(v.series);
  return {
    nota: typeof v.nota === "string" ? v.nota.slice(0, 1000) : "",
    substituto: nome ? { nome, tipo: typeof sub?.tipo === "string" ? sub.tipo.slice(0, 30) : "" } : null,
    aquecimento: (Array.isArray(v.aquecimento) ? v.aquecimento : [])
      .map((a: { kg?: unknown; reps?: unknown }) => ({ kg: numeroFinito(a?.kg), reps: numeroFinito(a?.reps) }))
      .filter((a): a is SerieAquecimento => a.kg !== null && a.reps !== null && a.kg <= 1000 && a.reps <= 200)
      .map((a) => ({ kg: a.kg, reps: Math.round(a.reps) }))
      .slice(0, 8),
    series: series !== null && series <= 20 ? Math.round(series) : null,
    ajustes: (Array.isArray(v.ajustes) ? v.ajustes : [])
      .filter((a: Partial<AjusteSerie>) => (a?.acao === "tirar" || a?.acao === "colocar") && typeof a.motivo === "string")
      .map((a: AjusteSerie) => ({
        acao: a.acao,
        serie: numeroFinito(a.serie) ?? 1,
        motivo: a.motivo.slice(0, 300),
        em: typeof a.em === "string" ? a.em.slice(0, 30) : "",
      }))
      .slice(-20),
  };
}

export function detalheVazio(d: DetalheExercicio): boolean {
  return !d.nota.trim() && !d.substituto && d.aquecimento.length === 0 && d.series === null && d.ajustes.length === 0;
}

type Linha = {
  training_plan_id?: string;
  session_key: string;
  item_index: number;
  nota: string | null;
  substituto_nome: string | null;
  substituto_tipo: string | null;
  aquecimento: unknown;
  series: number | null;
  ajustes: unknown;
};

// Tabela nova (20/12/2026): se ainda não existe, devolve vazio.
export async function buscarDetalhesDoPlano(supabase: SupabaseClient, planoId: string): Promise<DetalhesMapa> {
  const { data } = await supabase
    .from("exercise_details")
    .select("session_key, item_index, nota, substituto_nome, substituto_tipo, aquecimento, series, ajustes")
    .eq("training_plan_id", planoId);
  const mapa: DetalhesMapa = {};
  for (const l of (data ?? []) as Linha[]) {
    mapa[chaveDetalhe(l.session_key, l.item_index)] = arrumarDetalhe({
      ...l,
      substituto: l.substituto_nome ? { nome: l.substituto_nome, tipo: l.substituto_tipo ?? "" } : null,
    });
  }
  return mapa;
}

// Trocas de exercício de vários planos, pra o histórico de carga contar no
// exercício que foi feito, e não no que estava na planilha.
export async function buscarTrocas(
  supabase: SupabaseClient,
  planoIds: string[],
): Promise<{ plano: string; sessao: string; item: number; nome: string }[]> {
  if (planoIds.length === 0) return [];
  const { data } = await supabase
    .from("exercise_details")
    .select("training_plan_id, session_key, item_index, substituto_nome")
    .in("training_plan_id", planoIds)
    .not("substituto_nome", "is", null);
  return ((data ?? []) as Linha[]).map((l) => ({
    plano: l.training_plan_id as string,
    sessao: l.session_key,
    item: l.item_index,
    nome: l.substituto_nome as string,
  }));
}
