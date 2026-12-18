// Estado do cronômetro de descanso entre séries. Guarda instantes (e não
// "quantos segundos passaram") pra continuar certo se o celular bloquear a
// tela, o navegador pausar os timers ou a página recarregar.

export type EstadoDescanso = {
  inicio: number; // quando o descanso começou (ms)
  alvo: number; // descanso da planilha, em segundos (meta)
  titulo: string;
  pausadoEm: number | null; // quando foi pausado (ms), se está pausado
  pausadoMs: number; // total já passado em pausa (ms)
};

export function novoDescanso(alvo: number, titulo: string, agora: number): EstadoDescanso {
  return { inicio: agora, alvo, titulo, pausadoEm: null, pausadoMs: 0 };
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

export function lerDescanso(chave: string): DescansoSalvo {
  try {
    const bruto = localStorage.getItem(chave);
    if (!bruto) return { timer: null, pendente: null };
    const v = JSON.parse(bruto) as DescansoSalvo;
    // Descanso aberto há mais de 1 h não é mais descanso: descarta.
    if (v.timer && Date.now() - v.timer.inicio > 3_600_000) return { timer: null, pendente: null };
    return { timer: v.timer ?? null, pendente: typeof v.pendente === "number" ? v.pendente : null };
  } catch {
    return { timer: null, pendente: null };
  }
}

export function gravarDescanso(chave: string, v: DescansoSalvo): void {
  try {
    if (!v.timer && v.pendente === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, JSON.stringify(v));
  } catch {
    // aparelho sem armazenamento (aba anônima etc.): segue só em memória
  }
}
