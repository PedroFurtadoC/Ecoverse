import { describe, expect, it } from 'vitest';
import {
  quizzesAprovados, parteDoJogador, montarPainel, progressoDaMeta, conquistasDaTurma, quantos, diasDesde
} from '../../src/js/modules/squad/metas.js';
import { painel, relatorio, TURMA, APELIDO_DO_JOGADOR, COLEGAS, METAS } from '../../src/js/modules/squad/demo.js';
import {
  ROTEIRO, DURACAO, relogioNovo, lerRelogio, iniciar, pausar, zerar, decorrido, acertarFim, ateAVirada, etapaNoTempo, formatarTempo
} from '../../src/js/modules/squad/aula.js';

const HOJE = new Date(2026, 10, 16, 10, 0);
const MIN = 60_000;

const membro = (apelido, missoes, quizzes, pomodoros, ultimoDia) => ({ apelido, missoes, quizzes, pomodoros, ultimoDia });

const TURMINHA = [
  membro('Tucano 08', 3, 1, 4, '2026-11-16'),
  membro('Arara 25', 2, 2, 0, '2026-11-15'),
  membro('Capivara 17', 1, 0, 1, '2026-11-01'),
  membro('Boto 55', 0, 0, 0, null),
  membro('Jabuti 21', 2, 1, 0, '2026-11-10')
];

const painelDaTurminha = (extra = {}) => montarPainel({
  turma: '6º B',
  apelido: 'Jabuti 21',
  membros: TURMINHA,
  metas: [{ tipo: 'missoes', alvo: 8 }, { tipo: 'quizzes', alvo: 10 }, { tipo: 'pomodoros', alvo: 5 }],
  hoje: HOJE,
  ...extra
});

describe('quizzes aprovados e a parte do jogador', () => {
  it('conta só quiz com 3 acertos ou mais', () => {
    expect(quizzesAprovados({ 6: { score: 3 }, 12: { score: 2 }, 14: { score: 5 }, 15: {} })).toBe(2);
    expect(quizzesAprovados(undefined)).toBe(0);
    expect(quizzesAprovados({ 6: { score: '4' } })).toBe(0);
  });

  it('a parte do jogador sai do progresso salvo', () => {
    expect(parteDoJogador({ completed: [1, 2], quizzes: { 6: { score: 4 }, 12: { score: 1 } }, pomodorosCompleted: 3 }))
      .toEqual({ missoes: 2, quizzes: 1, pomodoros: 3 });
    expect(parteDoJogador({})).toEqual({ missoes: 0, quizzes: 0, pomodoros: 0 });
  });
});

describe('painel da turma', () => {
  it('tem o formato de painel_da_turma()', () => {
    const p = painelDaTurminha();
    expect(Object.keys(p).sort()).toEqual(['apelido', 'membros', 'metas', 'minha_parte', 'participaram_na_semana', 'totais', 'turma']);
    expect(p.turma).toBe('6º B');
    expect(p.apelido).toBe('Jabuti 21');
    expect(p.membros).toBe(5);
  });

  it('soma a turma inteira', () => {
    expect(painelDaTurminha().totais).toEqual({ missoes: 8, quizzes: 4, pomodoros: 5 });
  });

  it('a própria parte é a de quem está olhando', () => {
    expect(painelDaTurminha().minha_parte).toEqual({ missoes: 2, quizzes: 1, pomodoros: 0 });
  });

  it('cada meta leva o total do seu tipo', () => {
    expect(painelDaTurminha().metas).toEqual([
      { tipo: 'missoes', alvo: 8, feito: 8 },
      { tipo: 'quizzes', alvo: 10, feito: 4 },
      { tipo: 'pomodoros', alvo: 5, feito: 5 }
    ]);
  });

  it('quem participou na semana: só os últimos 7 dias, em ordem alfabética', () => {
    expect(painelDaTurminha().participaram_na_semana).toEqual(['Arara 25', 'Jabuti 21', 'Tucano 08']);
  });

  it('a ordem alfabética entende acento', () => {
    const p = montarPainel({
      turma: 'x', apelido: 'Ema 01', hoje: HOJE,
      membros: [membro('Tatu 02', 0, 0, 0, '2026-11-16'), membro('Tamanduá 09', 0, 0, 0, '2026-11-16'), membro('Ema 01', 0, 0, 0, '2026-11-16')]
    });
    expect(p.participaram_na_semana).toEqual(['Ema 01', 'Tamanduá 09', 'Tatu 02']);
  });

  it('conta os dias pelo calendário do aparelho', () => {
    expect(diasDesde('2026-11-16', HOJE)).toBe(0);
    expect(diasDesde('2026-11-10', HOJE)).toBe(6);
    expect(diasDesde('2026-11-09', HOJE)).toBe(7);
    expect(diasDesde(null, HOJE)).toBeNull();
  });
});

describe('a regra de ouro: nada de número de colega nem de ranking', () => {
  it('dos colegas, o painel só leva somas e apelidos soltos', () => {
    const p = painelDaTurminha();
    expect(p.participaram_na_semana.every((a) => typeof a === 'string')).toBe(true);
    expect(Object.values(p.totais).every((n) => typeof n === 'number')).toBe(true);
    // Nenhum objeto de colega escapa: nenhum outro apelido aparece fora da lista da semana.
    const semLista = JSON.stringify({ ...p, participaram_na_semana: [] });
    for (const m of TURMINHA.filter((m) => m.apelido !== 'Jabuti 21')) expect(semLista).not.toContain(m.apelido);
  });

  it('a ordem não muda com a pontuação de ninguém', () => {
    const invertida = TURMINHA.map((m, i) => ({ ...m, missoes: 10 - i, quizzes: i * 3, pomodoros: (i * 7) % 5 }));
    expect(painelDaTurminha({ membros: invertida }).participaram_na_semana).toEqual(painelDaTurminha().participaram_na_semana);
    const turma = relatorio({ completed: [1, 2, 3, 4, 5, 6, 7, 8] }, HOJE).map((l) => l.apelido);
    expect(turma).toEqual([...turma].sort((a, b) => a.localeCompare(b, 'pt-BR')));
  });

  it('o painel da demonstração não carrega número de nenhum colega', () => {
    const p = painel({ completed: [1] }, HOJE);
    const semLista = JSON.stringify({ ...p, participaram_na_semana: [] });
    for (const linha of relatorio({ completed: [1] }, HOJE)) {
      if (linha.apelido !== APELIDO_DO_JOGADOR) expect(semLista).not.toContain(linha.apelido);
    }
  });
});

describe('metas e conquistas', () => {
  it('progresso vai de 0 a 1 e diz se a meta foi batida', () => {
    expect(progressoDaMeta({ alvo: 40, feito: 10 })).toEqual({ fracao: 0.25, batida: false, faltam: 30 });
    expect(progressoDaMeta({ alvo: 40, feito: 52 })).toEqual({ fracao: 1, batida: true, faltam: 0 });
    expect(progressoDaMeta({ alvo: 40, feito: 40 }).batida).toBe(true);
    expect(progressoDaMeta({ alvo: 0, feito: 3 })).toEqual({ fracao: 0, batida: false, faltam: 0 });
  });

  it('meta batida vira conquista da turma', () => {
    const conquistas = conquistasDaTurma(painelDaTurminha().metas);
    expect(conquistas.map((c) => c.tipo)).toEqual(['missoes', 'pomodoros']);
    expect(conquistas[0].titulo).toBe('Missões em equipe');
    expect(conquistas[0].descricao).toContain('8 missões');
    expect(conquistas[1].descricao).toContain('5 sessões de foco');
    expect(conquistasDaTurma([{ tipo: 'quizzes', alvo: 3, feito: 2 }])).toEqual([]);
  });

  it('singular e plural', () => {
    expect(quantos('missoes', 1)).toBe('1 missão');
    expect(quantos('quizzes', 0)).toBe('0 quizzes');
    expect(quantos('pomodoros', 1)).toBe('1 sessão de foco');
    expect(quantos('pomodoros', 3)).toBe('3 sessões de foco');
  });
});

describe('turma de demonstração', () => {
  it('é a mesma toda vez', () => {
    expect(relatorio({}, HOJE)).toEqual(relatorio({}, HOJE));
    expect(painel({}, HOJE)).toEqual(painel({}, HOJE));
  });

  it('tem o jogador e os colegas, com apelidos de bicho sem repetição', () => {
    const linhas = relatorio({}, HOJE);
    expect(linhas).toHaveLength(COLEGAS + 1);
    const apelidos = linhas.map((l) => l.apelido);
    expect(new Set(apelidos).size).toBe(apelidos.length);
    for (const a of apelidos) expect(a).toMatch(/^[A-ZÀ-Ú][a-zà-ú]+(-[a-zà-ú]+)? \d{2}$/);
    expect(apelidos).toContain(APELIDO_DO_JOGADOR);
  });

  it('tem o formato de relatorio_da_turma()', () => {
    for (const linha of relatorio({}, HOJE)) {
      expect(Object.keys(linha).sort()).toEqual(['apelido', 'missoes', 'pomodoros', 'quizzes', 'ultimo_dia']);
      if (linha.ultimo_dia !== null) expect(linha.ultimo_dia).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('a parte do jogador vem do estado', () => {
    const estado = { completed: [1, 2, 3], quizzes: { 6: { score: 4 }, 12: { score: 2 } }, pomodorosCompleted: 2 };
    const p = painel(estado, HOJE);
    expect(p.turma).toBe(TURMA);
    expect(p.apelido).toBe(APELIDO_DO_JOGADOR);
    expect(p.minha_parte).toEqual({ missoes: 3, quizzes: 1, pomodoros: 2 });
    const sem = painel({}, HOJE);
    expect(p.totais.missoes - sem.totais.missoes).toBe(3);
    expect(p.totais.quizzes - sem.totais.quizzes).toBe(1);
    expect(p.totais.pomodoros - sem.totais.pomodoros).toBe(2);
    expect(relatorio(estado, HOJE).find((l) => l.apelido === APELIDO_DO_JOGADOR)).toMatchObject({ missoes: 3, quizzes: 1, pomodoros: 2, ultimo_dia: '2026-11-16' });
  });

  it('quem ainda não jogou não aparece na semana', () => {
    expect(painel({}, HOJE).participaram_na_semana).not.toContain(APELIDO_DO_JOGADOR);
    expect(painel({ completed: [1] }, HOJE).participaram_na_semana).toContain(APELIDO_DO_JOGADOR);
  });

  it('mostra uma meta batida e duas em andamento, mesmo com o jogo inteiro feito', () => {
    expect(METAS.map((m) => m.tipo)).toEqual(['missoes', 'quizzes', 'pomodoros']);
    for (const estado of [{}, { completed: [1, 2, 3, 4, 5, 6, 7, 8], quizzes: { 6: { score: 3 } } }]) {
      const batidas = painel(estado, HOJE).metas.map((m) => progressoDaMeta(m).batida);
      expect(batidas).toEqual([true, false, false]);
    }
  });
});

describe('relógio da aula', () => {
  it('o roteiro tem sete etapas seguidas, de 0 a 50 minutos', () => {
    expect(ROTEIRO).toHaveLength(7);
    expect(ROTEIRO[0].de).toBe(0);
    expect(ROTEIRO.at(-1).ate).toBe(50);
    for (let i = 1; i < ROTEIRO.length; i++) expect(ROTEIRO[i].de).toBe(ROTEIRO[i - 1].ate);
  });

  it('conta pelo relógio do sistema, pausa e zera', () => {
    let r = iniciar(relogioNovo(), 1_000);
    expect(decorrido(r, 1_000 + 3 * MIN)).toBe(3 * MIN);
    r = pausar(r, 1_000 + 3 * MIN);
    expect(decorrido(r, 1_000 + 60 * MIN)).toBe(3 * MIN);
    r = iniciar(r, 2_000_000);
    expect(decorrido(r, 2_000_000 + MIN)).toBe(4 * MIN);
    r = zerar(r);
    expect(decorrido(r, 9_999_999)).toBe(0);
  });

  it('para sozinho nos 50 minutos', () => {
    const r = iniciar(relogioNovo(), 0);
    expect(decorrido(r, 80 * MIN)).toBe(DURACAO);
    const parado = acertarFim(r, 80 * MIN);
    expect(parado.inicio).toBeNull();
    expect(iniciar(parado, 90 * MIN)).toBe(parado);
  });

  it('diz quanto falta para virar o segundo, contando do Iniciar', () => {
    const r = iniciar(relogioNovo(), 10_400);
    expect(ateAVirada(r, 10_400)).toBe(1000);
    expect(ateAVirada(r, 10_650)).toBe(750);
    expect(ateAVirada(r, 11_399)).toBe(1);
    expect(ateAVirada(r, 11_400)).toBe(1000);
    // Depois de uma pausa, a virada segue o tempo de aula, não o do sistema.
    const retomado = iniciar(pausar(r, 10_700), 50_000);
    expect(ateAVirada(retomado, 50_000)).toBe(700);
    expect(ateAVirada(relogioNovo(), 123)).toBe(1000);
  });

  it('sabe em que etapa a aula deveria estar', () => {
    expect(etapaNoTempo(0)).toBe(0);
    expect(etapaNoTempo(4 * MIN + 59_000)).toBe(0);
    expect(etapaNoTempo(5 * MIN)).toBe(1);
    expect(etapaNoTempo(20 * MIN)).toBe(3);
    expect(etapaNoTempo(DURACAO)).toBe(6);
  });

  it('formata e lê o que estava guardado, descartando o que não serve', () => {
    expect(formatarTempo(0)).toBe('00:00');
    expect(formatarTempo(12 * MIN + 5_000)).toBe('12:05');
    expect(lerRelogio('{"inicio":5,"acumulado":1000,"marcadas":[0,2,2,9,"x"]}')).toEqual({ inicio: 5, acumulado: 1000, marcadas: [0, 2] });
    expect(lerRelogio('nada')).toEqual(relogioNovo());
    expect(lerRelogio(null)).toEqual(relogioNovo());
  });
});
