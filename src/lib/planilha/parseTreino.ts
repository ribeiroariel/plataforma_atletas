import * as XLSX from "xlsx";

const DIAS_SEMANA = [
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
  "domingo",
];

export type BlocoTexto =
  | { tipo: "subtitulo"; texto: string }
  | { tipo: "paragrafo"; texto: string }
  | { tipo: "item-numerado"; texto: string; detalhe: string[] }
  // colado: linha escrita como "-Exercício" (traço grudado na palavra).
  | { tipo: "item-lista"; texto: string; colado?: boolean }
  | { tipo: "total"; texto: string }
  // Divisor de turno: "1º período", "2º período – Rodagem"... Separa duas
  // sessões feitas no mesmo dia (ex.: musculação de manhã, rodagem à tarde).
  // Não é registrável, então não mexe nos índices dos exercícios.
  | { tipo: "periodo"; texto: string };

export type DiaSemana = { chave: string; dia: string; blocos: BlocoTexto[]; descanso: boolean };
// observacoes: texto da coluna "Observações" da linha da semana (recado da
// semana inteira, ex.: "3 sessões de alongamento"), fora dos dias.
export type SemanaTreino = { rotulo: string; dias: DiaSemana[]; observacoes?: string };
export type ModoSemana = {
  tipo: "semana";
  titulo: string;
  semanas: SemanaTreino[];
  legenda?: string;
};

export type BlocoSessao = {
  chave: string;
  numero: string;
  titulo: string;
  blocos: BlocoTexto[];
  parametros: string;
};
export type ModoBlocos = {
  tipo: "blocos";
  titulo: string;
  objetivo?: string;
  sessao: BlocoSessao[];
};

export type ModoGenerico = { tipo: "generico"; titulo: string; linhas: string[][] };

export type TreinoParseado = ModoSemana | ModoBlocos | ModoGenerico;

// Uma "unidade registrável" é o exercício dentro de uma sessão sobre o qual o
// atleta pode lançar um valor (kg/tempo/distância/pace). O itemIndex é estável:
// depende só da ordem dos blocos parseados, então a mesma planilha sempre gera
// os mesmos índices (usados como chave em exercise_logs).
//   rotulo  -> nome do exercício, usado para exibir na tela (mantido curto).
//   detalhe -> a linha de séries/reps/distância que ficou junto do item na
//              planilha (ex.: "4x8-10 | RIR 1-2 | desc.: 2-3min"), usada só
//              pra inferir a métrica plausível (sugerirMetrica.ts) — nunca
//              exibida sozinha.
//   preparo -> mobilidade, trote inicial, alongamento... escritos como texto
//              solto na planilha. Dá pra registrar, mas não é obrigatório pra
//              fechar o período.
//   original -> nome que está na planilha, quando o atleta trocou o exercício.
export type UnidadeRegistravel = {
  itemIndex: number;
  rotulo: string;
  detalhe?: string;
  preparo?: boolean;
  original?: string;
};

// Linha solta (não numerada) que descreve um tiro/intervalo de pista, ex.:
// "7x200m", "6x400m", "2x500m + 300m", ou com um rótulo antes do número
// ("Acelerações: 3x60m – 80, 85, 90%"). Planilhas de pista costumam colocar
// isso como parágrafo avulso sob um subtítulo tipo "SESSÃO PRINCIPAL:", não
// como item de lista numerada — sem esse reconhecimento extra, o tiro nunca
// vira uma unidade registrável. Sem âncora no início de propósito, pra
// pegar tanto "7x200m" quanto "Acelerações: 3x60m".
const PADRAO_INTERVALO_PISTA = /\d+(?:[.,]\d+)?\s*[x×]\s*\d+(?:[.,]\d+)?\s*(km|m)\b/i;

// Dada uma sessão (um DiaSemana no modo semana ou um BlocoSessao no modo
// blocos), devolve a lista de exercícios registráveis com itemIndex 0-based:
//  - cada bloco item-numerado (com sua linha de detalhe) ou item-lista, na
//    ordem em que aparece;
//  - cada parágrafo solto que pareça um tiro de pista (padrão NxDDDm);
//  - se a sessão não tiver nenhum item desses, a própria sessão vira UMA
//    unidade (itemIndex 0), rotulada pelo título/resumo dela.
//
// ÍNDICES ESTÁVEIS: os itens "colados" ("-Exercício", reconhecidos só mais
// tarde) são numerados numa faixa própria, a partir de 100, em vez de entrar
// na contagem 0, 1, 2... dos demais. Assim nenhum índice que já existia muda
// de dono e os registros antigos em exercise_logs continuam no exercício
// certo (inclusive o registro "geral" de índice 0 das sessões que antes não
// tinham nenhum item reconhecido).
export const INDICE_BASE_COLADO = 100;
// Mobilidade, trote inicial e parecidos (texto solto): faixa própria também,
// pelo mesmo motivo.
export const INDICE_BASE_PREPARO = 200;

const ATIVIDADE =
  "mobilidade|trotes?|caminhadas?|corridas?|rodagem|aquecimento|alongamentos?|desaquecimento|volta [àa] calma|soltura|libera[çc][ãa]o|educativos?|bicicleta|bike|esteira|el[ií]ptico|pular corda";
const RE_ATIVIDADE = new RegExp(`^(?:${ATIVIDADE})\\b`, "i");
const RE_QUANTO = /(\d+(?:[.,]\d+)?(?:\s*(?:-|a)\s*\d+)?\s*(?:min(?:utos?)?|km|voltas?|m|h)\b|\d+\s*['′’](?!['′’]))/i;

// "10 min de trote leve na esteira + 20 min de mobilidade" -> dois itens:
// "Trote leve na esteira" (10 min) e "Mobilidade" (20 min). Se algum pedaço
// não parecer atividade de preparo, a linha inteira continua sendo texto.
function partesDePreparo(texto: string): { rotulo: string; detalhe?: string }[] | null {
  const pedacos = texto.replace(/[;.]\s*$/, "").split(/\s+\+\s+/).map((p) => p.trim());
  const itens: { rotulo: string; detalhe?: string }[] = [];
  for (const pedaco of pedacos) {
    if (!pedaco || pedaco.length > 70) return null;
    const antes = pedaco.match(new RegExp(`^${RE_QUANTO.source}\\s*(?:de\\s+)?(.+)$`, "i"));
    const nome = (antes ? antes[2] : pedaco).trim();
    const contaVoltas = !!antes && /voltas?/i.test(antes[1]);
    if (!RE_ATIVIDADE.test(nome) && !contaVoltas) return null;
    let rotulo = nome;
    let detalhe = antes?.[1].trim();
    if (!detalhe) {
      const depois = nome.match(RE_QUANTO);
      if (depois) {
        detalhe = depois[1].trim();
        // "Mobilidade 10 min" -> "Mobilidade"; com mais texto em volta, fica inteiro.
        const semQuanto = nome.replace(depois[0], "").replace(/[\s:,–—-]+$/, "").trim();
        if (nome.endsWith(depois[0])) rotulo = semQuanto;
      }
    }
    if (contaVoltas && !RE_ATIVIDADE.test(nome)) rotulo = `Volta de ${nome}`;
    itens.push({ rotulo: rotulo[0].toUpperCase() + rotulo.slice(1), ...(detalhe ? { detalhe } : {}) });
  }
  return itens;
}

// "Stiff unilateral com halter: 2x4-5 cada perna, pausa 90'';" -> nome do
// exercício + a prescrição que vem depois dos dois-pontos.
function separarNomeEPrescricao(texto: string): { rotulo: string; detalhe?: string } {
  const limpo = texto.replace(/[;.]\s*$/, "").trim();
  const partes = limpo.match(/^([^:]{3,70}):\s+(.+)$/);
  return partes ? { rotulo: partes[1].trim(), detalhe: partes[2].trim() } : { rotulo: limpo };
}

export function unidadesRegistraveis(sessao: DiaSemana | BlocoSessao): UnidadeRegistravel[] {
  const itens = unidadesPorBloco(sessao).flat();
  return itens.length > 0 ? itens : [unidadeGeral(sessao)];
}

// As unidades de cada bloco de texto da sessão (lista vazia = só texto).
function unidadesPorBloco(sessao: DiaSemana | BlocoSessao): UnidadeRegistravel[][] {
  let legados = 0;
  let colados = 0;
  const porBloco = sessao.blocos.map((bloco): UnidadeRegistravel[] => {
    if (bloco.tipo === "item-numerado") {
      return [{ itemIndex: legados++, rotulo: bloco.texto, detalhe: bloco.detalhe.join(" ") }];
    }
    if (bloco.tipo === "item-lista") {
      const itemIndex = bloco.colado ? INDICE_BASE_COLADO + colados++ : legados++;
      return [{ itemIndex, ...separarNomeEPrescricao(bloco.texto) }];
    }
    if (bloco.tipo === "paragrafo" && PADRAO_INTERVALO_PISTA.test(bloco.texto.trim())) {
      return [{ itemIndex: legados++, rotulo: bloco.texto }];
    }
    return [];
  });
  // Sessão só de texto continua com o registro "geral" de antes.
  if (porBloco.every((u) => u.length === 0)) return porBloco;

  // A linha de resumo às vezes repete um item da lista ("10 min de trote" e,
  // embaixo, "-Trote: 10 min"): fica só o da lista.
  const jaNaLista = new Set(porBloco.flat().map((u) => normalizar(u.rotulo)));
  let preparos = 0;
  return porBloco.map((unidades, i) => {
    const bloco = sessao.blocos[i];
    // A primeira linha do dia é o título da sessão.
    if (unidades.length > 0 || bloco.tipo !== "paragrafo" || i === 0) return unidades;
    const partes = (partesDePreparo(bloco.texto.trim()) ?? []).filter((p) => !jaNaLista.has(normalizar(p.rotulo)));
    return partes.map((p) => ({
      itemIndex: INDICE_BASE_PREPARO + preparos++,
      ...p,
      preparo: true,
    }));
  });
}

function unidadeGeral(sessao: DiaSemana | BlocoSessao): UnidadeRegistravel {
  const fallback =
    "titulo" in sessao
      ? sessao.titulo
      : (sessao.blocos.find((b) => b.tipo === "paragrafo" || b.tipo === "subtitulo")?.texto ??
        sessao.dia);
  return { itemIndex: 0, rotulo: fallback };
}

// O "roteiro" de uma sessão: os blocos de texto na ordem da planilha, com os
// exercícios já casados com sua unidade registrável (mesmo itemIndex de
// unidadesRegistraveis — as duas funções PRECISAM concordar, é esse índice
// que vira chave em exercise_logs). Serve pra tela mostrar instrução e campo
// de registro juntos, em vez de listar o treino duas vezes.
export type ItemRoteiro =
  | { tipo: "texto"; bloco: BlocoTexto }
  | { tipo: "exercicio"; unidade: UnidadeRegistravel; detalhe: string[]; geral: boolean };

export function roteiroDaSessao(sessao: DiaSemana | BlocoSessao): ItemRoteiro[] {
  const porBloco = unidadesPorBloco(sessao);
  const itens: ItemRoteiro[] = [];

  sessao.blocos.forEach((bloco, i) => {
    for (const unidade of porBloco[i]) {
      itens.push({
        tipo: "exercicio",
        unidade,
        detalhe: bloco.tipo === "item-numerado" ? bloco.detalhe : unidade.detalhe ? [unidade.detalhe] : [],
        geral: false,
      });
    }
    if (porBloco[i].length === 0) itens.push({ tipo: "texto", bloco });
  });

  // Sessão sem nenhum item listado: a sessão inteira vira um registro só.
  if (porBloco.every((u) => u.length === 0)) {
    itens.push({ tipo: "exercicio", unidade: unidadeGeral(sessao), detalhe: [], geral: true });
  }
  return itens;
}

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

// "1º período", "2o periodo – Rodagem", "Segundo período:", "Período 2".
const RE_PERIODO = /^(?:(?:\d+\s*[ºª°o]?|primeiro|segundo|terceiro)\s+per[ií]odo|per[ií]odo\s+\d+)\b/i;

// Linha tipo "Cardio: Caminhada em esteira – 30min | 6-7km/h | ..." colada
// logo após uma lista numerada de musculação (sem numeração própria). Sem
// esse reconhecimento, ela cai no fallback de "não bate com nada" e vira
// detalhe do ÚLTIMO exercício numerado (ex.: grudada em "Supino inclinado –
// halteres"), fazendo o cardio virar texto descritivo de outro exercício em
// vez de um item registrável próprio — bug real visto nas planilhas da
// Bruna. Allowlist deliberadamente restrita (só atividades, não qualquer
// "Rótulo:") pra não confundir com notas de técnica tipo "Técnica: cotovelos
// altos...", que devem continuar como detalhe do exercício anterior.
const RE_ATIVIDADE_EXTRA = /^(cardio|sprint|corrida|caminhada|bicicleta|esteira)\s*:\s*(.+)/i;

export function parseCelula(textoOriginal: string): BlocoTexto[] {
  const linhas = String(textoOriginal ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim());

  const blocos: BlocoTexto[] = [];

  for (const linha of linhas) {
    if (!linha) continue;

    const itemNumerado = linha.match(/^(\d+)\.\s+(.*)/);
    const itemLista = linha.match(/^[•\-]\s+(.*)/);
    // "-Levantamento terra: ..." (traço grudado): também é um exercício. Só
    // não vale logo depois de um item numerado, onde uma linha assim costuma
    // ser observação de técnica daquele exercício.
    const itemColado = linha.match(/^[\-–—](\p{L}.*)/u);
    const anterior = blocos[blocos.length - 1];
    const total = /^total\s*:/i.test(linha);
    const subtitulo = linha.length < 40 && /:$/.test(linha) && !/\d/.test(linha);
    const atividadeExtra = RE_ATIVIDADE_EXTRA.test(linha);

    if (RE_PERIODO.test(linha)) {
      blocos.push({ tipo: "periodo", texto: linha.replace(/:$/, "").trim() });
    } else if (total) {
      blocos.push({ tipo: "total", texto: linha });
    } else if (itemNumerado) {
      blocos.push({ tipo: "item-numerado", texto: itemNumerado[2], detalhe: [] });
    } else if (itemLista) {
      blocos.push({ tipo: "item-lista", texto: itemLista[1] });
    } else if (itemColado && anterior?.tipo !== "item-numerado") {
      blocos.push({ tipo: "item-lista", texto: itemColado[1].trim(), colado: true });
    } else if (subtitulo) {
      blocos.push({ tipo: "subtitulo", texto: linha.replace(/:$/, "") });
    } else if (atividadeExtra) {
      blocos.push({ tipo: "item-lista", texto: linha });
    } else {
      const ultimo = blocos[blocos.length - 1];
      if (ultimo?.tipo === "item-numerado") {
        ultimo.detalhe.push(linha);
      } else {
        blocos.push({ tipo: "paragrafo", texto: linha });
      }
    }
  }

  return blocos;
}

function linhasDaAba(buffer: Buffer): string[][] {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const primeiraAba = workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_json<string[]>(primeiraAba, { header: 1, defval: "" });
}

// A maioria das planilhas tem o cabeçalho (Segunda..Domingo) logo na linha
// 1 (linha 0 é o título), mas algumas têm uma linha extra de metadados no
// meio (ex.: "FCmáx: 207 bpm | Z1: ..." antes do cabeçalho) — procura nas
// primeiras linhas em vez de exigir posição fixa, senão a planilha inteira
// cai no modo "generico" por causa de uma linha a mais no topo.
const LINHAS_MAX_BUSCA_CABECALHO = 6;

function indiceCabecalhoSemana(linhas: string[][]): number {
  for (let i = 1; i < Math.min(linhas.length, LINHAS_MAX_BUSCA_CABECALHO); i++) {
    const cabecalho = linhas[i]?.slice(1).map(normalizar) ?? [];
    const acertos = DIAS_SEMANA.filter((d) => cabecalho.includes(d));
    if (acertos.length >= 5) return i;
  }
  return -1;
}

function ehTabelaDeBlocos(linhas: string[][]): number {
  return linhas.findIndex((linha) => {
    const normalizada = linha.map(normalizar);
    return normalizada.includes("bloco") && normalizada.includes("descricao");
  });
}

function parseGradeDeSemana(linhas: string[][], indiceCabecalho: number): ModoSemana {
  const titulo = String(linhas[0]?.[0] ?? "Plano de treino");
  const cabecalho = linhas[indiceCabecalho] ?? [];
  const semanas: SemanaTreino[] = [];
  let legenda: string | undefined;
  let indiceSemana = 0;

  for (let i = indiceCabecalho + 1; i < linhas.length; i++) {
    const linha = linhas[i];
    const rotulo = String(linha[0] ?? "").trim();
    if (!rotulo) continue;
    if (/^legenda/i.test(rotulo)) {
      legenda = linha.join(" ").trim();
      continue;
    }

    const dias: DiaSemana[] = [];
    let observacoes: string | undefined;
    for (let col = 1; col < cabecalho.length; col++) {
      const conteudo = String(linha[col] ?? "").trim();
      // Coluna "Observações" não é dia: vira recado da semana. O índice da
      // coluna continua contando, então as chaves dos dias não mudam.
      if (normalizar(String(cabecalho[col] ?? "")).startsWith("observ")) {
        if (conteudo) observacoes = conteudo;
        continue;
      }
      const descanso = /^(descanso|folga|off|livre)\.?$/i.test(conteudo);
      dias.push({
        chave: `s${indiceSemana}-d${col}`,
        dia: String(cabecalho[col] ?? ""),
        blocos: descanso ? [] : parseCelula(conteudo),
        descanso,
      });
    }
    semanas.push({ rotulo, dias, observacoes });
    indiceSemana++;
  }

  return { tipo: "semana", titulo, semanas, legenda };
}

function parseTabelaDeBlocos(linhas: string[][], indiceCabecalho: number): ModoBlocos {
  const titulo = String(linhas[0]?.[0] ?? "Sessão de treino");
  const objetivo = linhas[1]?.[0] ? String(linhas[1][0]) : undefined;

  const sessao: BlocoSessao[] = [];
  for (let i = indiceCabecalho + 1; i < linhas.length; i++) {
    const [numero, descricaoTitulo, descricao, parametros] = linhas[i];
    if (!/^\d+$/.test(String(numero ?? "").trim())) continue;

    const blocosTexto = parseCelula(String(descricao ?? ""));
    const tituloColuna = String(descricaoTitulo ?? "").replace(/\n/g, " ").trim();
    const primeiraLinha = String(descricao ?? "").split("\n")[0]?.trim() ?? "";

    sessao.push({
      chave: `b${String(numero).trim()}`,
      numero: String(numero ?? ""),
      titulo: tituloColuna || primeiraLinha,
      blocos: blocosTexto,
      parametros: String(parametros ?? ""),
    });
  }

  return { tipo: "blocos", titulo, objetivo, sessao };
}

function parseGenerico(linhas: string[][]): ModoGenerico {
  return {
    tipo: "generico",
    titulo: String(linhas[0]?.[0] ?? "Plano de treino"),
    linhas: linhas.slice(1).filter((l) => l.some((c) => String(c).trim())),
  };
}

export function parseTreino(buffer: Buffer): TreinoParseado {
  const linhas = linhasDaAba(buffer);

  const indiceCabecalhoSemanal = indiceCabecalhoSemana(linhas);
  if (indiceCabecalhoSemanal >= 0) {
    return parseGradeDeSemana(linhas, indiceCabecalhoSemanal);
  }

  const indiceCabecalhoBlocos = ehTabelaDeBlocos(linhas);
  if (indiceCabecalhoBlocos >= 0) {
    return parseTabelaDeBlocos(linhas, indiceCabecalhoBlocos);
  }

  return parseGenerico(linhas);
}
