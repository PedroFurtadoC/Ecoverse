import { describe, expect, it } from 'vitest';
import { MISSIONS, QUIZ_ODS_DATA } from '../../src/js/config/data.js';
import { JOGOS } from '../../src/js/modules/minigames/shell/registro.js';
import {
  ODS_DO_BIOMA, ETAPAS, etapaDoBioma, etapasDeTodos, biomasQueAvancaram, retratoDoProgresso, missoesParaAbrirOQuiz
} from '../../src/js/modules/impacto/etapas.js';

const estado = (completed = [], quizzes = {}) => ({ completed, quizzes });
const quiz = (...ids) => Object.fromEntries(ids.map((id) => [id, { score: 3 }]));
const amazonia = MISSIONS[0];
const TODAS = [1, 2, 3, 4, 5, 6, 7, 8];

describe('etapas de um bioma', () => {
  it('são quatro, da espera ao equilíbrio', () => {
    expect(ETAPAS).toHaveLength(4);
    expect(ETAPAS.map((e) => e.nome)).toEqual(['À espera da missão', 'Resíduos retirados', 'A vida volta', 'Em equilíbrio']);
  });

  it('cada bioma avança com o quiz de um ODS que existe e que o resultado da missão já mostra', () => {
    for (const missao of MISSIONS) {
      const ods = ODS_DO_BIOMA[missao.id];
      expect(QUIZ_ODS_DATA.some((q) => q.id === ods), `ODS ${ods}`).toBe(true);
      const doJogo = JOGOS[missao.minigame].aprendizado?.ods;
      // Jogo ainda sem a lista de ODS no registro não tem o que conferir.
      if (doJogo) expect(doJogo, `missão ${missao.id}`).toContain(ods);
    }
  });

  it('começa na etapa 0, à espera da missão', () => {
    const e = etapaDoBioma(amazonia, estado());
    expect(e.nivel).toBe(0);
    expect(e.proximo.id).toBe('missao');
    expect(e.proximo.texto).toBe('Concluir a missão em Amazônia, Brasil');
  });

  it('missão concluída leva à etapa 1 e o próximo passo é o quiz', () => {
    const e = etapaDoBioma(amazonia, estado([1]));
    expect(e.nivel).toBe(1);
    expect(e.proximo.id).toBe('quiz');
    expect(e.proximo.texto).toContain('ODS 6');
    expect(e.dica).toBe('O quiz já está aberto no botão Quizzes.');
  });

  it('o quiz só conta com 3 acertos ou mais', () => {
    expect(etapaDoBioma(amazonia, estado([1], { 6: { score: 2 } })).nivel).toBe(1);
    expect(etapaDoBioma(amazonia, estado([1], { 6: { score: 3 } })).nivel).toBe(2);
    expect(etapaDoBioma(amazonia, estado([1], { 6: { score: 5, perfect: true } })).nivel).toBe(2);
  });

  it('quiz feito antes da missão fica guardado e conta quando a missão é concluída', () => {
    expect(etapaDoBioma(amazonia, estado([], quiz(6))).nivel).toBe(0);
    expect(etapaDoBioma(amazonia, estado([1], quiz(6))).nivel).toBe(2);
  });

  it('a etapa 3 só chega com as oito missões concluídas', () => {
    const sete = etapaDoBioma(amazonia, estado([1, 2, 3, 4, 5, 6, 7], quiz(6)));
    expect(sete.nivel).toBe(2);
    expect(sete.proximo.id).toBe('todas');
    expect(sete.dica).toBe('Falta 1 missão.');
    const oito = etapaDoBioma(amazonia, estado(TODAS, quiz(6)));
    expect(oito.nivel).toBe(3);
    expect(oito.proximo).toBeNull();
  });

  it('as oito missões sem o quiz param na etapa 1', () => {
    expect(etapaDoBioma(amazonia, estado(TODAS)).nivel).toBe(1);
  });

  it('avisa quantas missões faltam para o quiz do bioma abrir', () => {
    const madagascar = MISSIONS[4];
    expect(missoesParaAbrirOQuiz(14)).toBe(5);
    // Madagascar é a missão 5: ao concluí-la o quiz do ODS 14 já abre.
    expect(etapaDoBioma(madagascar, estado([1, 2, 3, 4, 5])).dica).toBe('O quiz já está aberto no botão Quizzes.');
    const congo = MISSIONS[1];
    expect(missoesParaAbrirOQuiz(12)).toBe(3);
    expect(etapaDoBioma(congo, estado([1, 2])).dica).toBe('Esse quiz abre com 3 missões concluídas. Falta 1.');
  });

  it('todo bioma consegue chegar à etapa 3', () => {
    const tudo = estado(TODAS, quiz(...new Set(Object.values(ODS_DO_BIOMA))));
    expect(etapasDeTodos(tudo).map((b) => b.nivel)).toEqual([3, 3, 3, 3, 3, 3, 3, 3]);
  });

  it('aceita um save sem a lista de quizzes', () => {
    expect(etapaDoBioma(amazonia, { completed: [1] }).nivel).toBe(1);
    expect(etapaDoBioma(amazonia, {}).nivel).toBe(0);
  });
});

describe('avanço entre dois retratos', () => {
  it('missão concluída faz só o bioma dela avançar', () => {
    const avancos = biomasQueAvancaram(estado([1]), estado([1, 2]));
    expect(avancos.map((b) => [b.missao.id, b.de, b.para])).toEqual([[2, 0, 1]]);
  });

  it('um quiz pode fazer mais de um bioma avançar', () => {
    const avancos = biomasQueAvancaram(estado([1, 2, 3]), estado([1, 2, 3], quiz(6)));
    expect(avancos.map((b) => b.missao.id)).toEqual([1, 3]);
    expect(avancos.every((b) => b.para === 2)).toBe(true);
  });

  it('a oitava missão leva ao equilíbrio os biomas que já tinham o quiz', () => {
    const antes = estado([1, 2, 3, 4, 5, 6, 7], quiz(6, 12));
    const depois = estado(TODAS, quiz(6, 12));
    const emEquilibrio = biomasQueAvancaram(antes, depois).filter((b) => b.para === 3).map((b) => b.missao.id);
    expect(emEquilibrio).toEqual([1, 2, 3]);
  });

  it('nada mudou, nada avança', () => {
    expect(biomasQueAvancaram(estado([1]), estado([1]))).toEqual([]);
  });

  it('o retrato é uma cópia: mudar o estado depois não o altera', () => {
    const vivo = estado([1], { 6: { score: 3 } });
    const retrato = retratoDoProgresso(vivo);
    vivo.completed.push(2);
    vivo.quizzes[6].score = 5;
    expect(retrato).toEqual({ completed: [1], quizzes: { 6: { score: 3 } } });
  });
});
