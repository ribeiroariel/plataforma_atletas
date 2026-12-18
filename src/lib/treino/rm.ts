// Contas de força: 1RM estimado e montagem de barra.
//
// 1RM ESTIMADO — fórmula escolhida pela faixa de repetições (até a falha):
//   • até 10 reps ........ Brzycki (1993):        1RM = carga × 36 / (37 − reps)
//   • 11 a 20 reps ....... Mayhew et al. (1992):  1RM = 100 × carga / (52,2 + 41,9 × e^(−0,055 × reps))
//   • acima de 20 ........ Mayhew, mas marcada como pouco confiável
// Brzycki é a mais precisa com poucas repetições; Mayhew foi feita e validada
// com séries mais longas (é uma das poucas que passaram em validação cruzada).
//
// Fórmulas por exercício: EQUACOES_POR_EXERCICIO (abaixo) recebe equações
// específicas — ex.: as do Prof. João Moura (UFSM) — e, quando o exercício e a
// faixa de repetições batem, elas têm prioridade sobre as gerais.

export type EquacaoExercicio = {
  // Casa com o nome do exercício na planilha (sem acento, minúsculo).
  padrao: RegExp;
  // Faixa de repetições em que a equação foi validada.
  repsMin: number;
  repsMax: number;
  // 1RM a partir da carga levantada (kg) e das repetições até a falha.
  formula: (kg: number, reps: number) => number;
  fonte: string;
};

// Vazia por enquanto: entra aqui cada equação publicada, com a fonte.
export const EQUACOES_POR_EXERCICIO: EquacaoExercicio[] = [];

function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function equacaoDoExercicio(exercicio: string | undefined, reps: number): EquacaoExercicio | null {
  if (!exercicio) return null;
  const nome = semAcento(exercicio);
  return EQUACOES_POR_EXERCICIO.find((e) => e.padrao.test(nome) && reps >= e.repsMin && reps <= e.repsMax) ?? null;
}

// Quanto o 1RM é maior que a carga, pelas fórmulas gerais (carga × fator).
function fatorGeral(reps: number): number {
  if (reps <= 1) return 1;
  if (reps <= 10) return 36 / (37 - reps);
  // Na troca de fórmula (10 -> 11 reps) a curva não pode descer.
  return Math.max(36 / 27, 100 / (52.2 + 41.9 * Math.exp(-0.055 * reps)));
}

export type ConfiancaRM = "boa" | "media" | "baixa";

// Até 10 reps a estimativa é boa; 11–20, razoável; acima disso, só referência.
export function confiancaRM(reps: number): ConfiancaRM {
  if (reps <= 10) return "boa";
  if (reps <= 20) return "media";
  return "baixa";
}

export function nomeFormulaRM(reps: number, exercicio?: string): string {
  const especifica = equacaoDoExercicio(exercicio, reps);
  if (especifica) return especifica.fonte;
  return reps <= 10 ? "Brzycki" : "Mayhew";
}

// Carga máxima estimada para 1 repetição. "reps" são as repetições até a
// falha (quem treina com RIR deve somar as repetições de reserva antes).
export function estimar1RM(kg: number, reps: number, exercicio?: string): number {
  if (!(kg > 0) || !(reps >= 1)) return 0;
  if (reps === 1) return kg;
  const especifica = equacaoDoExercicio(exercicio, reps);
  if (especifica) return especifica.formula(kg, reps);
  return kg * fatorGeral(reps);
}

// O inverso: que carga dá "n" repetições até a falha para um dado 1RM.
// Equações específicas podem não ser proporcionais à carga, então resolve por
// busca binária (a estimativa sempre cresce com a carga).
export function cargaParaReps(umRM: number, reps: number, exercicio?: string): number {
  if (!(umRM > 0) || !(reps >= 1)) return 0;
  if (reps === 1) return umRM;
  if (!equacaoDoExercicio(exercicio, reps)) return umRM / fatorGeral(reps);
  let baixo = 0;
  let alto = umRM;
  for (let i = 0; i < 40; i++) {
    const meio = (baixo + alto) / 2;
    if (estimar1RM(meio, reps, exercicio) < umRM) baixo = meio;
    else alto = meio;
  }
  return (baixo + alto) / 2;
}

// Fração do 1RM que corresponde a "n" repetições até a falha (0–1).
export function percentualParaReps(reps: number, exercicio?: string): number {
  return cargaParaReps(100, reps, exercicio) / 100;
}

// Quantas repetições, em média, se espera conseguir com um percentual do 1RM.
export function repsEsperadas(percentual: number, exercicio?: string): number {
  if (percentual >= 100) return 1;
  let melhor = 1;
  let menorErro = Infinity;
  for (let r = 1; r <= 40; r++) {
    const erro = Math.abs(percentualParaReps(r, exercicio) * 100 - percentual);
    if (erro < menorErro) {
      menorErro = erro;
      melhor = r;
    }
  }
  return melhor;
}

export function arredondarCarga(kg: number, passo = 2.5): number {
  return Math.round(kg / passo) * passo;
}

// Anilhas disponíveis na academia (kg).
export const ANILHAS_PADRAO = [20, 15, 10, 5, 2.5];

export type Montagem = {
  // Anilhas de UM lado da barra, da maior pra menor (a maior vai mais perto
  // do centro).
  porLado: number[];
  // Carga que fica de fato na barra.
  montada: number;
  // Quanto a montagem passou da carga pedida (quando não fecha exato, arredonda
  // pra CIMA até a próxima carga possível). 0 = fechou exato.
  acima: number;
};

// Quais anilhas colocar de cada lado pra chegar numa carga total. Quando a
// conta não fecha com as anilhas que existem, sobe até a próxima carga que
// dá pra montar (ex.: 62 kg na barra de 20 -> 62,5 kg... e com só 2,5 como
// menor anilha, o passo é 5 kg: 62 -> 65).
export function montarBarra(cargaTotal: number, barra = 20, anilhas: number[] = ANILHAS_PADRAO): Montagem {
  const porLado: number[] = [];
  if (!(cargaTotal > barra)) return { porLado, montada: barra, acima: Math.max(0, barra - cargaTotal) };

  // Trabalha em gramas pra não acumular erro de vírgula.
  const ordenadas = [...anilhas].sort((x, y) => y - x);
  const menor = Math.round(ordenadas[ordenadas.length - 1] * 1000);
  const precisaPorLado = Math.round(((cargaTotal - barra) / 2) * 1000);
  let restante = Math.ceil(precisaPorLado / menor) * menor;

  for (const anilha of ordenadas) {
    const g = Math.round(anilha * 1000);
    while (restante >= g) {
      porLado.push(anilha);
      restante -= g;
    }
  }
  const montada = barra + 2 * porLado.reduce((t, x) => t + x, 0);
  return { porLado, montada, acima: Math.round((montada - cargaTotal) * 100) / 100 };
}

// Junta anilhas repetidas: [20, 20, 5] -> "2×20 + 5".
export function descreverAnilhas(porLado: number[]): string {
  if (porLado.length === 0) return "só a barra";
  const grupos = new Map<number, number>();
  for (const a of porLado) grupos.set(a, (grupos.get(a) ?? 0) + 1);
  return [...grupos.entries()]
    .map(([kg, n]) => `${n > 1 ? `${n}×` : ""}${String(kg).replace(".", ",")}`)
    .join(" + ");
}
