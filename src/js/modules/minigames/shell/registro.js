// Um registro por minigame: de onde vem o código, que classe ele exporta e
// os textos que o shell mostra antes de o jogo chegar. O código de cada jogo
// só é baixado quando a missão abre, então nada aqui importa o jogo direto.
//
// A lista de imagens e outros recursos fica no próprio jogo (export MANIFESTO).

export const JOGOS = Object.freeze({
  andre_1: {
    titulo: 'Amazônia',
    carregar: () => import('../andre/modulo1.js'),
    classe: 'Modulo1',
    objetivo: 'Mande cada resíduo para o coletor certo antes que ele siga rio abaixo.',
    comoJogar: 'Toque no coletor que combina com o resíduo.',
    carregando: ['Enchendo o rio…', 'Alinhando os coletores…', 'Quase lá…']
  },
  andre_2: {
    titulo: 'Bacia do Congo',
    carregar: () => import('../andre/modulo2.js'),
    classe: 'Modulo2',
    objetivo: 'Separe os resíduos eletrônicos antes que eles toquem o solo.',
    comoJogar: 'Toque no coletor certo: metal, eletrônico ou perigoso.',
    carregando: ['Abrindo os contêineres…', 'Conferindo os coletores…', 'Quase lá…']
  },
  felipe_1: {
    titulo: 'Mata Atlântica',
    carregar: () => import('../felipe/modulo3.js'),
    classe: 'Modulo3',
    objetivo: 'Tire os resíduos do rio sem pegar os animais.',
    comoJogar: 'Leve a rede até o resíduo e toque para capturar.',
    carregando: ['Seguindo a nascente…', 'Preparando a rede…', 'Quase lá…']
  },
  felipe_2: {
    titulo: 'Bornéu',
    carregar: () => import('../felipe/modulo4.js'),
    classe: 'Modulo4',
    objetivo: 'Segure o fogo, recolha os resíduos e resgate os orangotangos.',
    comoJogar: 'Toque no fogo para apagar e no resíduo para recolher.',
    carregando: ['Entrando na floresta…', 'Enchendo os baldes…', 'Quase lá…']
  },
  pedro_b_1: {
    titulo: 'Madagascar',
    carregar: () => import('../pedro_borges/modulo5.js'),
    classe: 'Modulo5',
    objetivo: 'Solte os animais presos nas redes antes que o ar acabe.',
    comoJogar: 'Nade até o animal e fique perto dele. Suba para respirar.',
    carregando: ['Vestindo o equipamento…', 'Descendo ao recife…', 'Quase lá…']
  },
  pedro_b_2: {
    titulo: 'Pantanal',
    carregar: () => import('../pedro_borges/modulo6.js'),
    classe: 'Modulo6',
    objetivo: 'Recolha os resíduos de cada fase sem cair na água nem tocar no fogo.',
    comoJogar: 'Pule entre os troncos e as pedras.',
    carregando: ['Chegando ao Pantanal…', 'Acordando a lontra…', 'Quase lá…']
  },
  thiago_1: {
    titulo: 'Grande Barreira de Coral',
    carregar: () => import('../thiago/modulo7.js'),
    classe: 'Modulo7',
    objetivo: 'Recolha o plástico que passa pelo recife sem tocar nos peixes.',
    comoJogar: 'Toque só no plástico.',
    carregando: ['Mergulhando no recife…', 'Procurando o plástico…', 'Quase lá…']
  },
  thiago_2: {
    titulo: 'Cordilheira dos Andes',
    carregar: () => import('../thiago/modulo8.js'),
    classe: 'Modulo8',
    objetivo: 'Leve cada resíduo ao coletor certo antes que ele se acumule na neve.',
    comoJogar: 'Arraste o resíduo até o coletor da cor dele.',
    carregando: ['Subindo a trilha…', 'Posicionando os coletores…', 'Quase lá…']
  },
  egg_triagem: {
    titulo: 'Triagem relâmpago',
    carregar: () => import('../_demo/triagem-demo.js'),
    classe: 'TriagemEasterEgg',
    objetivo: 'Separe oito resíduos em um minuto.',
    comoJogar: 'Toque no coletor certo para cada resíduo.',
    carregando: ['Abrindo a triagem…', 'Trazendo os coletores…', 'Quase lá…']
  }
});
