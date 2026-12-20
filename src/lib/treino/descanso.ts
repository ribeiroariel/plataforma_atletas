// Estado do cronômetro de descanso entre séries. Guarda instantes (e não
// "quantos segundos passaram") pra continuar certo se o celular bloquear a
// tela, o navegador pausar os timers ou a página recarregar.

export type EstadoDescanso = {
  inicio: number; // quando o descanso começou (ms)
  alvo: number; // descanso da planilha, em segundos (meta)
  titulo: string;
  pausadoEm: number | null; // quando foi pausado (ms), se está pausado
  pausadoMs: number; // total já passado em pausa (ms)
  // Pausa entre um exercício e outro: sem meta e sem "encerrar", só pausar.
  entreExercicios?: boolean;
};

export function novoDescanso(alvo: number, titulo: string, agora: number, entreExercicios = false): EstadoDescanso {
  return { inicio: agora, alvo, titulo, pausadoEm: null, pausadoMs: 0, ...(entreExercicios ? { entreExercicios } : {}) };
}

// Tempo que fica gravado, em segundos: até o centésimo; de 10 min pra cima,
// só o segundo.
export function segundosParaGravar(ms: number): number {
  const seg = ms / 1000;
  return seg >= 600 ? Math.round(seg) : Math.round(seg * 100) / 100;
}

// Mostrador: até 1 min com centésimos (42,37); depois só o segundo (1:05).
export function mostrador(ms: number): string {
  if (ms < 60_000) {
    const c = Math.floor(ms / 10);
    return `${Math.floor(c / 100)},${String(c % 100).padStart(2, "0")}`;
  }
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// Tempo de descanso que conta (sem as pausas), em ms.
export function passouMs(e: EstadoDescanso, agora: number): number {
  return Math.max(0, (e.pausadoEm ?? agora) - e.inicio - e.pausadoMs);
}

export function pausar(e: EstadoDescanso, agora: number): EstadoDescanso {
  return e.pausadoEm !== null ? e : { ...e, pausadoEm: agora };
}

export function continuar(e: EstadoDescanso, agora: number): EstadoDescanso {
  return e.pausadoEm === null ? e : { ...e, pausadoMs: e.pausadoMs + (agora - e.pausadoEm), pausadoEm: null };
}

// O que fica guardado no aparelho por sessão de treino: o cronômetro aberto
// e o descanso já encerrado que ainda vai junto com a próxima série.
export type DescansoSalvo = { timer: EstadoDescanso | null; pendente: number | null };

export function chaveDescanso(planoId: string, sessionKey: string): string {
  return `descanso:${planoId}:${sessionKey}`;
}

export const SEM_DESCANSO: DescansoSalvo = { timer: null, pendente: null };

// Passado esse tempo, não é mais descanso: o cronômetro some.
export const DESCANSO_MAX_MS = 3_600_000;

export function arrumarDescanso(v: unknown): DescansoSalvo {
  const d = (v ?? {}) as Partial<DescansoSalvo>;
  const timer = d.timer && Date.now() - d.timer.inicio <= DESCANSO_MAX_MS ? d.timer : null;
  return { timer, pendente: typeof d.pendente === "number" ? d.pendente : null };
}
