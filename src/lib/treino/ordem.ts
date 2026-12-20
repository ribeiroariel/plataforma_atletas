import type { ItemRoteiro, UnidadeRegistravel } from "@/lib/planilha/parseTreino";
import { sugerirMetricas } from "@/lib/planilha/sugerirMetrica";
import { detalheDe, type DetalhesMapa } from "./detalhes";
import { detectarNumeroSeries, registrosDoExercicio, type RegistroMapa } from "./registros";

// Quantas séries o exercício tem: o que o atleta decidiu ou, sem mudança, o
// que está na planilha.
export function seriesPrevistas(unidade: UnidadeRegistravel, series: number | null): number {
  return series ?? Math.max(1, detectarNumeroSeries(unidade.detalhe || unidade.rotulo));
}

// Exercício feito: todas as séries/tiros previstos registrados (ou, se é
// registro único — corrida, mobilidade —, um registro).
export function exercicioFeito(unidade: UnidadeRegistravel, salvos: Record<number, unknown>, series: number | null): boolean {
  const n = Object.keys(salvos).length;
  if (n === 0) return false;
  const opcao = sugerirMetricas(unidade.rotulo, unidade.detalhe).opcoes[0];
  const porSerie = opcao === "kg" || opcao === "corporal" || opcao === "tempo_seg";
  return !porSerie || n >= seriesPrevistas(unidade, series);
}

// Troca o nome do exercício pelo que o atleta fez no lugar.
export function comTrocas(roteiro: ItemRoteiro[], sessionKey: string, detalhes: DetalhesMapa): ItemRoteiro[] {
  return roteiro.map((item) => {
    if (item.tipo !== "exercicio" || item.geral) return item;
    const troca = detalheDe(detalhes, sessionKey, item.unidade.itemIndex).substituto;
    if (!troca) return item;
    return { ...item, unidade: { ...item.unidade, rotulo: troca.nome, original: item.unidade.rotulo } };
  });
}

// Põe os exercícios na ordem em que foram feitos: quem já começou sobe, na
// ordem do primeiro registro, e o resto segue a planilha. Títulos, textos e
// itens de preparo (mobilidade, trote) ficam onde estão, e a troca só
// acontece dentro do mesmo bloco da planilha.
export function naOrdemFeita(roteiro: ItemRoteiro[], sessionKey: string, registros: RegistroMapa): ItemRoteiro[] {
  const saida = [...roteiro];
  let vagas: number[] = [];

  const inicioDe = (item: ItemRoteiro): string | null => {
    if (item.tipo !== "exercicio") return null;
    const quando = Object.values(registrosDoExercicio(registros, sessionKey, item.unidade.itemIndex))
      .map((r) => r.criado)
      .filter((c): c is string => !!c)
      .sort();
    return quando[0] ?? null;
  };

  function fechar() {
    const itens = vagas.map((v) => ({ item: roteiro[v], inicio: inicioDe(roteiro[v]), v }));
    const feitos = itens.filter((x) => x.inicio).sort((a, b) => a.inicio!.localeCompare(b.inicio!) || a.v - b.v);
    const resto = itens.filter((x) => !x.inicio);
    [...feitos, ...resto].forEach((x, i) => (saida[vagas[i]] = x.item));
    vagas = [];
  }

  roteiro.forEach((item, i) => {
    if (item.tipo === "texto") {
      if (item.bloco.tipo === "periodo" || item.bloco.tipo === "subtitulo") fechar();
    } else if (!item.geral && !item.unidade.preparo) {
      vagas.push(i);
    }
  });
  fechar();
  return saida;
}
