"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAthleteId } from "@/lib/supabase/athlete";
import { arrumarDetalhe, type DetalheExercicio } from "@/lib/treino/detalhes";

// desligado: a migração de 20/12/2026 ainda não rodou. A tela guarda no
// aparelho e tenta de novo depois.
type Resultado = { ok: true } | { erro: string; desligado?: boolean };

function naoExiste(error: { code?: string; message?: string }): boolean {
  return (
    ["42P01", "42703", "PGRST204", "PGRST205"].includes(error.code ?? "") ||
    /exercise_details|esforco/.test(error.message ?? "")
  );
}

export async function salvarDetalheExercicio(
  trainingPlanId: string,
  sessionKey: string,
  itemIndex: number,
  detalhe: DetalheExercicio,
): Promise<Resultado> {
  if (!trainingPlanId) return { erro: "Treino inválido." };
  if (!sessionKey || sessionKey.length > 60) return { erro: "Sessão inválida." };
  if (!Number.isInteger(itemIndex) || itemIndex < 0) return { erro: "Exercício inválido." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { erro: "Sessão expirada. Entre novamente." };
  const athleteId = await getAthleteId(supabase, user.id);
  if (!athleteId) return { erro: "Cadastro de atleta não encontrado." };

  const d = arrumarDetalhe(detalhe);
  const { error } = await supabase.from("exercise_details").upsert(
    {
      athlete_id: athleteId,
      training_plan_id: trainingPlanId,
      session_key: sessionKey,
      item_index: itemIndex,
      nota: d.nota.trim() || null,
      substituto_nome: d.substituto?.nome ?? null,
      substituto_tipo: d.substituto?.tipo || null,
      aquecimento: d.aquecimento,
      series: d.series,
      ajustes: d.ajustes,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "training_plan_id,session_key,item_index" },
  );
  if (error) {
    if (naoExiste(error)) return { erro: "Guardado só neste aparelho por enquanto.", desligado: true };
    console.error("[detalhes] salvarDetalheExercicio", error);
    return { erro: "Não deu para salvar. Tente de novo." };
  }
  revalidatePath(`/atleta/treinos/${trainingPlanId}`);
  return { ok: true };
}

// Percepção de esforço de uma série já gravada (null = apaga).
export async function salvarEsforcoSerie(
  trainingPlanId: string,
  sessionKey: string,
  itemIndex: number,
  serie: number,
  esforco: number | null,
): Promise<Resultado> {
  if (esforco !== null && (!Number.isInteger(esforco) || esforco < 1 || esforco > 10)) {
    return { erro: "Escolha o esforço de 1 a 10." };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { erro: "Sessão expirada. Entre novamente." };

  const { data, error } = await supabase
    .from("exercise_logs")
    .update({ esforco })
    .eq("training_plan_id", trainingPlanId)
    .eq("session_key", sessionKey)
    .eq("item_index", itemIndex)
    .eq("serie", serie)
    .select("id");
  if (error) {
    if (naoExiste(error)) return { erro: "O esforço por série ainda não está ligado no banco.", desligado: true };
    console.error("[detalhes] salvarEsforcoSerie", error);
    return { erro: "Não deu para salvar o esforço. Tente de novo." };
  }
  if (!data || data.length === 0) return { erro: "Grave a série antes de marcar o esforço." };
  revalidatePath(`/atleta/treinos/${trainingPlanId}`);
  return { ok: true };
}
