import { describe, it, expect } from 'vitest';
import { MISSIONS, QUIZ_ODS_DATA, ACHIEVEMENTS } from '../../src/js/config/data.js';
import { EXPERIMENTOS } from '../../src/js/modules/ecolab/catalogo.js';
import {
  TITULOS, TRILHAS, TOTAL_DE_PASSOS, passosDados, tituloPara, retratoDaJornada
} from '../../src/js/modules/jornada/retrato.js';

const NOVO = { energy: 3, coins: 0, completed: [], quizzes: {}, ecolab: {}, achievements: [], pomodorosCompleted: 0, bestStreak: 0, perfectMinigames: 0 };
const quiz = (score, perfect = false) => ({ score, perfect, attempts: 1 });
const TUDO = {
  energy: 0,
  coins: 343,
  completed: MISSIONS.map((m) => m.id),
  quizzes: Object.fromEntries(QUIZ_ODS_DATA.map((q) => [q.id, quiz(5, true)])),
  ecolab: Object.fromEntries(EXPERIMENTOS.map((e) => [e.id, 3])),
  achievements: ACHIEVEMENTS.map((a) => a.id),
  pomodorosCompleted: 25,
  bestStreak: 3,
  perfectMinigames: 3
};

describe('títulos', () => {
  it('começam do zero, só sobem, e o último cabe no que o jogo tem', () => {
    expect(TITULOS[0].passos).toBe(0);
    for (let i = 1; i < TITULOS.length; i++) expect(TITULOS[i].passos).toBeGreaterThan(TITULOS[i - 1].passos);
    expect(TITULOS.at(-1).passos).toBeLessThanOrEqual(TOTAL_DE_PASSOS);
    expect(new Set(TITULOS.map((t) => t.nome)).size).toBe(TITULOS.length);
  });

  it('cada título começa exatamente no seu número de passos', () => {
    for (const [i, titulo] of TITULOS.entries()) {
      expect(tituloPara(titulo.passos).atual).toBe(titulo);
      if (i > 0) expect(tituloPara(titulo.passos - 1).atual).toBe(TITULOS[i - 1]);
    }
  });

  it('diz quanto falta para o próximo e quanto do caminho já foi', () => {
    const { atual, seguinte, faltam, andado } = tituloPara(3);
    expect(atual.nome).toBe('Aprendiz');
    expect(seguinte.nome).toBe('Protagonista');
    expect(faltam).toBe(3);
    expect(andado).toBeCloseTo(2 / 5);
  });

  it('no último título não há próximo', () => {
    const fim = tituloPara(TOTAL_DE_PASSOS);
    expect(fim.atual).toBe(TITULOS.at(-1));
    expect(fim.seguinte).toBeNull();
    expect(fim.faltam).toBe(0);
    expect(fim.andado).toBe(1);
  });
});

describe('passos', () => {
  it('o total é o que o jogo tem: missões, quizzes e experimentos', () => {
    expect(TOTAL_DE_PASSOS).toBe(8 + 17 + 9);
    expect(passosDados(NOVO)).toBe(0);
    expect(passosDados(TUDO)).toBe(TOTAL_DE_PASSOS);
  });

  it('quiz com menos de três acertos não conta, e experimento sem estrela também não', () => {
    const estado = { ...NOVO, completed: [1], quizzes: { 6: quiz(2), 12: quiz(3) }, ecolab: { separacao: 0, reciclagem: 2 } };
    expect(passosDados(estado)).toBe(3);
  });

  it('aguenta save sem os campos novos', () => {
    expect(passosDados({})).toBe(0);
    expect(() => retratoDaJornada({})).not.toThrow();
  });
});

describe('trilhas', () => {
  it('cada missão e cada experimento aparece em uma trilha só', () => {
    const textos = TRILHAS.flatMap((t) => t.itens.map((i) => i.texto));
    for (const m of MISSIONS) expect(textos.filter((t) => t.startsWith(`Missão ${m.id}:`)), `missão ${m.id}`).toHaveLength(1);
    for (const e of EXPERIMENTOS) expect(textos.filter((t) => t === `EcoLab: ${e.titulo}`), e.id).toHaveLength(1);
    expect(new Set(textos).size).toBe(textos.length);
  });

  it('jogador novo não tem nada feito, e quem fez tudo fecha as seis', () => {
    const novo = retratoDaJornada(NOVO);
    expect(novo.trilhas).toHaveLength(6);
    expect(novo.trilhas.every((t) => t.feitos === 0 && !t.completa && t.proximo)).toBe(true);
    expect(novo.trilhasCompletas).toBe(0);

    const tudo = retratoDaJornada(TUDO);
    expect(tudo.trilhas.every((t) => t.completa && t.proximo === null)).toBe(true);
    expect(tudo.trilhasCompletas).toBe(6);
  });

  it('marca só o que foi feito e aponta o primeiro que falta', () => {
    const estado = { ...NOVO, completed: [1, 2], ecolab: { separacao: 1 }, perfectMinigames: 1, pomodorosCompleted: 5 };
    const { trilhas } = retratoDaJornada(estado);
    const separar = trilhas.find((t) => t.id === 'separar');
    expect(separar.feitos).toBe(4);
    expect(separar.proximo.texto).toBe('Missão 8: Cordilheira dos Andes');
    expect(separar.proximo.onde).toBe('missoes');
    const foco = trilhas.find((t) => t.id === 'foco');
    expect(foco.itens.map((i) => i.feito)).toEqual([true, true, false, false]);
  });
});

describe('retrato', () => {
  it('os números batem com o progresso', () => {
    const estado = { ...NOVO, completed: [1, 2, 3], quizzes: { 1: quiz(5, true), 6: quiz(2) }, ecolab: { separacao: 3, reciclagem: 2 }, achievements: ['first_mission', 'missions_3'], pomodorosCompleted: 2 };
    const numeros = Object.fromEntries(retratoDaJornada(estado).numeros.map((n) => [n.id, [n.valor, n.total]]));
    expect(numeros).toEqual({
      missoes: [3, 8], quizzes: [1, 17], estrelas: [5, 27], conquistas: [2, 16], foco: [2, null]
    });
  });

  it('as lições são as da tela de resultado, só das missões e dos experimentos feitos', () => {
    expect(retratoDaJornada(NOVO).licoes).toEqual([]);
    const { licoes } = retratoDaJornada({ ...NOVO, completed: [1], ecolab: { oceanos: 2 } });
    expect(licoes.map((l) => l.origem)).toEqual(['Missão 1 · Amazônia', 'EcoLab · Da rua ao mar']);
    for (const licao of licoes) {
      expect(licao.texto.length).toBeGreaterThan(20);
      expect(licao.ods.length).toBeGreaterThan(0);
    }
    expect(retratoDaJornada(TUDO).licoes).toHaveLength(MISSIONS.length + EXPERIMENTOS.length);
  });

  it('o próximo passo segue a ordem em que o jogo abre as coisas', () => {
    const passo = (estado) => retratoDaJornada(estado).proximo.onde;
    expect(passo(NOVO)).toBe('missoes');
    expect(passo({ ...NOVO, completed: [1] })).toBe('ecolab');
    expect(passo({ ...NOVO, completed: [1], ecolab: { separacao: 1 } })).toBe('quizzes');
    const comQuiz = { ...NOVO, completed: [1], ecolab: { separacao: 1 }, quizzes: { 6: quiz(3) } };
    expect(passo({ ...comQuiz, energy: 2 })).toBe('missoes');
    expect(passo({ ...comQuiz, energy: 1 })).toBe('estudar');
    expect(passo({ ...TUDO, ecolab: { separacao: 3 } })).toBe('ecolab');
    expect(passo({ ...TUDO, quizzes: { 6: quiz(4) } })).toBe('quizzes');
    expect(passo(TUDO)).toBe('ecolab');
  });

  it('não muda o estado que recebe', () => {
    const estado = JSON.parse(JSON.stringify({ ...NOVO, completed: [1] }));
    const copia = JSON.parse(JSON.stringify(estado));
    retratoDaJornada(estado);
    expect(estado).toEqual(copia);
  });
});
