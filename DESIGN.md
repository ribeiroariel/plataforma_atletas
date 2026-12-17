# Guia visual — Plataforma de Treino

Base para qualquer mudança **visual** do site (cores, tipografia, layout,
animação, fotos, textos de tela). A parte funcional já está estabelecida:
este guia não pede migração de stack nem troca de fluxo de deploy.

Consolidado em 25/11/2026 a partir do site como está publicado, das
preferências que o Ariel já deu e de um briefing de design (NotebookLM) —
só a parte visual do briefing foi aproveitada.

---

## 1. Para quem e como é usado

- **Quem usa**: atletas que recebem planilha do Ariel (e de quem mais usar a
  plataforma) e o treinador. Não é um produto comercial.
- **Onde**: no celular, na academia ou na pista, entre uma série e outra —
  mão suada, pouco tempo, às vezes sol forte. O computador é secundário
  (mais usado pelo treinador).
- **Ideia central**: registrar o treino tem que ser rápido. "Anotar leva dois
  toques."

## 2. Identidade

### Cores (tokens em `src/app/globals.css`)

Paleta revista em 16–17/12/2026: o Ariel achou o preto dos blocos escuros
difícil de ler. Azul e grafite foram testados e recusados ("estranho"), e os
blocos escuros **voltaram para o preto**. O que mudou de vez: o texto
secundário ficou mais escuro, os textos claros sobre o preto ficaram mais
fortes e **saíram as listras diagonais** (`.raias`). Fundo escuro é liso:
nada de textura nem traços decorativos atravessando o conteúdo.

| Token | Hex | Uso |
|---|---|---|
| `pista` | `#0d0f12` | Fundo escuro (preto, liso): cabeçalhos, menu, placar, cartões de destaque (`bg-pista`) |
| `pista-2` / `pista-3` | `#1a1d23` / `#2a2e36` | Camadas e hover sobre o preto |
| `ink` | `#10151c` | **Só texto** (títulos e texto principal sobre fundo claro) |
| `bone` | `#f7f5f0` | Fundo das páginas (papel cru, nunca branco puro) |
| `ash` | `#dcd8cd` | Bordas, divisórias, trilhos de progresso |
| `tartan` | `#e6411a` | **Único acento**: ação principal, item ativo, destaque |
| `tartan-claro` | `#ff7a50` | O laranja como **texto** sobre o preto (aplicado sozinho em `.bg-pista .text-tartan`) |
| `sinal` | `#ffc83d` | Avisos, recordes, semana leve — pontual, nunca decorativo |
| `ok` / `ok-claro` | `#17804f` / `#6ad7a2` | Concluído / registrado (o claro é o texto verde sobre o preto) |
| `erro` | `#c2182b` | Erro, treino perdido, dor alta |
| `cinza` | `#535a65` | Texto secundário (≈ 6,5:1 sobre `bone`) |

Regras:
- Uma página tem **um** laranja dominante (o botão ou o item ativo). Se tudo
  for laranja, nada é.
- Verde só significa "feito". Amarelo só significa "atenção". Não usar essas
  cores como enfeite.
- Fundo preto liso nos cabeçalhos (sem listras, sem textura); conteúdo sobre `bone`.
  Não voltar a usar preto puro em área grande.

### Tipografia

Revista em 16/12/2026: a Big Shoulders (títulos) e a IBM Plex Mono
(rótulos, "Seu recorde", datas) pareciam "manuscritas" e cansavam a leitura.

- **Barlow Semi Condensed** (`font-display`, caixa alta nos títulos de
  seção, peso 700–900): títulos e **todos os números grandes** (cargas,
  placar, cronômetro).
- **Inter** (`font-body`): texto corrido, botões, formulários, e também os
  rótulos `.rotulo` (12 px, peso 600, caixa alta, espaçamento 0,08em) e os
  números pequenos `.tabular-data`.
- Sem fonte mono. Números sempre com `tabular-nums` pra não "dançarem"
  quando mudam (já vem em `.font-display`, `.rotulo` e `.tabular-data`).

### Formas

- Cartões: `rounded-2xl`, fundo branco, `ring-1 ring-ash` (não sombra pesada).
- Botões principais: altura mínima 48–56 px, cantos `rounded-xl` ou pílula.
- Ícones do menu: grade de 24, traço 1,75, pontas arredondadas, com parte
  "cheia" que acende no item ativo (`src/components/layout/iconesNav.tsx`).

## 3. Regras de uso em campo (celular)

- Área de toque mínima de **48 × 48 px** em tudo que se toca durante o
  treino (+/−, ✓, abas de dia, cronômetro).
- Campos de carga com número grande (`text-2xl` display) e teclado numérico
  (`inputMode`).
- O que se usa no treino fica ao alcance do polegar: barra de abas embaixo
  no celular, menu lateral só no computador.
- Contraste alto o bastante pra ler no sol: texto secundário nunca mais
  claro que `cinza` sobre `bone`, nem abaixo de `white/70` sobre `pista`.
- Texto de leitura nunca menor que 12 px (`text-xs`); 10–11 px só em
  marcações bem curtas (ex.: o intervalo embaixo do "S2").

## 4. Movimento

- Sutil e com propósito: algo surge ao entrar na tela (`Revelar`), uma série
  confirmada "carimba" (`animate-carimbo`), anilhas deslizam na barra.
- **Uma** interação de destaque por área, não várias competindo.
- Nada se mexe sozinho sem motivo. A faixa rolando de palavras foi tirada a
  pedido do Ariel ("artificial demais") — não voltar com letreiro em loop.
- Sempre respeitar `prefers-reduced-motion` (já tratado em `globals.css`).

## 5. Fotos

- **Só fotos dos atletas** (sem fotos do Ariel) — pedido explícito.
- Toda foto entra por `src/lib/fotos.ts` com o **ponto de foco** (onde está o
  atleta) e é exibida com `FotoFoco`, que mantém o atleta no centro em
  qualquer formato de quadro. Ao adicionar foto: cortar faixas/logos de
  evento, converter pra `.webp`, definir o foco e conferir no celular.
- Fotos de fundo sempre com gradiente escuro por cima pra o texto ler.

## 6. Tom dos textos

- Simples e direto, de treinador pra atleta. **Poucas frases de efeito**: o
  Ariel pediu pra tirar slogans ("O treino é seu. O registro também.") e o
  tom comercial.
- Não falar "os atletas do Ariel" — a plataforma serve pra quem registra
  treino, em geral.
- O título da abertura ("Treino feito é treino anotado.") foi aprovado e
  fica. Sobretítulo: "Plataforma de treino".
- Rótulos de botão dizem a ação: "Concluir treino", "Repetir", "Registrar".

## 7. O que evitar (anti "cara de IA")

- Grade de três cartões iguais repetida página após página.
- Gradientes coloridos genéricos, brilhos, vidro fosco sem função.
- Ícones genéricos misturados de estilos diferentes.
- Emojis como ícone.
- Seções que só existem pra encher (depoimentos inventados, números de
  marketing).
- Texto em bloco sem ritmo: alternar número grande, rótulo curto e frase.

## 8. Componentes de referência

| Componente | Onde | Uso |
|---|---|---|
| Cabeçalho escuro (liso) | todas as páginas internas | sobretítulo `.rotulo` laranja + título display |
| `ExercicioCard` | `components/treino/` | padrão de registro: chips da prescrição, séries com +/−, ✓ grande |
| `SessaoPainel` | `components/treino/` | placar ao vivo (exercícios, registros, kg somados) |
| `TimerDescanso` | `components/treino/` | cronômetro de intervalo flutuante sobre a barra de abas: abre ao gravar uma série, conta o tempo desde ela e usa o descanso da planilha como meta. Renderizado no `<body>` (portal): um `fixed` dentro de um contêiner animado com `transform` não fica preso à tela |
| `BarraAnilhas` | `components/ferramentas/` | desenho da barra, cores oficiais das anilhas |
| `FotoFoco` / `FotoRotativa` | `components/ui/` | fotos com o atleta centralizado |
| `Revelar` | `components/ui/` | entrada suave ao rolar |

## 9. Como fazer uma mudança visual

1. Olhar a tela atual no celular (375 px) e no computador antes de mexer.
2. Se a mudança for grande, descrever a proposta pro Ariel antes de
   codificar (ele aprova ou rejeita por item).
3. Reaproveitar tokens e componentes acima; criar cor ou fonte nova só se
   não houver equivalente.
4. Conferir na prévia local nos dois tamanhos, com movimento e sem.
5. Trabalhar num ramo novo e entregar o link do pull request pra ele
   publicar (ele faz o merge pelo botão do GitHub).
