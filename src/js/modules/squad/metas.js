// EcoSquad: as contas do painel da turma, sem DOM. O formato do que sai daqui
// é o mesmo de painel_da_turma() em supabase/migracoes/ecosquad/01-turmas.sql,
// para a troca pela fonte de verdade ser só trocar a fonte.

export const TIPOS = ['missoes', 'quizzes', 'pomodoros'];

export const NOMES = {
  missoes: { titulo: 'Missões concluídas', um: 'missão', varios: 'missões' },
  quizzes: { titulo: 'Quizzes aprovados', um: 'quiz', varios: 'quizzes' },
  pomodoros: { titulo: 'Sessões de foco', um: 'sessão de foco', varios: 'sessões de foco' }
};

const CONQUISTAS = {
  missoes: {
    titulo: 'Missões em equipe',
    descricao: (alvo) => `A turma concluiu ${alvo} missões, somando o que cada um jogou.`
  },
  quizzes: {
    titulo: 'Turma que sabe',
    descricao: (alvo) => `A turma passou em ${alvo} quizzes, com 3 acertos ou mais em cada um.`
  },
  pomodoros: {
    titulo: 'Foco coletivo',
    descricao: (alvo) => `A turma completou ${alvo} sessões de foco de 25 minutos.`
  }
};

const DIA = 24 * 60 * 60 * 1000;

export function quantos(tipo, n) {
  const nome = NOMES[tipo];
  return `${n} ${n === 1 ? nome.um : nome.varios}`;
}

export function quizzesAprovados(quizzes) {
  if (!quizzes || typeof quizzes !== 'object') return 0;
  return Object.values(quizzes).filter((q) => typeof q?.score === 'number' && q.score >= 3).length;
}

export function parteDoJogador(estado = {}) {
  return {
    missoes: Array.isArray(estado.completed) ? estado.completed.length : 0,
    quizzes: quizzesAprovados(estado.quizzes),
    pomodoros: Number(estado.pomodorosCompleted) || 0
  };
}

export function ordemAlfabetica(a, b) {
  return a.localeCompare(b, 'pt-BR');
}

// Data no formato do banco (date), no fuso do aparelho.
export function dataDoDia(data) {
  const d = new Date(data);
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
}

export function diasDesde(ultimoDia, hoje = new Date()) {
  if (!ultimoDia) return null;
  const [a, m, d] = ultimoDia.split('-').map(Number);
  const inicioDeHoje = new Date(hoje);
  inicioDeHoje.setHours(0, 0, 0, 0);
  return Math.round((inicioDeHoje - new Date(a, m - 1, d)) / DIA);
}

function participouNaSemana(membro, hoje) {
  const dias = diasDesde(membro.ultimoDia, hoje);
  return dias !== null && dias >= 0 && dias < 7;
}

// O painel que o aluno vê. Dos colegas só saem a soma e os apelidos de quem
// jogou na semana; o único número individual é o de quem está olhando.
export function montarPainel({ turma, apelido, membros, metas = [], hoje = new Date() }) {
  const totais = { missoes: 0, quizzes: 0, pomodoros: 0 };
  for (const m of membros) for (const tipo of TIPOS) totais[tipo] += Number(m[tipo]) || 0;

  const eu = membros.find((m) => m.apelido === apelido);

  return {
    turma,
    apelido,
    membros: membros.length,
    totais,
    minha_parte: eu ? { missoes: eu.missoes, quizzes: eu.quizzes, pomodoros: eu.pomodoros } : null,
    metas: metas
      .filter((g) => TIPOS.includes(g.tipo))
      .map((g) => ({ tipo: g.tipo, alvo: g.alvo, feito: totais[g.tipo] })),
    participaram_na_semana: membros
      .filter((m) => participouNaSemana(m, hoje))
      .map((m) => m.apelido)
      .sort(ordemAlfabetica)
  };
}

export function progressoDaMeta({ alvo, feito }) {
  const fracao = alvo > 0 ? Math.min(1, Math.max(0, feito / alvo)) : 0;
  return { fracao, batida: alvo > 0 && feito >= alvo, faltam: Math.max(0, alvo - feito) };
}

export function conquistasDaTurma(metas) {
  return metas
    .filter((meta) => progressoDaMeta(meta).batida)
    .map(({ tipo, alvo }) => ({
      tipo,
      titulo: CONQUISTAS[tipo].titulo,
      descricao: CONQUISTAS[tipo].descricao(alvo)
    }));
}
