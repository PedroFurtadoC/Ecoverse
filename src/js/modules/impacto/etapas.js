// Ecoverse Impact: em que etapa de recuperação está cada bioma.
//
// A etapa sai só do progresso que o jogo já guarda e sincroniza (missões
// concluídas e quizzes feitos), então vale igual em qualquer aparelho da
// mesma conta e não precisa de campo novo no save.
//
// É um retrato do jogo. Cada etapa representa uma ideia (tirar o resíduo,
// entender o problema, cuidar do conjunto), e não uma medição do lugar real.

import { MISSIONS, QUIZ_ODS_DATA } from '../../config/data.js';

// ODS cujo quiz faz o bioma avançar da etapa 1 para a 2. Cada um está entre
// os ODS que o resultado da missão já mostra.
export const ODS_DO_BIOMA = Object.freeze({ 1: 6, 2: 12, 3: 6, 4: 15, 5: 14, 6: 15, 7: 14, 8: 15 });

export const ACERTOS_PARA_PASSAR = 3;

export const ETAPAS = Object.freeze([
  { nome: 'À espera da missão', resumo: 'Os resíduos ainda estão aqui.' },
  { nome: 'Resíduos retirados', resumo: 'Você tirou os resíduos. O lugar ainda está se recuperando.' },
  { nome: 'A vida volta', resumo: 'Quem entende o problema não deixa o resíduo voltar. A cor e as plantas estão de volta.' },
  { nome: 'Em equilíbrio', resumo: 'Os biomas dependem uns dos outros. Com os oito cuidados, os animais voltaram.' }
]);

const passouNoQuiz = (estado, ods) => (estado.quizzes?.[ods]?.score ?? 0) >= ACERTOS_PARA_PASSAR;

// Missões que precisam estar concluídas para o quiz de um ODS abrir, pela
// mesma regra da galeria de quizzes (fases 1, 2 e 3).
const MISSOES_PARA_A_FASE = { 1: 1, 2: 3, 3: 5 };

export function missoesParaAbrirOQuiz(ods) {
  const fase = QUIZ_ODS_DATA.find((q) => q.id === ods)?.unlockPhase ?? 1;
  return MISSOES_PARA_A_FASE[fase] ?? 1;
}

// Etapa de um bioma, de 0 a 3, e o que falta para a próxima.
export function etapaDoBioma(missao, estado) {
  const feitas = estado.completed ?? [];
  const ods = ODS_DO_BIOMA[missao.id];
  const tituloDoOds = QUIZ_ODS_DATA.find((q) => q.id === ods)?.title ?? '';
  const passos = [
    { id: 'missao', feito: feitas.includes(missao.id), texto: `Concluir a missão em ${missao.location}` },
    { id: 'quiz', feito: passouNoQuiz(estado, ods), ods, texto: `Acertar ${ACERTOS_PARA_PASSAR} ou mais no quiz do ODS ${ods}, ${tituloDoOds}` },
    { id: 'todas', feito: feitas.length >= MISSIONS.length, texto: `Concluir as ${MISSIONS.length} missões` }
  ];

  // As etapas são em ordem: quiz feito antes da missão fica guardado e conta
  // assim que a missão for concluída.
  let nivel = 0;
  while (nivel < passos.length && passos[nivel].feito) nivel++;

  const proximo = passos[nivel] ?? null;
  let dica = null;
  if (proximo?.id === 'quiz') {
    const faltam = missoesParaAbrirOQuiz(ods) - feitas.length;
    dica = faltam > 0
      ? `Esse quiz abre com ${missoesParaAbrirOQuiz(ods)} missões concluídas. ${faltam === 1 ? 'Falta 1.' : `Faltam ${faltam}.`}`
      : 'O quiz já está aberto no botão Quizzes.';
  } else if (proximo?.id === 'todas') {
    const faltam = MISSIONS.length - feitas.length;
    dica = faltam === 1 ? 'Falta 1 missão.' : `Faltam ${faltam} missões.`;
  }

  return { nivel, etapa: ETAPAS[nivel], passos, proximo, dica, ods };
}

export function etapasDeTodos(estado) {
  return MISSIONS.map((missao) => ({ missao, ...etapaDoBioma(missao, estado) }));
}

// Biomas que mudaram de etapa entre dois retratos do progresso. Serve para
// avisar o jogador na hora em que um quiz ou uma missão faz o bioma avançar.
export function biomasQueAvancaram(antes, depois) {
  return MISSIONS
    .map((missao) => ({ missao, de: etapaDoBioma(missao, antes).nivel, para: etapaDoBioma(missao, depois).nivel }))
    .filter((b) => b.para > b.de);
}

// Retrato mínimo do progresso, para comparar depois de uma mudança.
export function retratoDoProgresso(estado) {
  return {
    completed: [...(estado.completed ?? [])],
    quizzes: Object.fromEntries(Object.entries(estado.quizzes ?? {}).map(([id, q]) => [id, { score: q?.score ?? 0 }]))
  };
}
