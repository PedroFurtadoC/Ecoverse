// O roteiro da aula de 50 minutos (docs/ecosquad-proposta.md) e as contas do
// relógio. O relógio guarda quando começou e quanto já tinha andado, e não
// quantos tiques passaram: assim continua certo com a aba escondida, quando
// o navegador segura os timers.

export const DURACAO = 50 * 60 * 1000;
export const CHAVE_DA_AULA = 'ecoverse_squad_aula';

export const ROTEIRO = [
  { de: 0, ate: 5, texto: 'O professor apresenta o tema e a turma abre o site. Ninguém precisa de conta.', onde: 'Globo' },
  { de: 5, ate: 12, texto: 'Missão 1, na Amazônia. No fim, ler juntos o que o resultado ensina.', onde: 'Missão 1' },
  { de: 12, ate: 18, texto: 'Quiz do ODS 6. Quem acerta 3 ou mais vê o bioma da Amazônia mudar.', onde: 'Quizzes e Biomas' },
  { de: 18, ate: 30, texto: 'EcoLab: experimentos 1, 2 e 3 (separar, caminho da garrafa, reutilizar).', onde: 'EcoLab' },
  { de: 30, ate: 38, texto: 'Missão 2, no Congo, sobre resíduos eletrônicos.', onde: 'Missão 2' },
  { de: 38, ate: 48, texto: 'Roda de conversa: o que cada um errou e para onde aquele resíduo ia de verdade.', onde: 'Tela de resultado' },
  { de: 48, ate: 50, texto: 'Combinado para casa: uma sessão de foco de 25 minutos estudando rende a energia da missão 3.', onde: 'Estudar' }
];

export function relogioNovo() {
  return { inicio: null, acumulado: 0, marcadas: [] };
}

// Lê o que estiver guardado e descarta o que não tiver o formato esperado.
export function lerRelogio(texto) {
  try {
    const salvo = JSON.parse(texto);
    if (!salvo || typeof salvo !== 'object') return relogioNovo();
    const marcadas = Array.isArray(salvo.marcadas)
      ? [...new Set(salvo.marcadas.filter((i) => Number.isInteger(i) && i >= 0 && i < ROTEIRO.length))]
      : [];
    return {
      inicio: Number.isFinite(salvo.inicio) ? salvo.inicio : null,
      acumulado: Number.isFinite(salvo.acumulado) ? Math.min(DURACAO, Math.max(0, salvo.acumulado)) : 0,
      marcadas
    };
  } catch (e) {
    return relogioNovo();
  }
}

export function rodando(relogio) {
  return relogio.inicio !== null;
}

export function decorrido(relogio, agora) {
  const total = relogio.acumulado + (rodando(relogio) ? Math.max(0, agora - relogio.inicio) : 0);
  return Math.min(DURACAO, total);
}

export function iniciar(relogio, agora) {
  if (rodando(relogio) || decorrido(relogio, agora) >= DURACAO) return relogio;
  return { ...relogio, inicio: agora };
}

export function pausar(relogio, agora) {
  if (!rodando(relogio)) return relogio;
  return { ...relogio, inicio: null, acumulado: decorrido(relogio, agora) };
}

export function zerar(relogio) {
  return { ...relogio, inicio: null, acumulado: 0 };
}

// Chegou aos 50 minutos: o relógio para sozinho.
export function acertarFim(relogio, agora) {
  if (rodando(relogio) && decorrido(relogio, agora) >= DURACAO) return { ...relogio, inicio: null, acumulado: DURACAO };
  return relogio;
}

// Quanto falta para o relógio da aula virar o segundo. Quem redesenha acorda
// nessa hora: um intervalo fixo de 1 s ficaria fora de fase com o Iniciar e
// mostraria o segundo anterior.
export function ateAVirada(relogio, agora) {
  if (!rodando(relogio)) return 1000;
  return 1000 - (decorrido(relogio, agora) % 1000);
}

export function etapaNoTempo(ms) {
  const minuto = ms / 60000;
  const i = ROTEIRO.findIndex((etapa) => minuto < etapa.ate);
  return i === -1 ? ROTEIRO.length - 1 : i;
}

export function formatarTempo(ms) {
  const segundos = Math.floor(ms / 1000);
  return `${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`;
}

export function faixaDaEtapa({ de, ate }) {
  return `${de} a ${ate} min`;
}
