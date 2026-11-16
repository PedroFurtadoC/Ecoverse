import { GAME_CONFIG } from '../config/data.js';

function initialState() {
  return {
    energy: GAME_CONFIG.initialEnergy,
    coins: GAME_CONFIG.initialCoins,
    impact: GAME_CONFIG.initialImpact,
    completed: [],
    currentMission: null,
    pomodorosCompleted: 0,
    bestStreak: 0,
    perfectMinigames: 0,
    achievements: [],
    plantedTrees: [],
    // Progresso dos quizzes ODS por id: { "1": { score, perfect, attempts }, ... }
    // Vive aqui no estado principal pra ir junto com o save e o sync na nuvem.
    quizzes: {},
    eggCompleted: false,
    // Estrelas do EcoLab por experimento: { separacao: 3, ... }. Fica só
    // neste aparelho: a nuvem não tem coluna para isso.
    ecolab: {},
    lastSavedAt: null
  };
}

// Só o que tem cara de estrela (1 a 3) entra, e em quantidade limitada: o
// save pode ter sido editado à mão.
function estrelasValidas(bruto) {
  const limpo = {};
  if (!bruto || typeof bruto !== 'object') return limpo;
  for (const [id, valor] of Object.entries(bruto).slice(0, 40)) {
    if (/^[a-z][a-z0-9-]{0,30}$/.test(id) && Number.isInteger(valor) && valor >= 1 && valor <= 3) limpo[id] = valor;
  }
  return limpo;
}

export const state = initialState();

// Volta o jogo ao começo, como numa primeira visita. Leva junto o recorde e o
// modo livre que cada minigame guarda à parte (chaves m1_, m2_, m6v2_ etc.).
export function resetState() {
  Object.assign(state, initialState());
  saveState();
  try {
    for (const key of Object.keys(localStorage)) {
      if (/^m\d+(v\d+)?_/.test(key)) localStorage.removeItem(key);
    }
  } catch (e) { /* silent */ }
}

// De quem é o save deste navegador: o id da última conta que sincronizou
// com ele. Save sem dono é de quem jogou sem conta.
const OWNER_KEY = `${GAME_CONFIG.storageKey}_conta`;

export function getLocalOwner() {
  try { return localStorage.getItem(OWNER_KEY); } catch (e) { return null; }
}

export function setLocalOwner(userId) {
  try { localStorage.setItem(OWNER_KEY, userId); } catch (e) { /* silent */ }
}

export function clearLocalOwner() {
  try { localStorage.removeItem(OWNER_KEY); } catch (e) { /* silent */ }
}

export function saveState() {
  try {
    state.lastSavedAt = new Date().toISOString();
    localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify({
      energy: state.energy, coins: state.coins,
      impact: state.impact, completed: state.completed,
      pomodorosCompleted: state.pomodorosCompleted,
      bestStreak: state.bestStreak,
      perfectMinigames: state.perfectMinigames,
      achievements: state.achievements,
      plantedTrees: state.plantedTrees,
      quizzes: state.quizzes,
      eggCompleted: state.eggCompleted,
      ecolab: state.ecolab,
      lastSavedAt: state.lastSavedAt
    }));
  } catch (e) { /* silent */ }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(GAME_CONFIG.storageKey);
    if (raw) {
      const s = JSON.parse(raw);
      state.energy              = s.energy ?? GAME_CONFIG.initialEnergy;
      state.coins               = s.coins ?? GAME_CONFIG.initialCoins;
      state.impact              = s.impact ?? GAME_CONFIG.initialImpact;
      state.completed           = s.completed ?? [];
      state.pomodorosCompleted  = s.pomodorosCompleted ?? 0;
      state.bestStreak          = s.bestStreak ?? 0;
      state.perfectMinigames    = s.perfectMinigames ?? 0;
      state.achievements        = s.achievements ?? [];
      state.plantedTrees        = s.plantedTrees ?? [];
      state.quizzes             = s.quizzes ?? {};
      state.eggCompleted        = s.eggCompleted === true;
      state.ecolab              = estrelasValidas(s.ecolab);
      state.lastSavedAt         = s.lastSavedAt ?? null;
    }
  } catch (e) { /* start fresh */ }
}

// Junta ao estado desta aba o save que outra aba acabou de gravar, com as
// mesmas regras da nuvem: une missões e conquistas e fica com o maior valor
// de cada contador. Sem isso, a aba que gravasse por último apagava o que a
// outra tinha feito. Devolve true se algo mudou aqui.
export function applySaveFromOtherTab(json) {
  let outro;
  try { outro = JSON.parse(json); } catch (e) { return false; }
  if (!outro || typeof outro !== 'object') return false;

  const mudou = applyCloudState({
    energy: outro.energy,
    coins: outro.coins,
    impact: outro.impact,
    completed: outro.completed,
    achievements: outro.achievements,
    planted_trees: outro.plantedTrees,
    pomodoros_completed: outro.pomodorosCompleted,
    best_streak: outro.bestStreak,
    perfect_minigames: outro.perfectMinigames,
    quizzes: outro.quizzes
  });
  const achouEgg = outro.eggCompleted === true && !state.eggCompleted;
  if (achouEgg) state.eggCompleted = true;

  // EcoLab: fica a melhor marca de cada experimento.
  let mudouEcoLab = false;
  for (const [id, estrelas] of Object.entries(estrelasValidas(outro.ecolab))) {
    if (estrelas > (state.ecolab[id] ?? 0)) {
      state.ecolab[id] = estrelas;
      mudouEcoLab = true;
    }
  }
  return mudou || achouEgg || mudouEcoLab;
}

// Formato do progresso na tabela `progress` do Supabase (snake_case). É o que
// o sync envia e o que entra no pacote de exportação LGPD, então os dois
// saem daqui para não divergirem.
export function toCloudSnapshot() {
  return {
    energy: state.energy,
    coins: state.coins,
    impact: state.impact,
    completed: state.completed,
    achievements: state.achievements,
    planted_trees: state.plantedTrees,
    pomodoros_completed: state.pomodorosCompleted,
    best_streak: state.bestStreak,
    perfect_minigames: state.perfectMinigames,
    quizzes: state.quizzes ?? {}
  };
}

// Score determinístico e monotonicamente crescente, uma vez que o
// jogador avança numa dimensão, ela nunca regride. Usado como tie-breaker
// pra decidir qual save é o "mais avançado" sem depender de timestamp
// (parser de data falha em alguns formatos do Postgres, clock drift,
// race condition de lastSavedAt em boot). Pesos privilegiam o que é
// difícil de obter: missão completa vale mais que moeda solta.
export function progressScore(s) {
  if (!s) return -1;
  const completed = (s.completed?.length ?? 0);
  const coins     = (s.coins ?? 0);
  const pomodoros = (s.pomodoros_completed ?? s.pomodorosCompleted ?? 0);
  const achiev    = (s.achievements?.length ?? 0);
  const quizzes   = Object.keys(s.quizzes ?? {}).length;
  const trees     = (s.planted_trees?.length ?? s.plantedTrees?.length ?? 0);
  return completed * 100 + pomodoros * 25 + quizzes * 20 + achiev * 10 + coins + trees;
}

// Indica se o save tem qualquer sinal de progresso real. Usado pra
// decidir o lado "vazio" do merge: quando um save está zerado, o outro
// vence sem comparação.
export function hasMeaningfulProgress(s) {
  if (!s) return false;
  return (s.coins ?? 0) > 0
      || (s.completed?.length ?? 0) > 0
      || (s.pomodoros_completed ?? s.pomodorosCompleted ?? 0) > 0
      || (s.achievements?.length ?? 0) > 0
      || Object.keys(s.quizzes ?? {}).length > 0;
}

// Aplica os campos da nuvem no state local fazendo merge inteligente:
// - arrays (completed, achievements): UNION: preserva itens dos dois lados
// - contadores monotônicos (coins, pomodoros, impact): MAX
// - energia (oscila por gasto): adota o lado com maior progressScore
// - plantedTrees: lado com mais árvores vence (não dá pra unir bem porque
//   coordenadas são aleatórias e podem duplicar visualmente)
// - quizzes: por ID, mantém o melhor score
//
// Retorna true se alguma coisa mudou em state, útil pra decidir se
// dispara HUD update / refresh de globo / toast pro usuário.
export function applyCloudState(cloudState) {
  if (!cloudState) return false;

  const before = JSON.stringify({
    c: state.coins, cm: state.completed.length, p: state.pomodorosCompleted,
    a: state.achievements.length, q: Object.keys(state.quizzes ?? {}).length,
    t: state.plantedTrees.length, i: state.impact
  });

  const cloudIsAhead = progressScore(cloudState) > progressScore(state);
  const union = (a = [], b = []) => Array.from(new Set([...(a ?? []), ...(b ?? [])]));

  // Energia segue o save vencedor. Se a nuvem está à frente, foi gasta lá.
  if (cloudIsAhead && Number.isFinite(cloudState.energy)) {
    state.energy = cloudState.energy;
  }

  state.coins              = Math.max(state.coins ?? 0,              cloudState.coins ?? 0);
  state.impact             = Math.max(Number(state.impact ?? 0),     Number(cloudState.impact ?? 0));
  state.pomodorosCompleted = Math.max(state.pomodorosCompleted ?? 0, cloudState.pomodoros_completed ?? 0);
  state.bestStreak         = Math.max(state.bestStreak ?? 0,         cloudState.best_streak ?? 0);
  state.perfectMinigames   = Math.max(state.perfectMinigames ?? 0,   cloudState.perfect_minigames ?? 0);

  state.completed    = union(state.completed,    cloudState.completed);
  state.achievements = union(state.achievements, cloudState.achievements);

  // Árvores: lado com mais. Coordenadas aleatórias não unem bem.
  const cloudTrees = cloudState.planted_trees ?? [];
  if (cloudTrees.length > (state.plantedTrees?.length ?? 0)) {
    state.plantedTrees = cloudTrees;
  }

  // Quizzes: por ODS id, mantém o melhor score.
  const localQ = state.quizzes ?? {};
  const cloudQ = cloudState.quizzes ?? {};
  const merged = { ...localQ };
  for (const [id, c] of Object.entries(cloudQ)) {
    const l = merged[id];
    const lScore = l?.score ?? -1;
    const cScore = c?.score ?? -1;
    if (cScore > lScore) merged[id] = c;
    else if (cScore === lScore && c?.perfect && !l?.perfect) merged[id] = c;
  }
  state.quizzes = merged;

  const after = JSON.stringify({
    c: state.coins, cm: state.completed.length, p: state.pomodorosCompleted,
    a: state.achievements.length, q: Object.keys(state.quizzes ?? {}).length,
    t: state.plantedTrees.length, i: state.impact
  });
  return before !== after;
}
