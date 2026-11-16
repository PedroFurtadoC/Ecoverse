import { beforeEach, describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../../src/js/config/data.js';
import {
  state, saveState, loadState, resetState, applyCloudState, progressScore,
  hasMeaningfulProgress, toCloudSnapshot, getLocalOwner, setLocalOwner, clearLocalOwner, applySaveFromOtherTab
} from '../../src/js/store/state.js';

beforeEach(() => {
  localStorage.clear();
  resetState();
});

describe('save local', () => {
  it('começa com a energia inicial e sem progresso', () => {
    expect(state.energy).toBe(GAME_CONFIG.initialEnergy);
    expect(state.coins).toBe(0);
    expect(state.completed).toEqual([]);
    expect(hasMeaningfulProgress(state)).toBe(false);
  });

  it('grava e lê de volta o mesmo progresso', () => {
    Object.assign(state, {
      energy: 7, coins: 42, impact: 1.3, completed: [1, 2], pomodorosCompleted: 3,
      bestStreak: 2, perfectMinigames: 1, achievements: ['first_mission'],
      plantedTrees: [{ lat: 1, lng: 2, color: '#2ECC71' }],
      quizzes: { 1: { score: 4, perfect: false, attempts: 1 } }, eggCompleted: true
    });
    saveState();
    const esperado = JSON.parse(JSON.stringify(toCloudSnapshot()));

    Object.assign(state, { energy: 0, coins: 0, completed: [], quizzes: {}, eggCompleted: false });
    loadState();

    expect(JSON.parse(JSON.stringify(toCloudSnapshot()))).toEqual(esperado);
    expect(state.eggCompleted).toBe(true);
  });

  it('usa a chave de save que os jogadores já têm', () => {
    saveState();
    expect(GAME_CONFIG.storageKey).toBe('ecoverse_save_v6');
    expect(localStorage.getItem('ecoverse_save_v6')).not.toBeNull();
  });

  it('save antigo sem campos novos carrega com os padrões', () => {
    localStorage.setItem('ecoverse_save_v6', JSON.stringify({ energy: 5, coins: 10, completed: [1] }));
    loadState();
    expect(state.energy).toBe(5);
    expect(state.quizzes).toEqual({});
    expect(state.eggCompleted).toBe(false);
    expect(state.achievements).toEqual([]);
  });

  it('save corrompido não derruba o jogo', () => {
    localStorage.setItem('ecoverse_save_v6', '{quebrado');
    expect(() => loadState()).not.toThrow();
    expect(state.energy).toBe(GAME_CONFIG.initialEnergy);
  });

  it('voltar ao começo leva os recordes dos minigames e deixa o resto', () => {
    localStorage.setItem('m1_best_score', '90');
    localStorage.setItem('m6v2_best', '300');
    localStorage.setItem('outra_coisa', 'fica');
    state.coins = 99;
    resetState();
    expect(state.coins).toBe(0);
    expect(localStorage.getItem('m1_best_score')).toBeNull();
    expect(localStorage.getItem('m6v2_best')).toBeNull();
    expect(localStorage.getItem('outra_coisa')).toBe('fica');
  });

  it('guarda e apaga o dono do save', () => {
    expect(getLocalOwner()).toBeNull();
    setLocalOwner('conta-a');
    expect(getLocalOwner()).toBe('conta-a');
    expect(localStorage.getItem('ecoverse_save_v6_conta')).toBe('conta-a');
    clearLocalOwner();
    expect(getLocalOwner()).toBeNull();
  });
});

describe('junção com a nuvem', () => {
  const nuvem = (extra = {}) => ({
    energy: 3, coins: 0, impact: 0, completed: [], achievements: [], planted_trees: [],
    pomodoros_completed: 0, best_streak: 0, perfect_minigames: 0, quizzes: {}, ...extra
  });

  it('sem linha na nuvem não muda nada', () => {
    expect(applyCloudState(null)).toBe(false);
  });

  it('une missões e conquistas dos dois lados', () => {
    state.completed = [1, 2];
    state.achievements = ['first_mission'];
    const mudou = applyCloudState(nuvem({ completed: [2, 3], achievements: ['first_pomodoro'] }));
    expect(mudou).toBe(true);
    expect([...state.completed].sort()).toEqual([1, 2, 3]);
    expect([...state.achievements].sort()).toEqual(['first_mission', 'first_pomodoro']);
  });

  it('fica com o maior valor de cada contador, sem somar', () => {
    Object.assign(state, { coins: 40, impact: 2.5, pomodorosCompleted: 4, bestStreak: 1, perfectMinigames: 2 });
    applyCloudState(nuvem({ coins: 25, impact: 3.1, pomodoros_completed: 6, best_streak: 3, perfect_minigames: 1 }));
    expect(state.coins).toBe(40);
    expect(state.impact).toBe(3.1);
    expect(state.pomodorosCompleted).toBe(6);
    expect(state.bestStreak).toBe(3);
    expect(state.perfectMinigames).toBe(2);
  });

  it('a energia vem do lado mais avançado', () => {
    state.energy = 9;
    applyCloudState(nuvem({ energy: 1, completed: [1, 2, 3], coins: 50 }));
    expect(state.energy).toBe(1);

    resetState();
    Object.assign(state, { energy: 9, completed: [1, 2, 3], coins: 50 });
    applyCloudState(nuvem({ energy: 1 }));
    expect(state.energy).toBe(9);
  });

  it('missão feita offline nunca se perde', () => {
    state.completed = [1, 2, 3, 4];
    applyCloudState(nuvem({ completed: [1], coins: 500, pomodoros_completed: 30 }));
    expect(state.completed).toEqual([1, 2, 3, 4]);
  });

  it('guarda a melhor pontuação de cada quiz', () => {
    state.quizzes = { 1: { score: 3, perfect: false, attempts: 2 }, 2: { score: 5, perfect: true, attempts: 1 } };
    applyCloudState(nuvem({ quizzes: { 1: { score: 5, perfect: true, attempts: 1 }, 2: { score: 4, perfect: false, attempts: 3 }, 3: { score: 3, perfect: false, attempts: 1 } } }));
    expect(state.quizzes[1].score).toBe(5);
    expect(state.quizzes[2].score).toBe(5);
    expect(state.quizzes[3].score).toBe(3);
  });

  it('aplicar a mesma nuvem duas vezes não muda nada na segunda', () => {
    const linha = nuvem({ coins: 30, completed: [1, 2], achievements: ['first_mission'], pomodoros_completed: 2 });
    expect(applyCloudState(linha)).toBe(true);
    expect(applyCloudState(linha)).toBe(false);
  });

  it('conquista já obtida nunca se perde, mesmo que o outro lado não a tenha', () => {
    state.achievements = ['coins_200', 'egg_triagem'];
    state.coins = 210;
    applyCloudState(nuvem({ coins: 5, achievements: ['first_pomodoro'] }));
    expect([...state.achievements].sort()).toEqual(['coins_200', 'egg_triagem', 'first_pomodoro']);
    expect(state.coins).toBe(210);
  });

  it('a nota de progresso nunca cai quando o jogador avança', () => {
    const antes = progressScore(state);
    state.completed.push(1);
    const comMissao = progressScore(state);
    state.pomodorosCompleted++;
    const comPomodoro = progressScore(state);
    expect(comMissao).toBeGreaterThan(antes);
    expect(comPomodoro).toBeGreaterThan(comMissao);
    expect(progressScore(null)).toBe(-1);
  });

  it('o formato da nuvem tem exatamente as colunas da tabela progress', () => {
    expect(Object.keys(toCloudSnapshot()).sort()).toEqual([
      'achievements', 'best_streak', 'coins', 'completed', 'energy', 'impact',
      'perfect_minigames', 'planted_trees', 'pomodoros_completed', 'quizzes'
    ]);
  });
});

describe('duas abas no mesmo navegador', () => {
  const saveDaOutraAba = (extra = {}) => JSON.stringify({
    energy: 3, coins: 0, impact: 0, completed: [], pomodorosCompleted: 0, bestStreak: 0,
    perfectMinigames: 0, achievements: [], plantedTrees: [], quizzes: {}, eggCompleted: false, ...extra
  });

  it('a mesma missão concluída nas duas abas conta uma vez', () => {
    Object.assign(state, { coins: 10, completed: [1], energy: 2 });
    const mudou = applySaveFromOtherTab(saveDaOutraAba({ coins: 10, completed: [1], energy: 2 }));
    expect(mudou).toBe(false);
    expect(state.completed).toEqual([1]);
    expect(state.coins).toBe(10);
  });

  it('o que a outra aba fez entra, e o que esta fez continua', () => {
    Object.assign(state, { coins: 15, completed: [1], pomodorosCompleted: 1 });
    const mudou = applySaveFromOtherTab(saveDaOutraAba({ coins: 10, completed: [2], achievements: ['first_mission'], eggCompleted: true }));
    expect(mudou).toBe(true);
    expect([...state.completed].sort()).toEqual([1, 2]);
    expect(state.coins).toBe(15);
    expect(state.pomodorosCompleted).toBe(1);
    expect(state.achievements).toEqual(['first_mission']);
    expect(state.eggCompleted).toBe(true);
  });

  it('save ilegível da outra aba é ignorado', () => {
    state.coins = 7;
    expect(applySaveFromOtherTab('{quebrado')).toBe(false);
    expect(applySaveFromOtherTab('null')).toBe(false);
    expect(state.coins).toBe(7);
  });
});

describe('estrelas do EcoLab', () => {
  it('começam vazias, são gravadas e voltam na leitura', () => {
    expect(state.ecolab).toEqual({});
    state.ecolab = { separacao: 3, reciclagem: 2 };
    saveState();
    state.ecolab = {};
    loadState();
    expect(state.ecolab).toEqual({ separacao: 3, reciclagem: 2 });
  });

  it('save antigo, sem o campo, carrega sem estrelas', () => {
    localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify({ energy: 3, coins: 10, completed: [1] }));
    loadState();
    expect(state.ecolab).toEqual({});
    expect(state.completed).toEqual([1]);
  });

  it('o que não tem cara de estrela é descartado na leitura', () => {
    localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify({
      ecolab: { separacao: 3, oceanos: 9, consumo: 0, descarte: '3', '<script>': 2, circular: 2.5, reciclagem: 1 }
    }));
    loadState();
    expect(state.ecolab).toEqual({ separacao: 3, reciclagem: 1 });
  });

  it('campo que não é objeto vira vazio', () => {
    for (const estragado of [null, 7, 'texto', []]) {
      localStorage.setItem(GAME_CONFIG.storageKey, JSON.stringify({ ecolab: estragado }));
      loadState();
      expect(state.ecolab).toEqual({});
    }
  });

  it('não vão para a nuvem', () => {
    state.ecolab = { separacao: 3 };
    expect(Object.keys(toCloudSnapshot())).not.toContain('ecolab');
  });

  it('entre duas abas, fica a melhor marca de cada experimento', () => {
    state.ecolab = { separacao: 2, reciclagem: 3 };
    const mudou = applySaveFromOtherTab(JSON.stringify({ ecolab: { separacao: 3, reciclagem: 1, oceanos: 2 } }));
    expect(mudou).toBe(true);
    expect(state.ecolab).toEqual({ separacao: 3, reciclagem: 3, oceanos: 2 });
    expect(applySaveFromOtherTab(JSON.stringify({ ecolab: { separacao: 1 } }))).toBe(false);
  });

  it('voltar ao começo apaga as estrelas', () => {
    state.ecolab = { separacao: 3 };
    resetState();
    expect(state.ecolab).toEqual({});
  });
});
