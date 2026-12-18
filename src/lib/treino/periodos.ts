import type { ItemRoteiro } from "@/lib/planilha/parseTreino";

// Divide o roteiro da sessão nos períodos da planilha ("1º período",
// "2º período"). Sem períodos, a sessão inteira é uma parte só (titulo null).
export type ParteSessao = {
  indice: number;
  titulo: string | null;
  itens: { item: ItemRoteiro; i: number }[];
};

// "Pista: 400m (≈40 min)" -> "Pista: 400m". O tempo real aparece no
// cronômetro do bloco; a estimativa da planilha só confundia.
export function semEstimativa(texto: string): string {
  return texto
    .replace(/\s*\((?:≈|~|aprox\.?|cerca de)\s*[^)]*\)/gi, "")
    .replace(/\s*[–—-]?\s*(?:≈|~)\s*\d+(?:[.,]\d+)?\s*(?:h|min|minutos?|horas?)\b.*$/i, "")
    .trim();
}

export function dividirEmPeriodos(roteiro: ItemRoteiro[]): ParteSessao[] {
  const partes: ParteSessao[] = [];
  let atual: ParteSessao = { indice: 0, titulo: null, itens: [] };
  roteiro.forEach((item, i) => {
    if (item.tipo === "texto" && item.bloco.tipo === "periodo") {
      // O que veio antes do 1º período (aviso, aquecimento solto) fica junto
      // com ele, sem virar uma parte separada.
      if (atual.titulo === null && partes.length === 0) {
        atual.titulo = item.bloco.texto;
        return;
      }
      partes.push(atual);
      atual = { indice: partes.length, titulo: item.bloco.texto, itens: [] };
      return;
    }
    atual.itens.push({ item, i });
  });
  partes.push(atual);
  return partes.filter((p) => p.itens.length > 0 || p.titulo !== null).map((p, indice) => ({ ...p, indice }));
}

// Cronômetro geral de um bloco (período) do treino. Instantes, e não
// segundos contados, pra seguir certo com a tela bloqueada.
export type CronoBloco = { inicio: number; pausadoEm: number | null; pausadoMs: number };

export type EstadoPeriodos = {
  // Partes liberadas antes da anterior terminar (com justificativa).
  liberadas: number[];
  // Partes que o atleta recolheu/abriu à mão.
  recolhidas: number[];
  cronos: Record<number, CronoBloco>;
};

const VAZIO: EstadoPeriodos = { liberadas: [], recolhidas: [], cronos: {} };

export function chavePeriodos(planoId: string, sessionKey: string): string {
  return `periodos:${planoId}:${sessionKey}`;
}

export function lerPeriodos(chave: string): EstadoPeriodos {
  try {
    const bruto = localStorage.getItem(chave);
    if (!bruto) return VAZIO;
    const v = JSON.parse(bruto) as Partial<EstadoPeriodos>;
    return {
      liberadas: Array.isArray(v.liberadas) ? v.liberadas : [],
      recolhidas: Array.isArray(v.recolhidas) ? v.recolhidas : [],
      cronos: v.cronos && typeof v.cronos === "object" ? v.cronos : {},
    };
  } catch {
    return VAZIO;
  }
}

export function gravarPeriodos(chave: string, v: EstadoPeriodos): void {
  try {
    localStorage.setItem(chave, JSON.stringify(v));
  } catch {
    // sem armazenamento: segue só em memória
  }
}

export function tempoDoBloco(c: CronoBloco, agora: number): number {
  return Math.max(0, (c.pausadoEm ?? agora) - c.inicio - c.pausadoMs);
}

export function formatarDuracao(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}
