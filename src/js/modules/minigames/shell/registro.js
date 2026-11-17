// Um registro por minigame: de onde vem o código, que classe ele exporta e
// os textos que o shell mostra antes de o jogo chegar. O código de cada jogo
// só é baixado quando a missão abre, então nada aqui importa o jogo direto.
//
// A lista de imagens e outros recursos fica no próprio jogo (export MANIFESTO).
//
// Campos de cada registro:
//   titulo, carregar, classe    o nome na tela e de onde vem o código
//   objetivo, comoJogar         a abertura, em uma frase cada
//   demo                        o gesto principal, animado (shell/demo.js)
//
// comoJogar e demo podem vir em dois sabores, { toque, teclado }: no celular e
// no tablet a abertura fala de toque; no computador, de mouse e teclado.
//
//   orientacao                  'paisagem' convida a deitar o aparelho; 'qualquer' não
//   palcoCheio                  o jogo ocupa o palco inteiro e se ajusta sozinho
//   aprendizado                 o que fica da missão: problema, saída e ODS
//   carregando                  mensagens da barra de carregamento

export const JOGOS = Object.freeze({
  andre_1: {
    titulo: 'Amazônia',
    carregar: () => import('../andre/modulo1.js'),
    classe: 'Modulo1',
    palcoCheio: true,
    orientacao: 'qualquer',
    objetivo: 'Mande cada resíduo para o coletor certo antes que ele chegue ao igarapé.',
    comoJogar: {
      toque: 'Toque no coletor que combina com o resíduo.',
      teclado: 'Clique no coletor que combina com o resíduo, ou use as teclas de 1 a 6.'
    },
    demo: {
      tipo: 'escolher',
      item: { sprite: 'waste-plastic-pet' },
      opcoes: [{ sprite: 'bin-paper' }, { sprite: 'bin-plastic' }, { sprite: 'bin-metal' }],
      certa: 1
    },
    aprendizado: {
      problema: 'Resíduo descartado perto da água desce com a chuva e com a cheia até os igarapés e o rio.',
      saida: 'Separar cada material no coletor certo deixa o resíduo limpo para a reciclagem e longe da água.',
      ods: [6, 12]
    },
    carregando: ['Enchendo o rio…', 'Alinhando os coletores…', 'Quase lá…']
  },
  andre_2: {
    titulo: 'Bacia do Congo',
    carregar: () => import('../andre/modulo2.js'),
    classe: 'Modulo2',
    palcoCheio: true,
    orientacao: 'qualquer',
    objetivo: 'Separe cada resíduo eletrônico antes que ele toque o solo.',
    comoJogar: {
      toque: 'Toque no coletor certo: metal, eletrônico ou perigoso.',
      teclado: 'Clique no coletor certo: metal, eletrônico ou perigoso. No teclado, use as teclas 1, 2 e 3.'
    },
    demo: {
      tipo: 'escolher',
      item: { sprite: 'waste-smartphone' },
      opcoes: [{ sprite: 'bin-metal' }, { sprite: 'bin-ewaste' }, { sprite: 'bin-hazard' }],
      certa: 1
    },
    aprendizado: {
      problema: 'Resíduo eletrônico tem metais valiosos e substâncias perigosas. Descartado de qualquer jeito, contamina o solo e a água.',
      saida: 'Eletrônicos, pilhas e baterias não vão no coletor comum: voltam para o fabricante pelos pontos de entrega. É a logística reversa.',
      ods: [12]
    },
    carregando: ['Abrindo os contêineres…', 'Conferindo os coletores…', 'Quase lá…']
  },
  felipe_1: {
    titulo: 'Mata Atlântica',
    carregar: () => import('../felipe/modulo3.js'),
    classe: 'Modulo3',
    palcoCheio: true,
    orientacao: 'paisagem',
    objetivo: 'Tire os resíduos do rio antes que desçam a encosta, sem pegar os animais.',
    comoJogar: {
      toque: 'Toque no resíduo para lançar a rede nele. Deixe os animais passarem.',
      teclado: 'Leve a rede até o resíduo e clique para capturar. No teclado, use as setas e a barra de espaço.'
    },
    demo: {
      tipo: 'escolher',
      opcoes: [{ sprite: 'waste-plastic-pet' }, { emoji: '🐟' }],
      certa: 0
    },
    aprendizado: {
      problema: 'O que é descartado na encosta desce com a chuva até a nascente e o rio.',
      saida: 'Resíduo no coletor e encosta limpa protegem a água que chega à cidade.',
      ods: [6, 15]
    },
    carregando: ['Seguindo a nascente…', 'Preparando a rede…', 'Quase lá…']
  },
  felipe_2: {
    titulo: 'Bornéu',
    carregar: () => import('../felipe/modulo4.js'),
    classe: 'Modulo4',
    palcoCheio: true,
    orientacao: 'paisagem',
    objetivo: 'Segure o fogo, recolha os resíduos e resgate os orangotangos.',
    comoJogar: {
      toque: 'Toque no fogo para apagar e no resíduo para recolher.',
      teclado: 'Clique no fogo para apagar e no resíduo para recolher. No teclado, use as setas, Enter e as teclas de 1 a 4.'
    },
    demo: {
      tipo: 'escolher',
      opcoes: [{ emoji: '🔥' }, { emoji: '🌳' }],
      certa: 0
    },
    aprendizado: {
      problema: 'Resíduo largado na mata alimenta o fogo: onde ele se acumula, o fogo pega mais fácil e se espalha.',
      saida: 'Recolher o resíduo e nunca queimá-lo a céu aberto tira combustível do fogo.',
      ods: [12, 15]
    },
    carregando: ['Entrando na floresta…', 'Enchendo os baldes…', 'Quase lá…']
  },
  pedro_b_1: {
    titulo: 'Madagascar',
    carregar: () => import('../pedro_borges/modulo5.js'),
    classe: 'Modulo5',
    palcoCheio: true,
    orientacao: 'paisagem',
    objetivo: 'Liberte os 8 animais presos nas redes antes que o ar e o tempo acabem.',
    comoJogar: {
      toque: 'Fique perto do animal preso até a rede soltar e volte à superfície para respirar. Use os botões da tela.',
      teclado: 'Fique perto do animal preso até a rede soltar e volte à superfície para respirar. Use as setas (ou A e D) para os lados e Espaço, ↑ ou W para subir.'
    },
    demo: {
      toque: { tipo: 'teclas', comandos: [['◀ ▶', 'nadar para os lados'], ['▲', 'subir; solte para afundar']] },
      teclado: { tipo: 'teclas', comandos: [['← →', 'nadar para os lados'], ['↑ ou Espaço', 'subir; solte para afundar']] }
    },
    aprendizado: {
      problema: 'Equipamento de pesca perdido ou abandonado continua prendendo animais por meses e até anos (FAO e UNEP, 2009).',
      saida: 'Rede velha volta para terra e tem descarte certo. Menos equipamento largado no mar é menos animal preso.',
      ods: [14, 12]
    },
    carregando: ['Vestindo o equipamento…', 'Descendo ao recife…', 'Quase lá…']
  },
  pedro_b_2: {
    titulo: 'Pantanal',
    carregar: () => import('../pedro_borges/modulo6.js'),
    classe: 'Modulo6',
    palcoCheio: true,
    orientacao: 'paisagem',
    objetivo: 'Recolha todos os resíduos dos 5 trechos sem encostar no fogo.',
    comoJogar: {
      toque: 'Ande e pule com os botões da tela.',
      teclado: 'Ande com as setas ou A e D e pule com Espaço, W ou seta para cima.'
    },
    demo: {
      toque: { tipo: 'teclas', comandos: [['‹ ›', 'andar'], ['⌃', 'pular']] },
      teclado: { tipo: 'teclas', comandos: [['← →', 'andar'], ['Espaço', 'pular']] }
    },
    aprendizado: {
      problema: 'Em 2020, cerca de 30% do Pantanal queimou (MapBiomas). Resíduo deixado na natureza fere os animais e contamina os rios.',
      saida: 'Embalagem vazia de agrotóxico não se queima nem se enterra: volta para o posto de recebimento. É a logística reversa, prevista em lei.',
      ods: [15, 12]
    },
    carregando: ['Chegando ao Pantanal…', 'Acordando a lontra…', 'Quase lá…']
  },
  thiago_1: {
    titulo: 'Grande Barreira de Coral',
    carregar: () => import('../thiago/modulo7.js'),
    classe: 'Modulo7',
    palcoCheio: true,
    orientacao: 'paisagem',
    objetivo: 'Proteja o recife por 60 segundos: recolha o plástico e deixe os peixes passarem.',
    comoJogar: {
      toque: 'Toque no plástico antes que ele chegue aos corais. Deixe os peixes passarem.',
      teclado: 'Clique no plástico antes que ele chegue aos corais. No teclado, as setas escolhem o item, começando pelo mais perto dos corais, e Enter ou Espaço recolhe.'
    },
    demo: {
      tipo: 'escolher',
      opcoes: [{ emoji: '🐟' }, { sprite: 'waste-plastic-bag' }, { emoji: '🐠' }],
      certa: 1
    },
    aprendizado: {
      problema: 'O plástico que chega ao mar não desaparece: ele se quebra em pedaços cada vez menores, os microplásticos.',
      saida: 'Usar menos plástico descartável e separar o que sobra é o que impede que ele chegue ao mar.',
      ods: [14, 12]
    },
    carregando: ['Mergulhando no recife…', 'Procurando o plástico…', 'Quase lá…']
  },
  thiago_2: {
    titulo: 'Cordilheira dos Andes',
    carregar: () => import('../thiago/modulo8.js'),
    classe: 'Modulo8',
    palcoCheio: true,
    orientacao: 'paisagem',
    objetivo: 'Separe o que os turistas deixam na trilha e mantenha a montanha limpa por 60 segundos.',
    comoJogar: {
      toque: 'Toque no resíduo e depois no coletor, ou arraste até ele.',
      teclado: 'Clique no resíduo e depois no coletor, ou arraste até ele. No teclado, as setas escolhem o resíduo e as teclas 1, 2 e 3 mandam para o coletor.'
    },
    demo: {
      tipo: 'arrastar',
      item: { sprite: 'waste-metal-can' },
      alvo: { sprite: 'bin-metal' }
    },
    aprendizado: {
      problema: 'Resíduo deixado na trilha fica na montanha até alguém descer com ele.',
      saida: 'Quem sobe desce com o que levou e separa no coletor certo: plástico no vermelho, metal no amarelo e orgânico no marrom.',
      ods: [15, 12]
    },
    carregando: ['Subindo a trilha…', 'Posicionando os coletores…', 'Quase lá…']
  },
  egg_triagem: {
    titulo: 'Triagem relâmpago',
    carregar: () => import('../_demo/triagem-demo.js'),
    classe: 'TriagemEasterEgg',
    palcoCheio: true,
    orientacao: 'qualquer',
    objetivo: 'Separe oito resíduos em um minuto. Cinco acertos já valem.',
    comoJogar: {
      toque: 'Toque no coletor certo para cada resíduo.',
      teclado: 'Clique no coletor certo para cada resíduo, ou use as teclas de 1 a 6.'
    },
    demo: {
      tipo: 'escolher',
      item: { sprite: 'waste-banana-peel' },
      opcoes: [{ sprite: 'bin-paper' }, { sprite: 'bin-organic' }, { sprite: 'bin-glass' }],
      certa: 1
    },
    aprendizado: {
      problema: 'Cada material tem um destino diferente, e misturar tudo dificulta o reaproveitamento.',
      saida: 'As cores ajudam a separar: papel no azul, plástico no vermelho, metal no amarelo, vidro no verde, orgânico no marrom e rejeito no cinza.',
      ods: [12]
    },
    carregando: ['Abrindo a triagem…', 'Trazendo os coletores…', 'Quase lá…']
  }
});
