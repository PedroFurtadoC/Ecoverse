// "Minha jornada": o retrato do que o jogador já fez e já aprendeu.
//
// Sai inteiro do progresso que o jogo já guarda (missões, quizzes, estrelas
// do EcoLab, sessões de foco e conquistas). Não cria moeda, nível nem campo
// novo no save: é outra forma de ler o que já existe, pensada para o aluno,
// o professor e a família entenderem em que ponto ele está.

import { MISSIONS, QUIZ_ODS_DATA, ACHIEVEMENTS } from '../../config/data.js';
import { JOGOS } from '../minigames/shell/registro.js';
import { EXPERIMENTOS } from '../ecolab/catalogo.js';
import { estrelasDe, totalDeEstrelas, MAX_ESTRELAS } from '../ecolab/progresso.js';
import { ACERTOS_PARA_PASSAR } from '../impacto/etapas.js';

// Um passo é uma missão concluída, um quiz aprovado ou um experimento feito.
// Os títulos valem para qualquer pessoa: nenhum tem masculino e feminino.
export const TITULOS = Object.freeze([
  { nome: 'Visitante', icone: '🌱', passos: 0, frase: 'Você acabou de chegar. A primeira missão espera na Amazônia.' },
  { nome: 'Aprendiz', icone: '🌿', passos: 1, frase: 'Você deu o primeiro passo e já sabe por onde começar.' },
  { nome: 'Protagonista', icone: '🌳', passos: 6, frase: 'Você já age por conta própria: joga, responde e experimenta.' },
  { nome: 'Especialista', icone: '🔎', passos: 14, frase: 'Você conhece os biomas e sabe explicar o caminho de cada resíduo.' },
  { nome: 'Referência do Ecoverse', icone: '🌎', passos: 24, frase: 'Quem tem dúvida sobre resíduos pode perguntar para você.' }
]);

const quizAprovado = (estado, ods) => (estado.quizzes?.[ods]?.score ?? 0) >= ACERTOS_PARA_PASSAR;
const missaoFeita = (estado, id) => (estado.completed ?? []).includes(id);
const experimentoFeito = (estado, id) => estrelasDe(estado.ecolab, id) > 0;

const nomeDaMissao = (id) => JOGOS[MISSIONS.find((m) => m.id === id).minigame].titulo;
const nomeDoQuiz = (ods) => QUIZ_ODS_DATA.find((q) => q.id === ods).title;
const nomeDoExperimento = (id) => EXPERIMENTOS.find((e) => e.id === id).titulo;

// Cada item diz o que conta, se já foi feito e onde se faz.
const missao = (id) => ({
  texto: `Missão ${id}: ${nomeDaMissao(id)}`,
  onde: 'missoes',
  feito: (estado) => missaoFeita(estado, id)
});
const quiz = (ods) => ({
  texto: `Quiz do ODS ${ods}: ${nomeDoQuiz(ods)}`,
  onde: 'quizzes',
  feito: (estado) => quizAprovado(estado, ods)
});
const experimento = (id) => ({
  texto: `EcoLab: ${nomeDoExperimento(id)}`,
  onde: 'ecolab',
  feito: (estado) => experimentoFeito(estado, id)
});
const marco = (texto, onde, feito) => ({ texto, onde, feito });

const quizzesAprovados = (estado) => QUIZ_ODS_DATA.filter((q) => quizAprovado(estado, q.id)).length;

// As seis trilhas. Cada missão e cada experimento aparece em uma só.
export const TRILHAS = Object.freeze([
  {
    id: 'separar',
    nome: 'Separar certo',
    icone: '🗂️',
    resumo: 'Cada material no seu coletor, e o que não é coletor comum no ponto de entrega.',
    itens: [
      missao(1), missao(2), missao(8), experimento('separacao'), experimento('descarte'),
      marco('Uma partida perfeita em qualquer missão', 'missoes', (e) => (e.perfectMinigames ?? 0) >= 1)
    ]
  },
  {
    id: 'agua',
    nome: 'Rios e mar',
    icone: '💧',
    resumo: 'O que é largado na rua desce para o rio e chega ao mar.',
    itens: [missao(3), missao(5), missao(7), experimento('oceanos'), quiz(6), quiz(14)]
  },
  {
    id: 'vida',
    nome: 'Florestas e animais',
    icone: '🌳',
    resumo: 'Resíduo fora do lugar pesa sobre a mata e sobre quem vive nela.',
    itens: [missao(4), missao(6), experimento('biodiversidade'), quiz(15)]
  },
  {
    id: 'ciclo',
    nome: 'Consumo e ciclo dos materiais',
    icone: '♻️',
    resumo: 'Antes de reciclar vem não gerar, reduzir e reutilizar.',
    itens: [
      experimento('reciclagem'), experimento('reutilizacao'), experimento('eletronicos'),
      experimento('consumo'), experimento('circular'), quiz(12)
    ]
  },
  {
    id: 'ods',
    nome: 'Conhecer os ODS',
    icone: '🎯',
    resumo: 'Os 17 objetivos que os países combinaram na ONU para 2030.',
    itens: [
      marco('3 quizzes aprovados', 'quizzes', (e) => quizzesAprovados(e) >= 3),
      marco('9 quizzes aprovados', 'quizzes', (e) => quizzesAprovados(e) >= 9),
      marco('Os 17 quizzes aprovados', 'quizzes', (e) => quizzesAprovados(e) >= QUIZ_ODS_DATA.length),
      marco('Um quiz sem nenhum erro', 'quizzes', (e) => Object.values(e.quizzes ?? {}).some((q) => q?.perfect))
    ]
  },
  {
    id: 'foco',
    nome: 'Foco nos estudos',
    icone: '⏱️',
    resumo: 'Estudar com atenção é o que rende a energia das missões.',
    itens: [
      marco('A primeira sessão de foco', 'estudar', (e) => (e.pomodorosCompleted ?? 0) >= 1),
      marco('5 sessões de foco', 'estudar', (e) => (e.pomodorosCompleted ?? 0) >= 5),
      marco('10 sessões de foco', 'estudar', (e) => (e.pomodorosCompleted ?? 0) >= 10),
      marco('3 sessões seguidas, com as pausas', 'estudar', (e) => (e.bestStreak ?? 0) >= 3)
    ]
  }
]);

export const TOTAL_DE_PASSOS = MISSIONS.length + QUIZ_ODS_DATA.length + EXPERIMENTOS.length;

export function passosDados(estado) {
  return MISSIONS.filter((m) => missaoFeita(estado, m.id)).length
    + quizzesAprovados(estado)
    + EXPERIMENTOS.filter((e) => experimentoFeito(estado, e.id)).length;
}

export function tituloPara(passos) {
  let posicao = 0;
  TITULOS.forEach((t, i) => { if (passos >= t.passos) posicao = i; });
  const atual = TITULOS[posicao];
  const seguinte = TITULOS[posicao + 1] ?? null;
  return {
    atual,
    seguinte,
    faltam: seguinte ? seguinte.passos - passos : 0,
    // Quanto do caminho entre o título de agora e o próximo já foi andado.
    andado: seguinte ? (passos - atual.passos) / (seguinte.passos - atual.passos) : 1
  };
}

// O que cada missão e cada experimento já feito deixou de lição. Os textos
// são os mesmos da tela de resultado, já revistos.
function licoes(estado) {
  const dasMissoes = MISSIONS.filter((m) => missaoFeita(estado, m.id)).map((m) => {
    const jogo = JOGOS[m.minigame];
    return { origem: `Missão ${m.id} · ${jogo.titulo}`, texto: jogo.aprendizado.saida, ods: jogo.aprendizado.ods };
  });
  const doLaboratorio = EXPERIMENTOS.filter((e) => experimentoFeito(estado, e.id)).map((e) => ({
    origem: `EcoLab · ${e.titulo}`, texto: e.aprendizado.saida, ods: e.aprendizado.ods
  }));
  return [...dasMissoes, ...doLaboratorio];
}

// O próximo passo que faz sentido agora, pela ordem em que o jogo abre as coisas.
function proximoPasso(estado) {
  const proxima = MISSIONS.find((m) => !missaoFeita(estado, m.id));
  const nenhumaFeita = MISSIONS.every((m) => !missaoFeita(estado, m.id));
  if (nenhumaFeita) return { texto: 'Comece pela missão 1, na Amazônia.', onde: 'missoes', rotulo: 'Ver as missões' };
  if (!experimentoFeito(estado, EXPERIMENTOS[0].id)) {
    return { texto: 'O EcoLab não gasta energia: faça o primeiro experimento.', onde: 'ecolab', rotulo: 'Abrir o EcoLab' };
  }
  if (quizzesAprovados(estado) === 0) {
    return { texto: 'Você já liberou quizzes. Três acertos fazem um bioma ganhar cor.', onde: 'quizzes', rotulo: 'Abrir os quizzes' };
  }
  if (proxima) {
    const temEnergia = (estado.energy ?? 0) >= proxima.costEnergy;
    return temEnergia
      ? { texto: `A missão ${proxima.id} está à sua espera.`, onde: 'missoes', rotulo: 'Ver as missões' }
      : { texto: `Falta energia para a missão ${proxima.id}. Uma sessão de foco rende 2.`, onde: 'estudar', rotulo: 'Estudar agora' };
  }
  const experimentoQueFalta = EXPERIMENTOS.find((e) => !experimentoFeito(estado, e.id));
  if (experimentoQueFalta) return { texto: 'As oito missões estão feitas. Ainda há experimento no EcoLab.', onde: 'ecolab', rotulo: 'Abrir o EcoLab' };
  if (quizzesAprovados(estado) < QUIZ_ODS_DATA.length) {
    return { texto: 'Faltam quizzes para fechar os 17 ODS.', onde: 'quizzes', rotulo: 'Abrir os quizzes' };
  }
  return { texto: 'Você fez tudo o que o Ecoverse tem hoje. Que tal melhorar as estrelas do EcoLab?', onde: 'ecolab', rotulo: 'Abrir o EcoLab' };
}

export function retratoDaJornada(estado) {
  const passos = passosDados(estado);
  const trilhas = TRILHAS.map((trilha) => {
    const itens = trilha.itens.map((item) => ({ texto: item.texto, onde: item.onde, feito: Boolean(item.feito(estado)) }));
    const feitos = itens.filter((i) => i.feito).length;
    return {
      id: trilha.id,
      nome: trilha.nome,
      icone: trilha.icone,
      resumo: trilha.resumo,
      itens,
      feitos,
      total: itens.length,
      completa: feitos === itens.length,
      proximo: itens.find((i) => !i.feito) ?? null
    };
  });

  return {
    passos,
    totalDePassos: TOTAL_DE_PASSOS,
    titulo: tituloPara(passos),
    numeros: [
      { id: 'missoes', nome: 'Missões', valor: MISSIONS.filter((m) => missaoFeita(estado, m.id)).length, total: MISSIONS.length },
      { id: 'quizzes', nome: 'Quizzes aprovados', valor: quizzesAprovados(estado), total: QUIZ_ODS_DATA.length },
      { id: 'estrelas', nome: 'Estrelas do EcoLab', valor: totalDeEstrelas(estado.ecolab), total: EXPERIMENTOS.length * MAX_ESTRELAS },
      { id: 'conquistas', nome: 'Conquistas', valor: Math.min((estado.achievements ?? []).length, ACHIEVEMENTS.length), total: ACHIEVEMENTS.length },
      { id: 'foco', nome: 'Sessões de foco', valor: estado.pomodorosCompleted ?? 0, total: null }
    ],
    trilhas,
    trilhasCompletas: trilhas.filter((t) => t.completa).length,
    licoes: licoes(estado),
    proximo: proximoPasso(estado)
  };
}
