import { normalizarRotulo } from "./registros";

// Catálogo de exercícios: serve pra dizer o tipo do movimento (barra, halter,
// máquina...) e pra sugerir trocas parecidas.
//
// O "padrão" junta exercícios com os mesmos músculos principais, amplitude
// parecida e a mesma curva de esforço (onde o movimento pesa mais). Por isso
// agachamento e cadeira extensora, que treinam quadríceps, ficam separados:
// num pesa embaixo, no outro em cima.

export type Equipamento =
  | "barra"
  | "halter"
  | "kettlebell"
  | "livre"
  | "maquina"
  | "polia"
  | "smith"
  | "corporal"
  | "suspenso"
  | "elastico";

export const ROTULO_EQUIPAMENTO: Record<Equipamento, string> = {
  barra: "Livre com barra",
  halter: "Livre com halter",
  kettlebell: "Livre com kettlebell",
  livre: "Livre (anilha, bola, landmine)",
  maquina: "Máquina",
  polia: "Polia (cabo)",
  smith: "Barra guiada (Smith)",
  corporal: "Calistênico",
  suspenso: "Suspenso (TRX, argola)",
  elastico: "Elástico",
};

// Livre troca com livre, máquina com máquina, peso do corpo com peso do corpo.
const FAMILIA: Record<Equipamento, "livre" | "maquina" | "corporal" | "elastico"> = {
  barra: "livre",
  halter: "livre",
  kettlebell: "livre",
  livre: "livre",
  maquina: "maquina",
  polia: "maquina",
  smith: "maquina",
  corporal: "corporal",
  suspenso: "corporal",
  elastico: "elastico",
};

export const PADROES = {
  agachamento: "Agachamento: quadríceps e glúteo, pesa embaixo",
  afundo: "Agachamento em uma perna: quadríceps e glúteo",
  extensao_joelho: "Extensão de joelho: quadríceps isolado, pesa em cima",
  dobradica: "Dobradiça de quadril: posterior e glúteo, pesa no alongamento",
  ponte: "Extensão de quadril: glúteo, pesa em cima",
  flexao_joelho: "Flexão de joelho: posterior de coxa isolado",
  abducao: "Abdução de quadril: glúteo médio",
  aducao: "Adução de quadril: adutores",
  flexor_quadril: "Flexão de quadril: iliopsoas e reto femoral",
  panturrilha_pe: "Panturrilha com joelho estendido: gastrocnêmio",
  panturrilha_sentado: "Panturrilha com joelho dobrado: sóleo",
  tibial: "Dorsiflexão: tibial anterior",
  empurrar_reto: "Empurrar na horizontal: peitoral, tríceps e ombro",
  empurrar_inclinado: "Empurrar inclinado: peitoral superior e ombro",
  empurrar_baixo: "Empurrar para baixo: peitoral inferior e tríceps",
  crucifixo: "Adução de ombro: peitoral isolado",
  empurrar_alto: "Empurrar acima da cabeça: ombro e tríceps",
  elevacao_lateral: "Elevação lateral: deltoide médio",
  elevacao_frontal: "Elevação frontal: deltoide anterior",
  deltoide_posterior: "Abdução horizontal: deltoide posterior",
  manguito: "Rotação de ombro: manguito rotador",
  remada: "Puxar na horizontal: dorsais e romboides",
  puxada: "Puxar na vertical: grande dorsal",
  pullover: "Extensão de ombro: grande dorsal isolado",
  trapezio: "Elevação de ombros: trapézio",
  biceps: "Flexão de cotovelo: bíceps",
  biceps_neutro: "Flexão de cotovelo com pegada neutra ou pronada: braquial e antebraço",
  triceps: "Extensão de cotovelo com braço ao lado do corpo: tríceps",
  triceps_alto: "Extensão de cotovelo com braço elevado: cabeça longa do tríceps",
  antebraco: "Punho e pegada: antebraço",
  abdominal: "Flexão de tronco: reto abdominal",
  abdominal_infra: "Elevação de pernas: reto abdominal e flexores do quadril",
  core_frontal: "Estabilidade frontal: segurar a coluna sem arquear",
  core_lateral: "Flexão lateral e estabilidade lateral: oblíquos e quadrado lombar",
  core_rotacao: "Rotação e antirrotação: oblíquos",
  lombar: "Extensão de tronco: eretores da espinha",
  olimpico: "Levantamento olímpico: potência do corpo todo",
  balistico: "Balístico de quadril: potência de glúteo e posterior",
  salto: "Salto: potência e elasticidade de perna",
  arremesso: "Arremesso: potência de tronco e braço",
  carregamento: "Carregar e empurrar: pegada, tronco e perna",
  condicionamento: "Condicionamento: corpo todo",
} as const;

export type Padrao = keyof typeof PADROES;
export type ExercicioCatalogo = { nome: string; equipamento: Equipamento; padrao: Padrao };

const LISTA: Record<Padrao, Partial<Record<Equipamento, string[]>>> = {
  agachamento: {
    barra: ["Agachamento livre com barra", "Agachamento frontal com barra", "Agachamento com barra baixa", "Agachamento no caixote com barra", "Agachamento com pausa", "Agachamento acima da cabeça (overhead)", "Agachamento sumô com barra", "Agachamento Zercher"],
    halter: ["Agachamento goblet com halter", "Agachamento com halteres ao lado do corpo", "Agachamento sumô com halter", "Agachamento goblet com calcanhar elevado"],
    kettlebell: ["Agachamento goblet com kettlebell", "Agachamento frontal com dois kettlebells", "Agachamento sumô com kettlebell"],
    livre: ["Agachamento no landmine", "Agachamento com barra hexagonal"],
    maquina: ["Leg press inclinado (45°)", "Leg press horizontal", "Leg press vertical", "Hack machine", "Agachamento pêndulo", "Agachamento belt squat"],
    smith: ["Agachamento no Smith", "Agachamento frontal no Smith", "Agachamento hack no Smith"],
    corporal: ["Agachamento livre sem carga", "Agachamento sissy"],
    suspenso: ["Agachamento no TRX"],
    elastico: ["Agachamento com elástico"],
  },
  afundo: {
    barra: ["Afundo com barra", "Avanço (passada) com barra", "Agachamento búlgaro com barra", "Subida no caixote com barra", "Afundo reverso com barra"],
    halter: ["Afundo com halteres", "Avanço (passada) com halteres", "Agachamento búlgaro com halteres", "Subida no caixote com halteres", "Afundo reverso com halteres", "Afundo lateral com halter"],
    kettlebell: ["Agachamento búlgaro com kettlebell", "Afundo com kettlebell", "Afundo lateral com kettlebell"],
    maquina: ["Leg press unilateral", "Hack machine unilateral"],
    polia: ["Afundo na polia"],
    smith: ["Afundo no Smith", "Agachamento búlgaro no Smith"],
    corporal: ["Agachamento búlgaro sem carga", "Avanço (passada) sem carga", "Agachamento pistol", "Subida no caixote sem carga", "Descida lenta do caixote em uma perna"],
    suspenso: ["Agachamento búlgaro no TRX", "Agachamento pistol no TRX"],
  },
  extensao_joelho: {
    maquina: ["Cadeira extensora", "Cadeira extensora unilateral"],
    polia: ["Extensão de joelho na polia"],
    corporal: ["Nórdica reversa", "Agachamento na parede (isométrico)"],
    elastico: ["Extensão de joelho com elástico"],
  },
  dobradica: {
    barra: ["Levantamento terra", "Levantamento terra sumô", "Levantamento terra romeno", "Stiff com barra", "Good morning com barra", "Levantamento terra no déficit"],
    halter: ["Stiff com halteres", "Levantamento terra romeno com halteres", "Stiff unilateral com halter", "Levantamento terra romeno em base alternada com halteres"],
    kettlebell: ["Levantamento terra com kettlebell", "Stiff unilateral com kettlebell", "Levantamento terra romeno com kettlebell"],
    livre: ["Levantamento terra com barra hexagonal", "Stiff unilateral no landmine"],
    polia: ["Stiff na polia", "Extensão de quadril entre as pernas na polia (pull-through)"],
    smith: ["Stiff no Smith", "Levantamento terra romeno no Smith"],
    corporal: ["Stiff unilateral sem carga"],
    elastico: ["Good morning com elástico"],
  },
  ponte: {
    barra: ["Elevação de quadril com barra (hip thrust)", "Ponte de glúteo com barra"],
    halter: ["Elevação de quadril com halter", "Elevação de quadril unilateral com halter"],
    kettlebell: ["Ponte de glúteo com kettlebell"],
    maquina: ["Elevação de quadril na máquina", "Glúteo na máquina (coice)"],
    polia: ["Coice na polia (extensão de quadril)"],
    smith: ["Elevação de quadril no Smith"],
    corporal: ["Elevação de quadril unilateral", "Ponte de glúteo", "Ponte de glúteo com pés elevados", "Ponte de glúteo em borboleta (frog pump)"],
    elastico: ["Ponte de glúteo com elástico", "Coice com elástico"],
  },
  flexao_joelho: {
    halter: ["Flexão de joelho deitado com halter"],
    maquina: ["Mesa flexora", "Cadeira flexora", "Flexora em pé unilateral", "Mesa flexora unilateral", "Cadeira flexora excêntrica (desce com uma)"],
    polia: ["Flexão de joelho na polia"],
    corporal: ["Flexão nórdica", "Flexão nórdica adaptada", "Flexão de joelho na bola", "Flexão de joelho com deslizador", "Caminhada em ponte (hamstring walkout)"],
    suspenso: ["Flexão de joelho no TRX"],
    elastico: ["Flexão de joelho com elástico"],
  },
  abducao: {
    maquina: ["Cadeira abdutora", "Abdução de quadril em pé na máquina"],
    polia: ["Abdução de quadril na polia"],
    corporal: ["Abdução de quadril deitado de lado", "Abdução de quadril em quatro apoios"],
    elastico: ["Caminhada lateral com elástico", "Concha com elástico", "Abdução de quadril com elástico"],
  },
  aducao: {
    maquina: ["Cadeira adutora"],
    polia: ["Adução de quadril na polia"],
    corporal: ["Prancha Copenhagen", "Copenhagen dinâmico", "Adução com bola entre os joelhos"],
    elastico: ["Adução de quadril com elástico"],
  },
  flexor_quadril: {
    maquina: ["Flexão de quadril na máquina"],
    polia: ["Flexão de quadril na polia"],
    kettlebell: ["Flexão de quadril com kettlebell no pé"],
    corporal: ["Flexão de quadril em pé sem carga"],
    elastico: ["Flexão de quadril com elástico"],
  },
  panturrilha_pe: {
    barra: ["Panturrilha em pé com barra"],
    halter: ["Panturrilha em pé com halteres", "Panturrilha unilateral com halter"],
    maquina: ["Panturrilha em pé na máquina", "Panturrilha no leg press", "Panturrilha burrinho (donkey)"],
    smith: ["Panturrilha em pé no Smith"],
    corporal: ["Panturrilha em pé sem carga", "Panturrilha unilateral no degrau"],
  },
  panturrilha_sentado: {
    barra: ["Panturrilha sentado com barra nos joelhos"],
    halter: ["Panturrilha sentado com halter nos joelhos"],
    maquina: ["Panturrilha sentado na máquina"],
    smith: ["Panturrilha sentado no Smith"],
    corporal: ["Panturrilha com joelho dobrado (isometria)"],
  },
  tibial: {
    livre: ["Dorsiflexão com anilha"],
    maquina: ["Tibial na máquina"],
    corporal: ["Tibial em pé encostado na parede"],
    elastico: ["Dorsiflexão com elástico"],
  },
  empurrar_reto: {
    barra: ["Supino reto com barra", "Supino fechado com barra", "Supino no chão com barra", "Supino com pausa"],
    halter: ["Supino reto com halteres", "Supino no chão com halteres", "Supino neutro com halteres", "Supino unilateral com halter"],
    kettlebell: ["Supino no chão com kettlebell"],
    maquina: ["Supino na máquina", "Supino articulado (convergente)"],
    polia: ["Supino na polia em pé"],
    smith: ["Supino reto no Smith"],
    corporal: ["Flexão de braço", "Flexão de braço aberta", "Flexão de braço fechada", "Flexão de braço com joelhos no chão", "Flexão de braço com pausa", "Flexão de braço explosiva"],
    suspenso: ["Flexão de braço no TRX", "Flexão de braço nas argolas"],
    elastico: ["Flexão de braço com elástico", "Supino com elástico"],
  },
  empurrar_inclinado: {
    barra: ["Supino inclinado com barra"],
    halter: ["Supino inclinado com halteres", "Supino inclinado neutro com halteres"],
    livre: ["Supino em pé no landmine"],
    maquina: ["Supino inclinado na máquina"],
    smith: ["Supino inclinado no Smith"],
    corporal: ["Flexão de braço com pés elevados"],
  },
  empurrar_baixo: {
    barra: ["Supino declinado com barra"],
    halter: ["Supino declinado com halteres"],
    maquina: ["Supino declinado na máquina", "Mergulho na máquina", "Paralelas no gravitron"],
    corporal: ["Mergulho nas paralelas", "Mergulho no banco", "Flexão de braço com mãos elevadas"],
    suspenso: ["Mergulho nas argolas"],
  },
  crucifixo: {
    halter: ["Crucifixo reto com halteres", "Crucifixo inclinado com halteres"],
    maquina: ["Voador (peck deck)"],
    polia: ["Crucifixo na polia alta (crossover)", "Crucifixo na polia baixa", "Crucifixo na polia média"],
    suspenso: ["Crucifixo no TRX"],
    elastico: ["Crucifixo com elástico"],
  },
  empurrar_alto: {
    barra: ["Desenvolvimento em pé com barra", "Desenvolvimento sentado com barra", "Push press com barra", "Desenvolvimento por trás da nuca"],
    halter: ["Desenvolvimento em pé com halteres", "Desenvolvimento sentado com halteres", "Desenvolvimento Arnold", "Desenvolvimento unilateral com halter", "Push press com halteres"],
    kettlebell: ["Desenvolvimento com kettlebell", "Desenvolvimento com kettlebell invertido", "Push press com kettlebell"],
    livre: ["Desenvolvimento no landmine ajoelhado"],
    maquina: ["Desenvolvimento na máquina"],
    smith: ["Desenvolvimento no Smith"],
    corporal: ["Flexão pike", "Flexão em parada de mão"],
    elastico: ["Desenvolvimento com elástico"],
  },
  elevacao_lateral: {
    halter: ["Elevação lateral com halteres", "Elevação lateral inclinado com halter", "Elevação lateral sentado com halteres"],
    maquina: ["Elevação lateral na máquina"],
    polia: ["Elevação lateral na polia"],
    elastico: ["Elevação lateral com elástico"],
  },
  elevacao_frontal: {
    barra: ["Elevação frontal com barra"],
    halter: ["Elevação frontal com halteres"],
    livre: ["Elevação frontal com anilha"],
    polia: ["Elevação frontal na polia"],
    elastico: ["Elevação frontal com elástico"],
  },
  deltoide_posterior: {
    halter: ["Crucifixo inverso com halteres", "Crucifixo inverso no banco inclinado"],
    maquina: ["Crucifixo inverso na máquina"],
    polia: ["Puxada para o rosto (face pull)", "Crucifixo inverso na polia"],
    suspenso: ["Crucifixo inverso no TRX (Y e T)"],
    elastico: ["Puxada para o rosto com elástico", "Abertura com elástico (pull-apart)"],
  },
  manguito: {
    halter: ["Rotação externa deitado com halter", "Rotação externa a 90° com halter"],
    polia: ["Rotação externa na polia", "Rotação interna na polia"],
    elastico: ["Rotação externa com elástico", "Rotação interna com elástico"],
  },
  remada: {
    barra: ["Remada curvada com barra", "Remada curvada supinada", "Remada Pendlay", "Remada no banco com barra (seal row)"],
    halter: ["Remada unilateral com halter (serrote)", "Remada curvada com halteres", "Remada apoiada no banco inclinado com halteres"],
    kettlebell: ["Remada unilateral com kettlebell", "Remada renegada com kettlebell"],
    livre: ["Remada cavalinho no landmine"],
    maquina: ["Remada na máquina", "Remada cavalinho na máquina", "Remada articulada unilateral"],
    polia: ["Remada baixa na polia", "Remada baixa com pegada aberta", "Remada unilateral na polia"],
    smith: ["Remada curvada no Smith"],
    corporal: ["Remada invertida na barra"],
    suspenso: ["Remada no TRX", "Remada nas argolas"],
    elastico: ["Remada com elástico"],
  },
  puxada: {
    maquina: ["Puxada alta articulada", "Barra fixa no gravitron"],
    polia: ["Puxada alta", "Puxada alta com pegada neutra (triângulo)", "Puxada alta supinada", "Puxada alta unilateral"],
    corporal: ["Barra fixa pronada", "Barra fixa supinada", "Barra fixa neutra", "Barra fixa negativa (só a descida)", "Subida na corda"],
    elastico: ["Barra fixa com ajuda do elástico", "Puxada alta com elástico"],
  },
  pullover: {
    barra: ["Pullover com barra"],
    halter: ["Pullover com halter"],
    maquina: ["Pullover na máquina"],
    polia: ["Pullover na polia (braço estendido)"],
    elastico: ["Pullover com elástico"],
  },
  trapezio: {
    barra: ["Encolhimento com barra", "Remada alta com barra"],
    halter: ["Encolhimento com halteres", "Remada alta com halteres"],
    maquina: ["Encolhimento na máquina"],
    polia: ["Remada alta na polia"],
    smith: ["Encolhimento no Smith"],
  },
  biceps: {
    barra: ["Rosca direta com barra", "Rosca direta com barra W", "Rosca Scott com barra"],
    halter: ["Rosca direta com halteres", "Rosca alternada com halteres", "Rosca inclinada com halteres", "Rosca concentrada", "Rosca Scott com halter"],
    kettlebell: ["Rosca direta com kettlebell"],
    maquina: ["Rosca Scott na máquina"],
    polia: ["Rosca direta na polia", "Rosca unilateral na polia"],
    suspenso: ["Rosca no TRX"],
    elastico: ["Rosca direta com elástico"],
  },
  biceps_neutro: {
    barra: ["Rosca inversa com barra"],
    halter: ["Rosca martelo", "Rosca martelo cruzada"],
    polia: ["Rosca martelo na polia com corda", "Rosca inversa na polia"],
    elastico: ["Rosca martelo com elástico"],
  },
  triceps: {
    halter: ["Tríceps coice com halter"],
    maquina: ["Tríceps na máquina"],
    polia: ["Tríceps na polia com barra", "Tríceps na polia com corda", "Tríceps unilateral na polia", "Tríceps coice na polia"],
    corporal: ["Flexão diamante"],
    elastico: ["Tríceps com elástico"],
  },
  triceps_alto: {
    barra: ["Tríceps testa com barra", "Tríceps francês com barra"],
    halter: ["Tríceps testa com halteres", "Tríceps francês com halter", "Tríceps francês unilateral com halter"],
    polia: ["Tríceps francês na polia", "Tríceps testa na polia"],
    suspenso: ["Tríceps testa no TRX"],
  },
  antebraco: {
    barra: ["Rosca de punho com barra", "Rosca de punho inversa com barra"],
    halter: ["Rosca de punho com halter"],
    livre: ["Pinça com anilhas", "Rolo de punho"],
    corporal: ["Suspensão na barra"],
  },
  abdominal: {
    livre: ["Abdominal com anilha"],
    maquina: ["Abdominal na máquina"],
    polia: ["Abdominal na polia ajoelhado"],
    corporal: ["Abdominal curto (crunch)", "Abdominal completo (sit-up)", "Abdominal inclinado", "Abdominal remador", "Abdominal canivete", "Abdominal bicicleta", "Abdominal na bola", "Abdominal no GHD"],
  },
  abdominal_infra: {
    corporal: ["Abdominal suspenso (elevação de pernas na barra)", "Elevação de joelhos na barra", "Elevação de pernas nas paralelas", "Elevação de pernas deitado", "Abdominal infra no banco", "Pés na barra (toes to bar)"],
    suspenso: ["Abdominal infra no TRX"],
  },
  core_frontal: {
    livre: ["Roda abdominal"],
    barra: ["Rolamento com barra (rollout)"],
    corporal: ["Prancha frontal", "Prancha com braços estendidos", "Prancha com toque no ombro", "Hollow", "Inseto morto (dead bug)", "Cão e pássaro (bird dog)", "Escalador"],
    suspenso: ["Prancha no TRX"],
  },
  core_lateral: {
    halter: ["Flexão lateral com halter"],
    polia: ["Flexão lateral na polia"],
    corporal: ["Prancha lateral", "Prancha lateral dinâmica", "Abdominal lateral no banco romano", "Abdominal oblíquo no chão"],
  },
  core_rotacao: {
    livre: ["Giro russo com anilha", "Rotação no landmine"],
    kettlebell: ["Levantamento turco", "Moinho com kettlebell"],
    polia: ["Pallof press na polia", "Lenhador na polia"],
    corporal: ["Giro russo sem carga"],
    elastico: ["Pallof press com elástico"],
  },
  lombar: {
    livre: ["Extensão lombar com anilha"],
    maquina: ["Extensão lombar na máquina"],
    corporal: ["Extensão lombar no banco romano", "Dorsal no GHD", "Superman", "Hiperextensão reversa"],
  },
  olimpico: {
    barra: ["Arranco (snatch)", "Arranco em suspensão", "Arranco de potência", "Arremesso olímpico (clean and jerk)", "Arremesso de potência (power clean)", "Clean em suspensão", "Puxada alta de arranco", "Puxada de clean", "Jerk"],
    halter: ["Arranco unilateral com halter", "Clean com halteres"],
    kettlebell: ["Arranco com kettlebell", "Clean com kettlebell", "Clean e desenvolvimento com kettlebell"],
  },
  balistico: {
    halter: ["Swing com halter"],
    kettlebell: ["Swing com kettlebell", "Swing unilateral com kettlebell", "Swing americano com kettlebell"],
  },
  salto: {
    barra: ["Agachamento com salto com barra"],
    halter: ["Agachamento com salto com halteres"],
    livre: ["Salto com barra hexagonal"],
    corporal: ["Salto no caixote", "Salto com contramovimento", "Salto sobre barreiras", "Salto sobre barreirinhas", "Salto rã", "Salto em distância parado", "Salto em profundidade (drop jump)", "Salto alternado (bounding)", "Salto em uma perna", "Salto de afundo alternado", "Saltito de tornozelo (pogo)", "Pular corda"],
  },
  arremesso: {
    livre: ["Arremesso de medicine ball na parede", "Arremesso de medicine ball no chão (slam)", "Arremesso de medicine ball lateral", "Arremesso de medicine ball para trás", "Agachamento com arremesso (wall ball)"],
  },
  carregamento: {
    barra: ["Caminhada com barra acima da cabeça"],
    halter: ["Caminhada do fazendeiro com halteres", "Caminhada da mala com halter"],
    kettlebell: ["Caminhada do fazendeiro com kettlebell", "Caminhada com kettlebell acima da cabeça"],
    livre: ["Empurrar trenó", "Puxar trenó"],
  },
  condicionamento: {
    barra: ["Thruster com barra"],
    halter: ["Thruster com halteres"],
    livre: ["Corda naval"],
    corporal: ["Burpee", "Polichinelo", "Caminhada do urso"],
    maquina: ["Remo ergômetro", "Bicicleta ergométrica", "Air bike", "Elíptico", "Escada ergométrica", "Esqui ergômetro"],
  },
};

export const CATALOGO: ExercicioCatalogo[] = (Object.keys(LISTA) as Padrao[]).flatMap((padrao) =>
  (Object.keys(LISTA[padrao]) as Equipamento[]).flatMap((equipamento) =>
    (LISTA[padrao][equipamento] ?? []).map((nome) => ({ nome, equipamento, padrao })),
  ),
);

// Reconhecer o padrão de um nome escrito pelo treinador. A primeira regra que
// casa vale, então as mais específicas vêm antes.
const REGRAS: [RegExp, Padrao][] = [
  [/copenhagen|adutor|aducao/, "aducao"],
  [/abdutor|abducao|caminhada lateral|concha/, "abducao"],
  [/snatch|arranco|clean|arremesso (de potencia|olimpico)|\bjerk\b/, "olimpico"],
  [/medicine ?ball|\bslam\b|wall ?ball/, "arremesso"],
  [/swing/, "balistico"],
  [/\bsalt(o|os|ito|itos)\b|\bjump|pliometr|bounding|\bpogo\b|pular corda/, "salto"],
  [/fazendeiro|farmer|\btreno\b|sled|acima da cabeca.*caminhada|caminhada (com|da mala)/, "carregamento"],
  [/prancha lateral|abdominal lateral|flexao lateral|obliquo/, "core_lateral"],
  [/pallof|giro russo|russian|lenhador|rotacao no landmine|turco|moinho/, "core_rotacao"],
  [/prancha|hollow|dead ?bug|bird ?dog|roda abdominal|rollout|escalador/, "core_frontal"],
  [/abdominal suspenso|abdominal infra|elevacao de (pernas|joelhos)|toes to bar/, "abdominal_infra"],
  [/abdominal|abdominais|crunch|sit[- ]?up|canivete/, "abdominal"],
  [/lombar|superman|hiperextensao|dorsal no ghd|dorsal.*solo/, "lombar"],
  [/hip thrust|elevacao (de )?(quadril|pelvica)|\bponte\b|(?<!triceps )coice|gluteo/, "ponte"],
  [/nordica reversa/, "extensao_joelho"],
  [/nordica|flexora|flexao de joelho|hamstring/, "flexao_joelho"],
  [/extensora|extensao de joelho|wall ?sit|agachamento na parede/, "extensao_joelho"],
  [/stiff|terra|good ?morning|romeno|\brdl\b|deadlift|pull-?through/, "dobradica"],
  [/afundo|avanco|passada|bulgaro|pistol|step ?up|(subida|descida).*(caixote|banco)|lunge|(leg press|hack).*unilateral/, "afundo"],
  [/panturrilha.*(sentad|joelho dobrado)|soleo/, "panturrilha_sentado"],
  [/panturrilha|gemeos|flexao plantar/, "panturrilha_pe"],
  [/tibial|dorsiflexao/, "tibial"],
  [/flexao de quadril/, "flexor_quadril"],
  [/agachamento|leg ?press|\bhack\b|squat/, "agachamento"],
  [/elevacao lateral/, "elevacao_lateral"],
  [/elevacao frontal/, "elevacao_frontal"],
  [/crucifixo inverso|voador inverso|face ?pull|puxada para o rosto|pull-?apart|deltoide posterior/, "deltoide_posterior"],
  [/manguito|rotacao (externa|interna)/, "manguito"],
  [/encolhimento|remada alta|trapezio/, "trapezio"],
  [/remada|serrote|\brow\b/, "remada"],
  [/pullover|pulldown/, "pullover"],
  [/puxada|barra fixa|pull-? ?ups?|chin-? ?ups?|subida na corda/, "puxada"],
  [/crucifixo|voador|peck ?deck|crossover|cross over/, "crucifixo"],
  [/triceps (testa|frances)/, "triceps_alto"],
  [/triceps|diamante/, "triceps"],
  [/rosca de punho|antebraco|pinca|rolo de punho|suspensao na barra/, "antebraco"],
  [/martelo|rosca inversa/, "biceps_neutro"],
  [/rosca|biceps/, "biceps"],
  [/paralelas|mergulho|\bdips?\b|declinado|maos elevadas/, "empurrar_baixo"],
  [/supino inclinado|supino em pe no landmine|flexao.*pes elevados/, "empurrar_inclinado"],
  [/desenvolvimento|push press|militar|overhead press|pike|parada de mao/, "empurrar_alto"],
  [/supino|flexao de braco|flexao (aberta|fechada)|\bflexoes\b|push-? ?ups?|chest press/, "empurrar_reto"],
  [/thruster|burpee|polichinelo|corda naval|air ?bike|remo ergometro|ergometric|eliptico/, "condicionamento"],
];

// Equipamento dito no próprio nome.
const REGRAS_EQUIPAMENTO: [RegExp, Equipamento][] = [
  [/sem carga/, "corporal"],
  [/smith|barra guiada/, "smith"],
  [/kettlebell|\bktbl\b|\bkb\b/, "kettlebell"],
  [/halter|dumbbell/, "halter"],
  [/elastico|mini ?band/, "elastico"],
  [/\btrx\b|argola/, "suspenso"],
  [/polia|\bcabo\b|crossover|cross over/, "polia"],
  [/maquina|cadeira|mesa flexora|leg ?press|\bhack\b|gravi?tron|articulad|peck ?deck|voador|ergometr/, "maquina"],
  [/barra fixa|barreir|paralelas/, "corporal"],
  [/landmine|anilha|medicine|hexagonal|\btreno\b/, "livre"],
  [/\bbarra\b/, "barra"],
  [/flexao (de braco|aberta|fechada)|nordica|quadril unilateral/, "corporal"],
];

// O que cada padrão costuma usar quando o nome não diz nada.
const EQUIPAMENTO_COMUM: Partial<Record<Padrao, Equipamento>> = {
  olimpico: "barra",
  salto: "corporal",
  abdominal: "corporal",
  abdominal_infra: "corporal",
  core_frontal: "corporal",
  core_lateral: "corporal",
  lombar: "corporal",
  balistico: "kettlebell",
  arremesso: "livre",
  carregamento: "livre",
};

const POR_NOME = new Map(CATALOGO.map((e) => [normalizarRotulo(e.nome), e]));

export function identificarExercicio(nome: string): { equipamento: Equipamento | null; padrao: Padrao | null } {
  const limpo = normalizarRotulo(nome);
  const exato = POR_NOME.get(limpo);
  if (exato) return { equipamento: exato.equipamento, padrao: exato.padrao };
  const padrao = REGRAS.find(([re]) => re.test(limpo))?.[1] ?? null;
  let equipamento = padrao ? (REGRAS_EQUIPAMENTO.find(([re]) => re.test(limpo))?.[1] ?? null) : null;
  if (!equipamento && padrao) {
    // Nome curto de um exercício conhecido ("Tríceps na polia", "Puxada"):
    // só vale se tudo que começa igual no catálogo usa o mesmo equipamento.
    const iguais = new Set(
      CATALOGO.filter((e) => e.padrao === padrao && normalizarRotulo(e.nome).startsWith(limpo)).map((e) => e.equipamento),
    );
    equipamento = iguais.size === 1 ? [...iguais][0] : (EQUIPAMENTO_COMUM[padrao] ?? null);
  }
  return { equipamento, padrao };
}

// Trocas parecidas: mesmo padrão de movimento e mesma família de equipamento
// (livre com livre, máquina com máquina). O mesmo equipamento vem primeiro.
export function exerciciosParecidos(nome: string): ExercicioCatalogo[] {
  const { equipamento, padrao } = identificarExercicio(nome);
  if (!padrao) return [];
  const limpo = normalizarRotulo(nome);
  return CATALOGO.filter(
    (e) =>
      e.padrao === padrao &&
      normalizarRotulo(e.nome) !== limpo &&
      (!equipamento || FAMILIA[e.equipamento] === FAMILIA[equipamento]),
  ).sort((a, b) => Number(b.equipamento === equipamento) - Number(a.equipamento === equipamento));
}

export function buscarNoCatalogo(texto: string, limite = 30): ExercicioCatalogo[] {
  const palavras = normalizarRotulo(texto).split(" ").filter(Boolean);
  if (palavras.length === 0) return [];
  return CATALOGO.filter((e) => {
    const alvo = normalizarRotulo(`${e.nome} ${ROTULO_EQUIPAMENTO[e.equipamento]}`);
    return palavras.every((p) => alvo.includes(p));
  }).slice(0, limite);
}
