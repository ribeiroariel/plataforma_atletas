// Tempos no formato que o atleta e o treinador usam na planilha: 3'28'',
// 52,3'' e 1h05'30''. Nada de "3,5 min" (minutos decimais) nem "208 s".
//
// Formatador ÚNICO do site: tela de treino, leitura da sessão, histórico,
// gráficos, marcas de prova e o relatório em PDF usam estas funções. O banco
// continua guardando "tempo" em minutos decimais (sem migração).

function doisDigitos(n: number): string {
  return String(n).padStart(2, "0");
}

// Segundos -> texto. minCasas: casas decimais mínimas dos segundos (2 para
// marcas de prova, que se escrevem com centésimos). Mostra no máximo 2.
//   52.3 -> 52,3''   208 -> 3'28''   75.3 -> 1'15,3''   3930 -> 1h05'30''
export function formatarTempo(segundos: number, minCasas = 0): string {
  if (!Number.isFinite(segundos) || segundos < 0) return "—";
  // Arredonda nos centésimos antes de quebrar em h/min/s: 3,4666… min vira
  // 208,00 s e não 207,99.
  const total = Math.round(segundos * 100) / 100;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total - h * 3600) / 60);
  const s = Math.round((total - h * 3600 - m * 60) * 100) / 100;
  const textoSeg = s.toLocaleString("pt-BR", {
    minimumIntegerDigits: h || m ? 2 : 1,
    minimumFractionDigits: minCasas,
    maximumFractionDigits: 2,
  });
  if (h) return `${h}h${doisDigitos(m)}'${textoSeg}''`;
  if (m) return `${m}'${textoSeg}''`;
  return `${textoSeg}''`;
}

// Minutos decimais (como o banco guarda) -> texto. 3,4666 -> 3'28''.
export function formatarMinutos(minutos: number, minCasas = 0): string {
  return formatarTempo(minutos * 60, minCasas);
}

// Valor com unidade, tratando "min" como tempo: (125,5, "min") -> 2h05'30''.
export function formatarComUnidade(valor: number, unidade: string): string {
  if (unidade === "min") return formatarMinutos(valor);
  return `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${unidade}`;
}

// Texto digitado -> segundos. Aceita 3:28, 3'28, 3'28'', 3’28”, 1:15,3,
// 1:05:30, 52,3'', 45' e 52,3s. Um número sem marca vale como `semMarca`
// ("seg" nos tiros curtos, "min" em corrida longa).
export function lerTempo(texto: string, semMarca: "seg" | "min"): number | null {
  const t = texto
    .trim()
    .toLowerCase()
    .replace(/[’′´`]/g, "'")
    .replace(/[”″“]/g, '"')
    .replace(/''/g, '"')
    .replace(/\s+/g, "");
  if (!t) return null;
  const num = (v: string) => Number(v.replace(",", "."));
  const seg = String.raw`(\d{1,2}(?:[.,]\d+)?)`;

  const hms = t.match(new RegExp(String.raw`^(\d+)(?::|h)(\d{1,2})(?::|')${seg}"?$`));
  if (hms) {
    const s = num(hms[3]);
    if (Number(hms[2]) < 60 && s < 60) return Number(hms[1]) * 3600 + Number(hms[2]) * 60 + s;
    return null;
  }
  const ms = t.match(new RegExp(String.raw`^(\d+)[:']${seg}"?$`));
  if (ms) {
    const s = num(ms[2]);
    return s < 60 ? Number(ms[1]) * 60 + s : null;
  }
  const soSeg = t.match(/^(\d+(?:[.,]\d+)?)(?:"|s|seg)$/);
  if (soSeg) return num(soSeg[1]);
  const soMin = t.match(/^(\d+(?:[.,]\d+)?)(?:'|min|m)$/);
  if (soMin) return num(soMin[1]) * 60;
  const nu = t.match(/^\d+(?:[.,]\d+)?$/);
  if (nu) return semMarca === "min" ? num(t) * 60 : num(t);
  return null;
}
