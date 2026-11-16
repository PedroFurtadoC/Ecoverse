import { describe, expect, it, vi } from 'vitest';
import {
  GAME_CONFIG, POMODORO_CONFIG, MISSIONS, ACHIEVEMENTS, QUIZ_ODS_DATA, TIPS, TEAM
} from '../../src/js/config/data.js';
import * as Conquistas from '../../src/js/modules/achievements.js';

const estadoInicial = () => ({
  energy: GAME_CONFIG.initialEnergy, coins: 0, impact: 0, completed: [],
  pomodorosCompleted: 0, bestStreak: 0, perfectMinigames: 0, achievements: [],
  quizzes: {}, eggCompleted: false
});

describe('missões', () => {
  it('são oito, numeradas de 1 a 8, cada uma liberada pela anterior', () => {
    expect(MISSIONS.map((m) => m.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(MISSIONS[0].prereqId).toBeNull();
    for (let i = 1; i < MISSIONS.length; i++) expect(MISSIONS[i].prereqId).toBe(MISSIONS[i - 1].id);
  });

  it('cada uma tem um minigame próprio', () => {
    const jogos = MISSIONS.map((m) => m.minigame);
    expect(new Set(jogos).size).toBe(8);
    expect(jogos).toEqual(['andre_1', 'andre_2', 'felipe_1', 'felipe_2', 'pedro_b_1', 'pedro_b_2', 'thiago_1', 'thiago_2']);
  });

  it('toda foto tem autor, licença e origem', () => {
    for (const m of MISSIONS) {
      expect(m.photo, `missão ${m.id}`).toMatch(/^assets\/photo-.+\.(jpg|webp|avif)$/);
      expect(m.photoAlt.length, `missão ${m.id}`).toBeGreaterThan(10);
      expect(m.photoCredit.author).toBeTruthy();
      expect(m.photoCredit.license).toBeTruthy();
      expect(m.photoCredit.source).toMatch(/^https:\/\//);
    }
  });

  it('a economia é a combinada: 25 de energia, 288 moedas, 14,9 kg', () => {
    const soma = (campo) => MISSIONS.reduce((total, m) => total + m[campo], 0);
    expect(MISSIONS.map((m) => m.costEnergy)).toEqual([1, 2, 2, 3, 3, 4, 5, 5]);
    expect(soma('costEnergy')).toBe(25);
    expect(soma('rewardCoins')).toBe(288);
    expect(soma('impactCO2')).toBeCloseTo(14.9, 5);
    expect(GAME_CONFIG.initialEnergy).toBe(3);
    expect(POMODORO_CONFIG.rewardEnergy).toBe(2);
    expect(POMODORO_CONFIG.rewardCoins).toBe(5);
  });

  it('a energia inicial paga exatamente as duas primeiras missões', () => {
    expect(MISSIONS[0].costEnergy + MISSIONS[1].costEnergy).toBe(GAME_CONFIG.initialEnergy);
  });
});

describe('conquistas', () => {
  it('são 16, com ids únicos e uma secreta', () => {
    expect(ACHIEVEMENTS).toHaveLength(16);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(16);
    expect(ACHIEVEMENTS.filter((a) => a.secret).map((a) => a.id)).toEqual(['egg_triagem']);
  });

  it('nenhuma vem liberada num jogo novo, e nenhuma condição quebra', () => {
    for (const a of ACHIEVEMENTS) {
      expect(() => a.condition(estadoInicial()), a.id).not.toThrow();
      expect(a.condition(estadoInicial()), a.id).toBe(false);
    }
  });

  // Percorre o jogo como um jogador de verdade: só inicia missão com energia,
  // e a energia que falta vem de Pomodoros. Anota em que momento cada
  // conquista passa a valer.
  it('todas são alcançáveis jogando do início ao fim', () => {
    const s = estadoInicial();
    const liberadaEm = {};
    const confere = (momento) => {
      for (const a of ACHIEVEMENTS) {
        if (!liberadaEm[a.id] && a.condition(s)) liberadaEm[a.id] = momento;
      }
    };
    const pomodoro = () => {
      s.pomodorosCompleted++;
      s.energy += POMODORO_CONFIG.rewardEnergy;
      s.coins += POMODORO_CONFIG.rewardCoins;
      s.bestStreak = Math.max(s.bestStreak, Math.min(s.pomodorosCompleted, 3));
      confere(`pomodoro ${s.pomodorosCompleted}`);
    };

    for (const m of MISSIONS) {
      while (s.energy < m.costEnergy) pomodoro();
      s.energy -= m.costEnergy;
      s.coins += m.rewardCoins;
      s.impact += m.impactCO2;
      s.completed.push(m.id);
      if (m.id <= 3) s.perfectMinigames++;
      confere(`missão ${m.id}`);
    }
    expect(s.pomodorosCompleted).toBe(11);

    while (s.pomodorosCompleted < 25) pomodoro();
    s.eggCompleted = true;
    confere('triagem escondida');

    expect(Object.keys(liberadaEm).sort()).toEqual(ACHIEVEMENTS.map((a) => a.id).sort());
    expect(liberadaEm.first_mission).toBe('missão 1');
    expect(liberadaEm.missions_3).toBe('missão 3');
    expect(liberadaEm.logistics_5).toBe('missão 5');
    expect(liberadaEm.all_missions).toBe('missão 8');
    expect(liberadaEm.impact_5).toBe('missão 5');
    expect(liberadaEm.impact_10).toBe('missão 7');
    expect(liberadaEm.pomo_25).toBe('pomodoro 25');
    expect(liberadaEm.egg_triagem).toBe('triagem escondida');
  });
});

describe('verificação das conquistas', () => {
  it('libera cada conquista uma vez só', () => {
    Conquistas.init([]);
    const s = { ...estadoInicial(), pomodorosCompleted: 1 };
    expect(Conquistas.check(s).map((a) => a.id)).toEqual(['first_pomodoro']);
    expect(Conquistas.check(s)).toEqual([]);
    expect(Conquistas.getUnlocked()).toEqual(['first_pomodoro']);
  });

  it('estado quebrado aparece no console e não trava as outras conquistas', () => {
    Conquistas.init([]);
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      // Sem a lista de missões, as conquistas de missão quebram ao ler o tamanho dela.
      const s = { ...estadoInicial(), completed: undefined, coins: 60, pomodorosCompleted: 1 };
      const liberadas = Conquistas.check(s).map((a) => a.id);
      expect(liberadas).toEqual(['first_pomodoro', 'coins_50']);
      expect(erro).toHaveBeenCalledTimes(4);
      expect(erro.mock.calls[0][0]).toContain('first_mission');
    } finally {
      erro.mockRestore();
    }
  });
});

describe('quizzes dos ODS', () => {
  it('são 17, um por ODS, com cinco perguntas de quatro opções', () => {
    expect(QUIZ_ODS_DATA.map((q) => q.id)).toEqual(Array.from({ length: 17 }, (_, i) => i + 1));
    for (const ods of QUIZ_ODS_DATA) {
      expect(ods.questions, `ODS ${ods.id}`).toHaveLength(5);
      for (const p of ods.questions) {
        expect(p.opts, `ODS ${ods.id}: ${p.q}`).toHaveLength(4);
        expect(new Set(p.opts).size, `ODS ${ods.id}: ${p.q}`).toBe(4);
        expect(p.correct).toBeGreaterThanOrEqual(0);
        expect(p.correct).toBeLessThan(4);
      }
    }
  });

  it('liberam em três fases, com recompensa crescente', () => {
    const porFase = (fase) => QUIZ_ODS_DATA.filter((q) => q.unlockPhase === fase);
    expect(porFase(1).map((q) => q.id)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(porFase(2).map((q) => q.id)).toEqual([7, 8, 9, 10, 11, 12]);
    expect(porFase(3).map((q) => q.id)).toEqual([13, 14, 15, 16, 17]);
    expect(new Set(porFase(1).map((q) => q.reward))).toEqual(new Set([15]));
    expect(new Set(porFase(2).map((q) => q.reward))).toEqual(new Set([20]));
    expect(new Set(porFase(3).map((q) => q.reward))).toEqual(new Set([25]));
  });
});

describe('textos', () => {
  // "Lixo" só vale para rejeito, e nenhum texto de conteúdo usa a palavra hoje.
  // Se um dia entrar, este teste obriga a olhar o contexto.
  it('o conteúdo não usa "lixo" nem "lixeira"', () => {
    const textos = JSON.stringify({
      missoes: MISSIONS.map((m) => [m.title, m.desc, m.photoAlt]),
      conquistas: ACHIEVEMENTS.map((a) => [a.title, a.desc, a.hint]),
      quizzes: QUIZ_ODS_DATA,
      dicas: TIPS
    });
    expect(textos).not.toMatch(/lixeira/i);
    expect(textos).not.toMatch(/\blixo\b/i);
  });

  it('a equipe aparece inteira nos créditos', () => {
    expect(TEAM.map((p) => p.name)).toEqual([
      'Pedro Furtado Cunha', 'André Fernando Machado', 'Felipe de Sousa Pegoraro',
      'Pedro Borges Casaroti', 'Thiago Salata Siena', 'Ígor Polegato'
    ]);
  });
});
