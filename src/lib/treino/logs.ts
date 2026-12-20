import type { SupabaseClient } from "@supabase/supabase-js";
import type { RegistroExercicio, RegistroMapa } from "./registros";

type LinhaLog = {
  session_key: string;
  item_index: number;
  serie: number;
  metrica: string;
  valor: number | string;
  data: string;
  reps?: number | null;
  descanso_seg?: number | string | null;
  esforco?: number | null;
  created_at?: string;
};

// Lê os registros de um plano já no formato de mapa usado pelas telas.
// As colunas "reps" (migração de 16/11/2026) e "descanso_seg" (16/12/2026)
// só existem depois das migrações: se ainda não rodaram, a consulta com elas
// falha — então tenta de novo sem, pra tela nunca ficar sem os registros.
export async function buscarRegistrosDoPlano(supabase: SupabaseClient, planoId: string): Promise<RegistroMapa> {
  const base = "session_key, item_index, serie, metrica, valor, data, created_at";
  let linhas: LinhaLog[] | null = null;

  // Colunas novas primeiro; se a migração ainda não rodou, vai tirando.
  for (const colunas of [`${base}, reps, descanso_seg, esforco`, `${base}, reps, descanso_seg`, `${base}, reps`, base]) {
    const r = await supabase.from("exercise_logs").select(colunas).eq("training_plan_id", planoId);
    if (!r.error) {
      linhas = r.data as unknown as LinhaLog[] | null;
      break;
    }
  }

  const registros: RegistroMapa = {};
  for (const l of linhas ?? []) {
    registros[`${l.session_key}:${l.item_index}:${l.serie}`] = {
      metrica: l.metrica as RegistroExercicio["metrica"],
      valor: Number(l.valor),
      data: l.data,
      ...(l.reps ? { reps: l.reps } : {}),
      ...(l.descanso_seg ? { descanso: Number(l.descanso_seg) } : {}),
      ...(l.esforco ? { esforco: l.esforco } : {}),
      ...(l.created_at ? { criado: l.created_at } : {}),
    };
  }
  return registros;
}

export type FeedbackSessao = {
  esforco: number;
  sono: number | null;
  dor: number | null;
  data: string;
  // Horário informado pelo atleta ("HH:MM"). Sem ele, vale o calculado.
  horaInicio?: string | null;
  horaFim?: string | null;
  // Onde dói e em que momento, quando o atleta marcou dor.
  dorLocal?: string | null;
  dorMomento?: string | null;
};

// "17:35:00" (banco) -> "17:35".
function hhmm(v: unknown): string | null {
  return typeof v === "string" && /^\d{2}:\d{2}/.test(v) ? v.slice(0, 5) : null;
}

// Esforço/bem-estar por sessão de um plano. Tabela nova: se ainda não existe,
// devolve vazio.
export async function buscarFeedbackDoPlano(
  supabase: SupabaseClient,
  planoId: string,
): Promise<Record<string, FeedbackSessao>> {
  // Com as colunas de horário; se a migração ainda não rodou, sem elas.
  const base = "session_key, esforco, sono, dor, data";
  let data: Record<string, unknown>[] | null = null;
  for (const colunas of [`${base}, hora_inicio, hora_fim, dor_local, dor_momento`, `${base}, hora_inicio, hora_fim`, base]) {
    const r = await supabase.from("session_feedback").select(colunas).eq("training_plan_id", planoId);
    if (!r.error) {
      data = r.data as unknown as Record<string, unknown>[] | null;
      break;
    }
  }
  const mapa: Record<string, FeedbackSessao> = {};
  for (const f of (data ?? []) as Record<string, unknown>[]) {
    mapa[f.session_key as string] = {
      esforco: f.esforco as number,
      sono: f.sono as number | null,
      dor: f.dor as number | null,
      data: f.data as string,
      horaInicio: hhmm(f.hora_inicio),
      horaFim: hhmm(f.hora_fim),
      dorLocal: (f.dor_local as string | null | undefined) ?? null,
      dorMomento: (f.dor_momento as string | null | undefined) ?? null,
    };
  }
  return mapa;
}

export type Resposta = { id: string; texto: string; autor: string; meu: boolean; quando: string };

// Respostas da conversa, agrupadas pelo recado a que pertencem.
export async function buscarRespostas(
  supabase: SupabaseClient,
  idsRecados: string[],
  meuUserId: string | undefined,
): Promise<Record<string, Resposta[]>> {
  if (idsRecados.length === 0) return {};
  const { data } = await supabase
    .from("observation_replies")
    .select("id, observation_id, author_id, texto, created_at")
    .in("observation_id", idsRecados)
    .order("created_at", { ascending: true });
  if (!data || data.length === 0) return {};

  const autores = [...new Set(data.map((r) => r.author_id))];
  const { data: perfis } = await supabase.from("profiles").select("user_id, nome").in("user_id", autores);
  const nomeDe = new Map((perfis ?? []).map((p) => [p.user_id, p.nome as string]));

  const mapa: Record<string, Resposta[]> = {};
  for (const r of data) {
    (mapa[r.observation_id] ??= []).push({
      id: r.id,
      texto: r.texto,
      autor: (nomeDe.get(r.author_id) ?? "Alguém").split(" ")[0],
      meu: r.author_id === meuUserId,
      quando: String(r.created_at).slice(0, 10),
    });
  }
  return mapa;
}
