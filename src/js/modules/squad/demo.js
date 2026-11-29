// A turma de demonstração do protótipo. Os colegas são sorteados com semente
// fixa, então a turma é a mesma toda vez. A parte do jogador é o progresso de
// verdade do save. Exporta o que uma fonte de verdade exportaria: painel() e
// relatorio(), nos formatos de painel_da_turma() e relatorio_da_turma().

import { montarPainel, parteDoJogador, dataDoDia, ordemAlfabetica } from './metas.js';

export const TURMA = '6º B (demonstração)';
export const CODIGO = 'VERDE6';
export const APELIDO_DO_JOGADOR = 'Jabuti 21';
export const COLEGAS = 23;

// A mesma lista de sortear_apelido() na migração.
const BICHOS = [
  'Arara', 'Boto', 'Capivara', 'Tamanduá', 'Tucano', 'Onça', 'Lobo-guará', 'Jabuti',
  'Tatu', 'Sagui', 'Preguiça', 'Quati', 'Jacaré', 'Ema', 'Garça', 'Peixe-boi',
  'Tartaruga', 'Coruja', 'Beija-flor', 'Lontra', 'Anta', 'Bugio', 'Cutia', 'Sabiá'
];

// Com o sorteio fixo, os colegas somam 42 missões, 23 quizzes e 28 sessões
// de foco: a meta de missões já vem batida, a de quizzes fica a dois de ser
// batida e a de foco ainda tem chão.
export const METAS = [
  { tipo: 'missoes', alvo: 40 },
  { tipo: 'quizzes', alvo: 25 },
  { tipo: 'pomodoros', alvo: 40 }
];

function sorteio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gerarColegas() {
  const proximo = sorteio(2026);
  const inteiro = (min, max) => min + Math.floor(proximo() * (max - min + 1));
  const usados = new Set([APELIDO_DO_JOGADOR]);
  const colegas = [];
  while (colegas.length < COLEGAS) {
    const apelido = `${BICHOS[inteiro(0, BICHOS.length - 1)]} ${String(inteiro(1, 99)).padStart(2, '0')}`;
    if (usados.has(apelido)) continue;
    usados.add(apelido);
    // Uns jogam bastante, outros pouco, e dois ainda não abriram o jogo.
    const ritmo = proximo();
    if (colegas.length % 11 === 5) {
      colegas.push({ apelido, missoes: 0, quizzes: 0, pomodoros: 0, diasAtras: null });
      continue;
    }
    colegas.push({
      apelido,
      missoes: inteiro(0, ritmo > 0.5 ? 3 : 2),
      quizzes: inteiro(0, ritmo > 0.4 ? 3 : 1),
      pomodoros: inteiro(0, ritmo > 0.6 ? 4 : 2),
      diasAtras: inteiro(0, 12)
    });
  }
  return colegas;
}

const COLEGAS_DA_TURMA = gerarColegas();

function membros(estado, hoje) {
  const parte = parteDoJogador(estado);
  const jogou = parte.missoes + parte.quizzes + parte.pomodoros > 0;
  const dia = (diasAtras) => {
    if (diasAtras === null) return null;
    const d = new Date(hoje);
    d.setDate(d.getDate() - diasAtras);
    return dataDoDia(d);
  };
  return [
    ...COLEGAS_DA_TURMA.map(({ diasAtras, ...resto }) => ({ ...resto, ultimoDia: dia(diasAtras) })),
    { apelido: APELIDO_DO_JOGADOR, ...parte, ultimoDia: jogou ? dataDoDia(hoje) : null }
  ];
}

export function painel(estado, hoje = new Date()) {
  return montarPainel({ turma: TURMA, apelido: APELIDO_DO_JOGADOR, membros: membros(estado, hoje), metas: METAS, hoje });
}

export function relatorio(estado, hoje = new Date()) {
  return membros(estado, hoje)
    .map((m) => ({ apelido: m.apelido, missoes: m.missoes, quizzes: m.quizzes, pomodoros: m.pomodoros, ultimo_dia: m.ultimoDia }))
    .sort((a, b) => ordemAlfabetica(a.apelido, b.apelido));
}
