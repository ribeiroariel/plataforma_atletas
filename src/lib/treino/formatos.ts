// Formatos de treino com cronômetro próprio.
//   TABATA   esforço e descanso alternados, N rodadas (padrão 8x 20''/10'')
//   EMOM     a cada intervalo fixo (padrão 1 min) começa uma rodada nova
//   AMRAP    máximo de rodadas num tempo fixo
//   FOR TIME faz tudo o mais rápido possível; tempo-limite opcional
//   AFAP     igual ao FOR TIME, sem tempo-limite
export type TipoFormato = "tabata" | "emom" | "amrap" | "fortime" | "afap";

export type Formato = {
  tipo: TipoFormato;
  trabalho: number; // segundos de esforço (tabata) ou do intervalo (emom)
  descanso: number; // só tabata
  rodadas: number; // tabata e emom
  limite: number; // amrap e for time, em segundos (0 = sem limite)
};

export const NOME_FORMATO: Record<TipoFormato, string> = {
  tabata: "TABATA",
  emom: "EMOM",
  amrap: "AMRAP",
  fortime: "FOR TIME",
  afap: "AFAP",
};

export const PADRAO_FORMATO: Record<TipoFormato, Formato> = {
  tabata: { tipo: "tabata", trabalho: 20, descanso: 10, rodadas: 8, limite: 0 },
  emom: { tipo: "emom", trabalho: 60, descanso: 0, rodadas: 10, limite: 0 },
  amrap: { tipo: "amrap", trabalho: 0, descanso: 0, rodadas: 0, limite: 600 },
  fortime: { tipo: "fortime", trabalho: 0, descanso: 0, rodadas: 0, limite: 900 },
  afap: { tipo: "afap", trabalho: 0, descanso: 0, rodadas: 0, limite: 0 },
};

// Reconhece o formato no texto da planilha ("EMOM 12 min", "Tabata 8x20/10",
// "AMRAP 15'"). Sem formato escrito, null.
export function formatoDoTexto(texto: string): Formato | null {
  const t = texto.toLowerCase();
  const minutos = Number(t.match(/(\d+)\s*(?:min|['′’](?!['′’]))/)?.[1] ?? 0);
  if (/\btabata\b/.test(t)) {
    const m = t.match(/(?:(\d+)\s*[x×]\s*)?(\d+)\s*(?:s|seg|'')?\s*\/\s*(\d+)/);
    const p = PADRAO_FORMATO.tabata;
    return m ? { ...p, rodadas: m[1] ? Number(m[1]) : p.rodadas, trabalho: Number(m[2]), descanso: Number(m[3]) } : p;
  }
  if (/\bemom\b/.test(t)) return { ...PADRAO_FORMATO.emom, ...(minutos ? { rodadas: minutos } : {}) };
  if (/\bamrap\b/.test(t)) return { ...PADRAO_FORMATO.amrap, ...(minutos ? { limite: minutos * 60 } : {}) };
  if (/\bfor time\b/.test(t)) return { ...PADRAO_FORMATO.fortime, limite: minutos * 60 };
  if (/\bafap\b/.test(t)) return PADRAO_FORMATO.afap;
  return null;
}

export function duracaoTotal(f: Formato): number {
  if (f.tipo === "tabata") return f.rodadas * (f.trabalho + f.descanso) - f.descanso;
  if (f.tipo === "emom") return f.rodadas * f.trabalho;
  return f.limite;
}

export type Momento = {
  fase: "Esforço" | "Descanso" | "Valendo" | "Acabou";
  rodada: number; // 0 quando o formato não tem rodada
  falta: number | null; // segundos até o fim da fase (null = conta pra cima)
};

// Em que ponto do cronômetro se está, passados `seg` segundos do início.
export function momento(f: Formato, seg: number): Momento {
  const total = duracaoTotal(f);
  if (total > 0 && seg >= total) return { fase: "Acabou", rodada: f.rodadas, falta: 0 };
  if (f.tipo === "tabata") {
    const ciclo = f.trabalho + f.descanso;
    const rodada = Math.floor(seg / ciclo) + 1;
    const dentro = seg % ciclo;
    return dentro < f.trabalho
      ? { fase: "Esforço", rodada, falta: f.trabalho - dentro }
      : { fase: "Descanso", rodada, falta: ciclo - dentro };
  }
  if (f.tipo === "emom") return { fase: "Valendo", rodada: Math.floor(seg / f.trabalho) + 1, falta: f.trabalho - (seg % f.trabalho) };
  if (f.tipo === "amrap") return { fase: "Valendo", rodada: 0, falta: total - seg };
  return { fase: "Valendo", rodada: 0, falta: null };
}
