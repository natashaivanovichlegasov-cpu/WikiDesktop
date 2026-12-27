export interface GrammarRuleItem {
  title: string;
  rule: string;
  examples: string[];
}

export interface ConfusedPairItem {
  pair: string;
  distinction: string;
  examples: string[];
}

export interface FigureOfSpeechItem {
  name: string;
  definition: string;
  example: string;
  lookupWord?: string;
}

export const ACCENTUATION_RULES: GrammarRuleItem[] = [
  {
    title: 'Oxítonas',
    rule: 'Acentuam-se as terminadas em a(s), e(s), o(s), em, ens e os ditongos abertos éi(s), éu(s), ói(s).',
    examples: ['sofá', 'café', 'cipó', 'também', 'parabéns', 'papéis', 'chapéu', 'herói'],
  },
  {
    title: 'Paroxítonas',
    rule: 'Acentuam-se as terminadas em l, n, r, x, i(s), u(s), um, uns, ã(s), ão(s), ps e ditongo crescente. Não se acentuam mais os ditongos abertos ei e oi em paroxítonas.',
    examples: ['fácil', 'hífen', 'caráter', 'tórax', 'táxi', 'bônus', 'álbum', 'órfão', 'história', 'ideia (sem acento)', 'jiboia (sem acento)'],
  },
  {
    title: 'Proparoxítonas',
    rule: 'Todas as palavras proparoxítonas recebem acento gráfico, sem exceção.',
    examples: ['lâmpada', 'médico', 'efêmero', 'crônica', 'zênite', 'âmago', 'oxímoro'],
  },
  {
    title: 'Hiatos (i e u)',
    rule: 'Acentuam-se o i e o u tônicos que formam hiato com vogal anterior, quando sozinhos na sílaba ou seguidos de s (exceto antes de nh). Após ditongo decrescente em paroxítonas, o acento caiu.',
    examples: ['saída', 'saúde', 'país', 'baú', 'rainha (sem acento)', 'feiura (sem acento)'],
  },
  {
    title: 'Trema e acento diferencial',
    rule: 'O trema foi abolido em palavras do português (permanece apenas em nomes próprios estrangeiros). Permanecem apenas diferenciais específicos: pôde/pode, pôr/por, têm/tem, vêm/vem.',
    examples: ['frequente', 'tranquilo', 'eloquência', 'ele pôde / ele pode', 'pôr o livro / por aqui'],
  },
];

export const HYPHEN_RULES: GrammarRuleItem[] = [
  {
    title: 'Vogais iguais: usa hífen',
    rule: 'Quando o prefixo termina com a mesma vogal que inicia o segundo elemento, emprega-se o hífen.',
    examples: ['micro-ondas', 'anti-inflamatório', 'contra-ataque', 'infra-estrutura → infraestrutura (vogais diferentes)'],
  },
  {
    title: 'Vogais diferentes: junta tudo',
    rule: 'Quando o prefixo termina com vogal diferente da vogal inicial do segundo elemento, une-se sem hífen.',
    examples: ['autoestima', 'autoescola', 'infraestrutura', 'semianalfabeto', 'extraoficial'],
  },
  {
    title: 'Prefixo terminado em vogal + r ou s',
    rule: 'Sem hífen, dobrando-se a consoante r ou s.',
    examples: ['ecossistema', 'microrregião', 'minissaia', 'antissocial', 'autorretrato', 'ultrassom'],
  },
  {
    title: 'Segundo elemento iniciado por h',
    rule: 'Usa-se hífen sempre que o segundo elemento começar com a letra h.',
    examples: ['anti-higiênico', 'pré-história', 'super-homem', 'semi-hidrográfico'],
  },
  {
    title: 'Prefixos tônicos e compostos',
    rule: 'Emprega-se hífen após pré-, pró-, pós- (tônicos), além-, aquém-, recém-, sem-, bem- (em adjetivos/substantivos) e vice-.',
    examples: ['pós-graduação', 'pró-reitor', 'recém-chegado', 'bem-vindo', 'vice-presidente', 'ex-diretor'],
  },
  {
    title: 'Locuções e espécies',
    rule: 'Em geral, locuções não levam hífen (dia a dia, fim de semana). Exceções consagradas e espécies botânicas/zoológicas mantêm hífen.',
    examples: ['dia a dia', 'fim de semana', 'ponto de vista', 'cor-de-rosa', 'água-de-colônia', 'beija-flor', 'bem-te-vi'],
  },
];

export const CONFUSED_PAIRS: ConfusedPairItem[] = [
  {
    pair: 'Por que / Porque / Por quê / Porquê',
    distinction: 'Separado sem acento em perguntas ou "pelo qual". Junto sem acento em respostas/explicações. Separado com acento antes de pausa/pontuação. Junto com acento quando substantivo ("o motivo").',
    examples: [
      'Por que você pesquisou esse verbete?',
      'Pesquisei porque queria conferir a etimologia.',
      'Você não revisou o texto, por quê?',
      'Não entendi o porquê da alteração.',
    ],
  },
  {
    pair: 'Há / A',
    distinction: '"Há" (verbo haver) indica tempo passado ou existência. "A" indica tempo futuro, distância ou funciona como artigo/preposição.',
    examples: [
      'O artigo foi revisado há três dias.',
      'A próxima reunião ocorrerá daqui a uma semana.',
    ],
  },
  {
    pair: 'Mas / Mais',
    distinction: '"Mas" é conjunção adversativa (equivale a porém, contudo). "Mais" indica adição ou intensidade (oposto de menos).',
    examples: [
      'O texto é breve, mas muito claro.',
      'Precisamos de mais exemplos neste verbete.',
    ],
  },
  {
    pair: 'Mal / Mau',
    distinction: '"Mal" opõe-se a "bem" (advérbio/substantivo/conjunção). "Mau" opõe-se a "bom" (adjetivo).',
    examples: [
      'O argumento foi mal formulado.',
      'Não há mau tempo que impeça a leitura.',
    ],
  },
  {
    pair: 'Onde / Aonde',
    distinction: '"Onde" indica lugar fixo ou permanência ("em que lugar"). "Aonde" indica movimento ou destino ("a que lugar").',
    examples: [
      'Onde fica a biblioteca municipal?',
      'Aonde você vai levar os manuscritos?',
    ],
  },
  {
    pair: 'Cessão / Sessão / Seção',
    distinction: '"Cessão" = ato de ceder. "Sessão" = período ou reunião com duração definida. "Seção" = parte, divisão ou departamento.',
    examples: [
      'A cessão do acervo foi registrada em ata.',
      'A sessão de cinema começa às 19h.',
      'Consulte a seção de etimologia.',
    ],
  },
  {
    pair: 'Eminente / Iminente',
    distinction: '"Eminente" significa ilustre, notável ou elevado. "Iminente" significa prestes a acontecer.',
    examples: [
      'Uma eminente pesquisadora abriu o colóquio.',
      'O temporal parecia iminente no horizonte.',
    ],
  },
  {
    pair: 'Ratificar / Retificar',
    distinction: '"Ratificar" significa confirmar ou validar. "Retificar" significa corrigir ou emendar um erro.',
    examples: [
      'A comissão decidiu ratificar a política editorial.',
      'É preciso retificar a data citada no rodapé.',
    ],
  },
  {
    pair: 'Ao encontro de / De encontro a',
    distinction: '"Ao encontro de" indica concordância ou favorabilidade. "De encontro a" indica oposição, choque ou contrariedade.',
    examples: [
      'A proposta vai ao encontro das necessidades do leitor.',
      'A medida foi de encontro ao consenso da equipe.',
    ],
  },
  {
    pair: 'Comprimento / Cumprimento',
    distinction: '"Comprimento" refere-se a extensão ou medida linear. "Cumprimento" significa saudação ou execução de dever/prazo.',
    examples: [
      'A mesa tem dois metros de comprimento.',
      'Agradeço o cumprimento rigoroso do cronograma.',
    ],
  },
];

export const FIGURES_OF_SPEECH: FigureOfSpeechItem[] = [
  {
    name: 'Metáfora',
    definition: 'Comparação implícita entre dois seres ou ideias sem uso de conectivo comparativo ("como", "tal qual").',
    example: '"O tempo é um rio silencioso."',
    lookupWord: 'metáfora',
  },
  {
    name: 'Metonímia',
    definition: 'Substituição de um termo por outro com o qual mantém relação próxima de sentido (autor pela obra, parte pelo todo, continente pelo conteúdo).',
    example: '"Li Machado de Assis durante as férias." (a obra do autor)',
  },
  {
    name: 'Antítese',
    definition: 'Aproximação de palavras ou expressões de sentido oposto para destacar o contraste entre elas.',
    example: '"A luz da aurora venceu o silêncio da noite."',
    lookupWord: 'antítese',
  },
  {
    name: 'Oxímoro',
    definition: 'Fusão de dois conceitos aparentemente contraditórios em uma mesma expressão sintética.',
    example: '"Silêncio ensurdecedor." · "Doce amargura."',
    lookupWord: 'oxímoro',
  },
  {
    name: 'Paradoxo',
    definition: 'Enunciado que desafia a lógica aparente para expressar uma ideia complexa ou poética.',
    example: '"Quanto mais sabemos, mais percebemos o quanto ignoramos."',
    lookupWord: 'paradoxo',
  },
  {
    name: 'Eufemismo',
    definition: 'Suavização de uma expressão considerada áspera, direta ou desagradável.',
    example: '"Ele não foi fiel aos fatos." (em vez de "ele mentiu")',
    lookupWord: 'eufemismo',
  },
  {
    name: 'Hipérbole',
    definition: 'Exagero intencional para enfatizar uma emoção, quantidade ou impressão.',
    example: '"Esperei uma eternidade na estação."',
  },
  {
    name: 'Prosopopeia (Personificação)',
    definition: 'Atribuição de ações, sentimentos ou fala humanas a seres inanimados ou elementos da natureza.',
    example: '"O vento sussurrava segredos entre os cedros."',
  },
  {
    name: 'Alegoria',
    definition: 'Sequência de metáforas e símbolos que representam uma ideia abstrata ao longo de uma cena ou narrativa.',
    example: '"A caverna platônica como retrato da ilusão e da busca pelo saber."',
    lookupWord: 'alegoria',
  },
  {
    name: 'Sinestesia',
    definition: 'Cruzamento poético de sensações pertencentes a sentidos diferentes (audição, visão, tato, olfato, paladar).',
    example: '"Uma voz aveludada preencheu a sala."',
  },
  {
    name: 'Aliteração & Assonância',
    definition: 'Repetição expressiva de sons consonantais (aliteração) ou vocálicos (assonância) para criar ritmo.',
    example: '"O rato roeu a roupa do rei de Roma."',
  },
];
