// Cenas dos oito biomas do Ecoverse Impact, desenhadas em SVG.
//
// Cada cena traz as quatro etapas de uma vez, em camadas, e o atributo
// data-nivel decide o que aparece (o CSS faz a transição). Camadas:
//   imp-turvo     o que some quando a vida volta (água turva, coral pálido)
//   imp-brilho    reflexos da água, por cima da parte turva
//   imp-fogo      focos de fogo, que somem com a retirada dos resíduos
//   imp-residuos  os resíduos, que somem com a missão concluída
//   imp-vida      plantas e cor, que aparecem na etapa 2
//   imp-animais   os animais, que aparecem na etapa 3
//
// Os desenhos são ilustrações do jogo, sem pretensão de retratar um ponto
// exato do mapa.

import { sprite } from '../minigames/shell/sprites.js';

const NS = 'http://www.w3.org/2000/svg';
const L = 320;
const A = 180;
let serie = 0;

function no(tag, atributos = {}, filhos = []) {
  const el = document.createElementNS(NS, tag);
  for (const [chave, valor] of Object.entries(atributos)) el.setAttribute(chave, valor);
  el.append(...filhos);
  return el;
}

const grupo = (classe, filhos) => no('g', { class: classe }, filhos);

// Sorteio com semente: a cena sai igual toda vez.
function sorteio(semente) {
  let s = semente;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

// Silhueta ondulada que vai de um lado ao outro e desce até o pé da cena.
function colinas({ base, altura, cor, semente, passos = 8 }) {
  const r = sorteio(semente);
  const largura = L / passos;
  let d = `M0 ${A} L0 ${base}`;
  for (let i = 0; i < passos; i++) {
    const x = i * largura;
    const pico = base - altura * (0.45 + r() * 0.55);
    d += ` Q${(x + largura / 2).toFixed(1)} ${pico.toFixed(1)} ${(x + largura).toFixed(1)} ${(base - altura * r() * 0.2).toFixed(1)}`;
  }
  return no('path', { d: `${d} L${L} ${A} Z`, fill: cor });
}

function ceu(id, cores) {
  const paradas = cores.map((cor, i) => no('stop', { offset: `${(i / (cores.length - 1)) * 100}%`, 'stop-color': cor }));
  return [
    no('defs', {}, [no('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, paradas)]),
    no('rect', { x: 0, y: 0, width: L, height: A, fill: `url(#${id})` })
  ];
}

const elipse = (cx, cy, rx, ry, cor, extra = {}) => no('ellipse', { cx, cy, rx, ry, fill: cor, ...extra });
const circulo = (cx, cy, r, cor, extra = {}) => no('circle', { cx, cy, r, fill: cor, ...extra });
const caminho = (d, extra = {}) => no('path', { d, ...extra });

// O CSS anima o grupo de fora; o giro fica no elemento de dentro, porque a
// origem que o CSS define para a animação também mudaria o giro do atributo.
function residuo(nome, x, y, tamanho, giro = 0) {
  const lado = tamanho * 1.45;
  return grupo('', [no('image', {
    href: sprite(nome), x: x - lado / 2, y: y - lado / 2, width: lado, height: lado,
    transform: `rotate(${giro} ${x} ${y})`
  })]);
}

function animal(emoji, x, y, tamanho, espelhado = false) {
  const texto = no('text', {
    x, y, 'font-size': tamanho * 1.35, 'text-anchor': 'middle', 'dominant-baseline': 'central',
    ...(espelhado && { transform: `translate(${2 * x} 0) scale(-1 1)` })
  });
  texto.textContent = emoji;
  return grupo('', [texto]);
}

function arvore(x, y, altura, copa, tronco = '#5a3d25') {
  return grupo('', [
    no('rect', { x: x - 1.5, y: y - altura * 0.5, width: 3, height: altura * 0.5, fill: tronco }),
    circulo(x, y - altura * 0.62, altura * 0.3, copa),
    circulo(x - altura * 0.2, y - altura * 0.5, altura * 0.22, copa),
    circulo(x + altura * 0.2, y - altura * 0.5, altura * 0.22, copa)
  ]);
}

function flor(x, y, cor, miolo = '#ffe066') {
  return grupo('', [
    ...[0, 72, 144, 216, 288].map((giro) => elipse(x, y - 2.6, 1.6, 2.6, cor, { transform: `rotate(${giro} ${x} ${y})` })),
    circulo(x, y, 1.3, miolo)
  ]);
}

function tufo(x, y, altura, cor) {
  return caminho(
    `M${x - 4} ${y} Q${x - 5} ${y - altura * 0.6} ${x - 7} ${y - altura} Q${x - 2} ${y - altura * 0.5} ${x} ${y - altura * 1.15}`
    + ` Q${x + 2} ${y - altura * 0.5} ${x + 7} ${y - altura} Q${x + 5} ${y - altura * 0.6} ${x + 4} ${y} Z`,
    { fill: cor }
  );
}

function chama(x, y, tamanho) {
  const t = tamanho;
  return grupo('', [
    caminho(`M${x} ${y - t} C${x + t * 0.7} ${y - t * 0.3} ${x + t * 0.5} ${y} ${x} ${y} C${x - t * 0.5} ${y} ${x - t * 0.7} ${y - t * 0.3} ${x} ${y - t} Z`, { fill: '#f2622e' }),
    caminho(`M${x} ${y - t * 0.55} C${x + t * 0.35} ${y - t * 0.15} ${x + t * 0.25} ${y} ${x} ${y} C${x - t * 0.25} ${y} ${x - t * 0.35} ${y - t * 0.15} ${x} ${y - t * 0.55} Z`, { fill: '#ffd166' })
  ]);
}

function fumaca(x, y, tamanho) {
  return grupo('', [
    circulo(x, y, tamanho, '#5c5750', { opacity: 0.55 }),
    circulo(x + tamanho * 0.9, y - tamanho * 0.9, tamanho * 0.8, '#5c5750', { opacity: 0.42 }),
    circulo(x + tamanho * 0.3, y - tamanho * 1.9, tamanho * 0.65, '#5c5750', { opacity: 0.3 })
  ]);
}

// Coral em galhos: um tronco curto e três ramos arredondados.
function coral(x, y, tamanho, cor) {
  const t = tamanho;
  const traco = { stroke: cor, 'stroke-width': t * 0.24, 'stroke-linecap': 'round', fill: 'none' };
  return grupo('', [
    caminho(`M${x} ${y} L${x} ${y - t * 0.55}`, traco),
    caminho(`M${x} ${y - t * 0.5} Q${x - t * 0.5} ${y - t * 0.6} ${x - t * 0.55} ${y - t}`, traco),
    caminho(`M${x} ${y - t * 0.5} Q${x + t * 0.5} ${y - t * 0.6} ${x + t * 0.5} ${y - t * 0.95}`, traco),
    caminho(`M${x} ${y - t * 0.55} L${x} ${y - t * 1.1}`, traco)
  ]);
}

function coralRedondo(x, y, tamanho, cor) {
  return grupo('', [
    caminho(`M${x - tamanho} ${y} A${tamanho} ${tamanho * 0.8} 0 0 1 ${x + tamanho} ${y} Z`, { fill: cor }),
    ...[-0.5, 0, 0.5].map((dx) => circulo(x + dx * tamanho, y - tamanho * 0.42, tamanho * 0.09, '#ffffff', { opacity: 0.45 }))
  ]);
}

function raiosDeLuz() {
  return grupo('', [
    caminho('M60 0 L95 0 L150 180 L70 180 Z', { fill: '#ffffff', opacity: 0.07 }),
    caminho('M170 0 L200 0 L290 180 L215 180 Z', { fill: '#ffffff', opacity: 0.06 })
  ]);
}

/* ── As oito cenas ────────────────────────────────────────────────────── */

const CENAS = {
  // Amazônia: o igarapé entre as margens de mata
  1: (id) => ({
    fundo: [
      ...ceu(id, ['#9fdcd2', '#f1f0c4']),
      circulo(250, 38, 16, '#fff6c9', { opacity: 0.85 }),
      colinas({ base: 80, altura: 30, cor: '#4c8f6a', semente: 11, passos: 9 }),
      colinas({ base: 96, altura: 24, cor: '#27603f', semente: 23, passos: 13 }),
      caminho('M0 100 L320 100 L320 180 L0 180 Z', { fill: '#1d4a31' }),
      caminho('M128 98 C160 112 96 132 30 180 L306 180 C236 140 204 112 176 98 Z', { fill: '#37a59f' })
    ],
    turvo: [caminho('M128 98 C160 112 96 132 30 180 L306 180 C236 140 204 112 176 98 Z', { fill: '#6f8a66', opacity: 0.9 })],
    brilho: [caminho('M118 150 q14 -4 28 0 M172 132 q10 -3 20 0 M148 168 q16 -4 32 0 M196 160 q12 -3 24 0 M140 116 q8 -2 16 0', { stroke: '#ffffff', 'stroke-width': 1.3, 'stroke-linecap': 'round', fill: 'none', opacity: 0.5 })],
    residuos: [
      residuo('waste-plastic-pet', 96, 152, 28, -20), residuo('waste-plastic-bag', 152, 128, 22, 10),
      residuo('waste-styrofoam', 208, 158, 28, 15), residuo('waste-metal-can', 148, 106, 14, -30)
    ],
    vida: [
      elipse(112, 142, 9, 3.4, '#3f9b52'), elipse(190, 150, 11, 4, '#3f9b52'), elipse(150, 168, 12, 4.4, '#3f9b52'),
      flor(112, 140, '#ff9ec4'), flor(191, 148, '#ffffff'),
      tufo(40, 150, 14, '#3fa35a'), tufo(286, 140, 14, '#3fa35a'), tufo(22, 172, 12, '#52b56a'),
      flor(60, 128, '#ffcf5c'), flor(270, 122, '#ff8a5c')
    ],
    animais: [animal('🐬', 166, 146, 24), animal('🦜', 268, 66, 18, true)],
    bichos: 'o boto e a arara'
  }),

  // Bacia do Congo: clareira na floresta com resíduos eletrônicos
  2: (id) => ({
    fundo: [
      ...ceu(id, ['#f0b877', '#fbe6bd']),
      circulo(70, 46, 18, '#fff1c4', { opacity: 0.8 }),
      colinas({ base: 82, altura: 34, cor: '#3d7a57', semente: 5, passos: 8 }),
      colinas({ base: 102, altura: 28, cor: '#22543a', semente: 37, passos: 12 }),
      caminho('M0 108 Q160 96 320 108 L320 180 L0 180 Z', { fill: '#7a5f3c' }),
      caminho('M0 140 Q160 128 320 142 L320 180 L0 180 Z', { fill: '#6a5132' })
    ],
    turvo: [
      elipse(160, 142, 86, 20, '#3d3226', { opacity: 0.75 }),
      fumaca(150, 96, 9), fumaca(196, 104, 7)
    ],
    residuos: [
      residuo('waste-tv', 124, 124, 44, -6), residuo('waste-keyboard', 176, 142, 42, 8),
      residuo('waste-smartphone', 96, 150, 22, -25), residuo('waste-battery', 218, 130, 18, 30),
      residuo('waste-circuit-board', 154, 112, 24, 12)
    ],
    vida: [
      caminho('M0 112 Q160 100 320 112 L320 132 Q160 120 0 132 Z', { fill: '#5da04d' }),
      tufo(120, 138, 16, '#3f8f48'), tufo(176, 150, 18, '#4aa155'), tufo(214, 136, 14, '#3f8f48'),
      tufo(60, 160, 16, '#4aa155'), tufo(270, 164, 16, '#3f8f48'),
      arvore(150, 132, 30, '#3f9950'), flor(100, 156, '#ffd35c'), flor(238, 152, '#ff9ec4')
    ],
    animais: [animal('🦍', 238, 134, 28), animal('🐘', 70, 130, 26, true)],
    bichos: 'o gorila e o elefante da floresta'
  }),

  // Mata Atlântica: a encosta e a nascente que desce por ela
  3: (id) => ({
    fundo: [
      ...ceu(id, ['#9ad6ee', '#e9f7ee']),
      elipse(70, 34, 26, 8, '#ffffff', { opacity: 0.8 }), elipse(96, 40, 18, 6, '#ffffff', { opacity: 0.7 }),
      colinas({ base: 78, altura: 34, cor: '#69ab84', semente: 41, passos: 6 }),
      caminho('M0 180 L0 126 C80 116 190 76 320 40 L320 180 Z', { fill: '#2f7a4d' }),
      caminho('M0 180 L0 154 C90 148 200 120 320 96 L320 180 Z', { fill: '#266741' }),
      caminho('M262 56 C240 80 206 96 176 120 C152 140 126 152 104 180', { stroke: '#7fd3ea', 'stroke-width': 9, 'stroke-linecap': 'round', fill: 'none' }),
      caminho('M262 56 C240 80 206 96 176 120 C152 140 126 152 104 180', { stroke: '#ffffff', 'stroke-width': 2, 'stroke-dasharray': '6 9', fill: 'none', opacity: 0.6 })
    ],
    turvo: [caminho('M262 56 C240 80 206 96 176 120 C152 140 126 152 104 180', { stroke: '#8d7d52', 'stroke-width': 9, 'stroke-linecap': 'round', fill: 'none' })],
    residuos: [
      residuo('waste-plastic-bag', 232, 74, 22, 12), residuo('waste-glass-jar', 190, 102, 20, -15),
      residuo('waste-metal-can', 152, 132, 20, 30), residuo('waste-cardboard', 118, 156, 28, -8)
    ],
    vida: [
      arvore(40, 128, 34, '#3fa35a'), arvore(86, 118, 30, '#4db868'), arvore(226, 118, 30, '#3fa35a'),
      arvore(288, 88, 34, '#4db868'), arvore(266, 132, 26, '#3fa35a'),
      flor(150, 104, '#ff7aa8'), flor(206, 132, '#ffd35c'), flor(64, 150, '#c58cff'), tufo(140, 170, 12, '#52b56a')
    ],
    animais: [animal('🐒', 60, 150, 22), animal('🐸', 136, 164, 14), animal('🦜', 292, 40, 16, true)],
    bichos: 'o macaco, a perereca e as aves'
  }),

  // Bornéu: floresta de turfa, com fumaça e focos de fogo
  4: (id) => ({
    fundo: [
      ...ceu(id, ['#efcf9a', '#f8ecd0']),
      colinas({ base: 70, altura: 30, cor: '#4a8463', semente: 17, passos: 7 }),
      ...[34, 92, 150, 208, 266].flatMap((x, i) => [
        no('rect', { x: x - 4, y: 30 + (i % 2) * 10, width: 8, height: 120, fill: '#4a3421' }),
        elipse(x, 34 + (i % 2) * 10, 30, 20, '#2c6046'),
        elipse(x - 16, 48 + (i % 2) * 10, 18, 12, '#255239')
      ]),
      caminho('M0 142 Q160 132 320 142 L320 180 L0 180 Z', { fill: '#4a3a29' })
    ],
    turvo: [
      no('rect', { x: 0, y: 0, width: L, height: 120, fill: '#8f8676', opacity: 0.5 }),
      fumaca(70, 92, 12), fumaca(180, 84, 14), fumaca(262, 96, 11),
      elipse(110, 156, 34, 8, '#2a2019', { opacity: 0.7 }), elipse(236, 160, 30, 7, '#2a2019', { opacity: 0.7 })
    ],
    fogo: [chama(112, 152, 18), chama(238, 156, 16), chama(176, 148, 12)],
    residuos: [
      residuo('waste-plastic-bag', 84, 158, 22, -10), residuo('waste-plastic-pet', 150, 164, 22, 70),
      residuo('waste-metal-can', 206, 160, 18, 20), residuo('waste-styrofoam', 268, 164, 22, -15)
    ],
    vida: [
      ...[34, 92, 150, 208, 266].map((x, i) => elipse(x + 6, 30 + (i % 2) * 10, 24, 14, '#49a166')),
      caminho('M0 146 Q160 136 320 146 L320 158 Q160 148 0 158 Z', { fill: '#4f9a4c' }),
      tufo(60, 158, 16, '#3f8f48'), tufo(126, 164, 14, '#4aa155'), tufo(190, 160, 16, '#3f8f48'), tufo(290, 162, 14, '#4aa155'),
      flor(104, 166, '#ff9ec4'), flor(244, 168, '#ffd35c')
    ],
    animais: [animal('🦧', 206, 78, 28), animal('🦋', 120, 108, 14)],
    bichos: 'o orangotango'
  }),

  // Madagascar: debaixo d'água, com a pradaria marinha no fundo
  5: (id) => ({
    fundo: [
      ...ceu(id, ['#62cbe0', '#1f7fa8', '#0f5a85']),
      raiosDeLuz(),
      colinas({ base: 158, altura: 10, cor: '#d9c592', semente: 29, passos: 6 }),
      elipse(48, 158, 20, 9, '#8d8573'), elipse(280, 162, 24, 10, '#8d8573')
    ],
    turvo: [no('rect', { x: 0, y: 0, width: L, height: A, fill: '#5b6f4c', opacity: 0.42 })],
    residuos: [
      residuo('waste-fishing-net', 112, 108, 58, -8), residuo('waste-fishing-net', 226, 134, 44, 14),
      residuo('waste-plastic-pet', 62, 148, 20, 60), residuo('waste-plastic-bag', 172, 70, 22, -12)
    ],
    vida: [
      ...Array.from({ length: 16 }, (_, i) => {
        const x = 16 + i * 19;
        const alto = 16 + ((i * 7) % 5) * 4;
        return caminho(`M${x} 166 Q${x - 5} ${166 - alto * 0.6} ${x + 3} ${166 - alto}`, { stroke: i % 2 ? '#4fb06a' : '#3d9459', 'stroke-width': 2.4, 'stroke-linecap': 'round', fill: 'none' });
      }),
      coralRedondo(48, 150, 12, '#ff8fa3'), coral(282, 152, 16, '#ffb347')
    ],
    animais: [animal('🐢', 122, 78, 26), animal('🐠', 232, 62, 18, true), animal('🐟', 66, 112, 14)],
    bichos: 'a tartaruga-marinha e os peixes'
  }),

  // Pantanal: planície alagada, com fogo nas ilhas de capim
  6: (id) => ({
    fundo: [
      ...ceu(id, ['#ffd08f', '#fff0cf']),
      circulo(238, 52, 20, '#fff3bf', { opacity: 0.9 }),
      colinas({ base: 86, altura: 12, cor: '#5c8a4f', semente: 53, passos: 14 }),
      no('rect', { x: 0, y: 88, width: L, height: 92, fill: '#6fb9cb' }),
      caminho('M20 104 q20 -3 40 0 M200 98 q24 -3 48 0 M110 170 q22 -3 44 0', { stroke: '#ffffff', 'stroke-width': 1.2, fill: 'none', opacity: 0.45 }),
      elipse(86, 124, 62, 12, '#88ad49'), elipse(250, 116, 50, 10, '#88ad49'), elipse(176, 158, 74, 13, '#7aa33f')
    ],
    turvo: [
      elipse(86, 124, 62, 12, '#4d4336'), elipse(250, 116, 50, 10, '#4d4336'), elipse(176, 158, 74, 13, '#51473a'),
      no('rect', { x: 0, y: 0, width: L, height: 96, fill: '#8f8676', opacity: 0.4 }),
      fumaca(92, 92, 11), fumaca(246, 88, 9)
    ],
    fogo: [chama(64, 122, 16), chama(262, 114, 14), chama(206, 156, 14)],
    residuos: [
      residuo('waste-pesticide-bottle', 104, 122, 26, -12), residuo('waste-plastic-bag', 176, 154, 22, 8),
      residuo('waste-metal-can', 240, 116, 16, 40), residuo('waste-plastic-pet', 136, 160, 20, 80)
    ],
    vida: [
      tufo(44, 122, 14, '#4f9a3e'), tufo(120, 126, 16, '#5fae49'), tufo(228, 116, 14, '#4f9a3e'), tufo(280, 118, 12, '#5fae49'),
      tufo(130, 160, 16, '#4f9a3e'), tufo(214, 162, 14, '#5fae49'),
      elipse(40, 152, 10, 3.6, '#3f9b52'), elipse(296, 148, 11, 4, '#3f9b52'), flor(40, 150, '#b58cff'), flor(297, 146, '#b58cff'),
      arvore(86, 118, 36, '#f48fb1'), arvore(256, 110, 28, '#ffd35c')
    ],
    animais: [animal('🐊', 164, 150, 24), animal('🐆', 244, 106, 22, true), animal('🦜', 60, 62, 16)],
    bichos: 'o jacaré, a onça-pintada e as aves'
  }),

  // Grande Barreira: o recife, pálido no começo e colorido depois
  7: (id) => {
    const corais = [
      ['galho', 40, 162, 26, '#ff7a8a'], ['redondo', 86, 164, 16, '#ffb347'], ['galho', 128, 164, 30, '#c77dff'],
      ['redondo', 172, 166, 20, '#ff5fa2'], ['galho', 214, 164, 26, '#5ee0c1'], ['redondo', 256, 164, 18, '#ffd35c'],
      ['galho', 294, 162, 24, '#ff8a5c']
    ];
    const desenhar = ([tipo, x, y, t, cor], corFinal = cor) => (tipo === 'galho' ? coral(x, y, t, corFinal) : coralRedondo(x, y, t, corFinal));
    return {
      fundo: [
        ...ceu(id, ['#56c8de', '#1c86b3', '#0c5c8c']),
        raiosDeLuz(),
        colinas({ base: 164, altura: 8, cor: '#e7d7ad', semente: 61, passos: 5 }),
        ...corais.map((c) => desenhar(c))
      ],
      turvo: corais.map((c) => desenhar(c, '#d8d3c8')),
      residuos: [
        residuo('waste-microplastic', 92, 72, 24, 0), residuo('waste-plastic-bag', 204, 58, 24, -14),
        residuo('waste-plastic-pet', 152, 108, 22, 50), residuo('waste-microplastic', 254, 104, 18, 30)
      ],
      vida: [
        ...Array.from({ length: 9 }, (_, i) => {
          const x = 22 + i * 34;
          return caminho(`M${x} 170 Q${x - 4} 158 ${x + 2} 148`, { stroke: '#4fc08a', 'stroke-width': 2.2, 'stroke-linecap': 'round', fill: 'none' });
        }),
        circulo(66, 150, 3, '#ffffff', { opacity: 0.5 }), circulo(196, 146, 2.4, '#ffffff', { opacity: 0.5 }),
        circulo(276, 142, 2.8, '#ffffff', { opacity: 0.5 })
      ],
      animais: [animal('🐠', 110, 92, 20), animal('🐡', 226, 100, 18, true), animal('🐢', 168, 46, 22)],
      bichos: 'os peixes do recife e a tartaruga'
    };
  },

  // Andes: a trilha subindo para as montanhas nevadas
  8: (id) => ({
    fundo: [
      ...ceu(id, ['#86c4f0', '#e6f4fb']),
      caminho('M-10 120 L60 44 L96 84 L150 28 L210 92 L250 56 L330 124 L330 180 L-10 180 Z', { fill: '#8795ab' }),
      caminho('M60 44 L78 64 L66 60 L56 68 L44 62 Z M150 28 L174 54 L158 48 L148 58 L132 46 Z M250 56 L270 74 L254 70 L244 78 L234 72 Z', { fill: '#ffffff' }),
      colinas({ base: 118, altura: 22, cor: '#7e8c64', semente: 71, passos: 5 }),
      caminho('M0 132 Q160 118 320 134 L320 180 L0 180 Z', { fill: '#a39262' }),
      caminho('M30 180 C70 160 150 166 170 146 C186 130 150 128 196 112', { stroke: '#e3d2a2', 'stroke-width': 7, 'stroke-linecap': 'round', fill: 'none' }),
      caminho('M300 126 C276 140 286 156 262 180', { stroke: '#7fd3ea', 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' })
    ],
    turvo: [
      caminho('M60 44 L78 64 L66 60 L56 68 L44 62 Z M150 28 L174 54 L158 48 L148 58 L132 46 Z M250 56 L270 74 L254 70 L244 78 L234 72 Z', { fill: '#b3a996' }),
      caminho('M300 126 C276 140 286 156 262 180', { stroke: '#8d7d52', 'stroke-width': 5, 'stroke-linecap': 'round', fill: 'none' })
    ],
    residuos: [
      residuo('waste-metal-can', 112, 162, 18, 30), residuo('waste-plastic-pet', 168, 140, 20, -40),
      residuo('waste-glass-jar', 198, 108, 16, 10), residuo('waste-plastic-bag', 66, 170, 22, -8)
    ],
    vida: [
      tufo(24, 150, 12, '#c2b257'), tufo(92, 142, 12, '#b0a24d'), tufo(132, 172, 12, '#c2b257'), tufo(226, 150, 14, '#b0a24d'),
      tufo(250, 170, 12, '#c2b257'), tufo(290, 162, 10, '#b0a24d'),
      flor(52, 158, '#c58cff'), flor(214, 166, '#ffd35c'), flor(120, 150, '#ff9ec4'), flor(280, 148, '#ffffff')
    ],
    animais: [animal('🦙', 232, 136, 26, true), animal('🦅', 96, 34, 18)],
    bichos: 'a lhama e o condor'
  })
};

const RETRATO = [
  'ainda com resíduos espalhados',
  'sem os resíduos, ainda se recuperando',
  'com a cor e as plantas de volta',
  'em equilíbrio, com os animais de volta'
];

// Monta a cena de um bioma já na etapa pedida. Para animar a passagem de
// etapa, monte na anterior e chame mudarNivel() depois.
export function criarCena(missao, nivel) {
  const id = `imp-ceu-${missao.id}-${serie++}`;
  const partes = CENAS[missao.id](id);
  const svg = no('svg', {
    class: 'imp-cena', viewBox: `0 0 ${L} ${A}`, preserveAspectRatio: 'xMidYMid slice', role: 'img',
    'data-bioma': missao.id
  }, [
    grupo('imp-fundo', partes.fundo),
    grupo('imp-turvo', partes.turvo ?? []),
    grupo('imp-brilho', partes.brilho ?? []),
    grupo('imp-vida', partes.vida ?? []),
    grupo('imp-fogo', partes.fogo ?? []),
    grupo('imp-animais', partes.animais ?? []),
    grupo('imp-residuos', partes.residuos ?? [])
  ]);
  svg.dataset.bichos = partes.bichos;
  svg.dataset.lugar = missao.location;
  mudarNivel(svg, nivel);
  return svg;
}

export function mudarNivel(svg, nivel) {
  svg.dataset.nivel = String(nivel);
  const bichos = nivel >= 3 ? ` Voltaram ${svg.dataset.bichos}.` : '';
  svg.setAttribute('aria-label', `Ilustração de ${svg.dataset.lugar}, ${RETRATO[nivel]}.${bichos}`);
}
