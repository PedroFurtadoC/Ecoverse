// Ciclo de vida de uma partida de minigame. Todo jogo passa pelos mesmos
// estados, e só as passagens listadas aqui são aceitas:
//
//   idle → loading → ready → starting → playing ⇄ paused → completed
//
// Erro e cancelamento podem acontecer no caminho. De `error` dá para tentar
// carregar de novo; `completed` e `cancelled` encerram a partida de vez.

export const ESTADOS = Object.freeze({
  IDLE: 'idle',
  LOADING: 'loading',
  READY: 'ready',
  STARTING: 'starting',
  PLAYING: 'playing',
  PAUSED: 'paused',
  COMPLETED: 'completed',
  ERROR: 'error',
  CANCELLED: 'cancelled'
});

const PASSAGENS = Object.freeze({
  idle:      ['loading', 'cancelled'],
  loading:   ['ready', 'error', 'cancelled'],
  ready:     ['starting', 'cancelled'],
  starting:  ['playing', 'error', 'cancelled'],
  playing:   ['paused', 'completed', 'error', 'cancelled'],
  paused:    ['playing', 'cancelled'],
  error:     ['loading', 'cancelled'],
  completed: [],
  cancelled: []
});

export function criarCiclo({ aoMudar } = {}) {
  let estado = ESTADOS.IDLE;

  const pode = (proximo) => PASSAGENS[estado].includes(proximo);

  // Devolve false e não muda nada quando a passagem não existe. Quem chama
  // decide o que fazer; clique duplo em "Jogar", por exemplo, só é ignorado.
  function ir(proximo) {
    if (!pode(proximo)) return false;
    const anterior = estado;
    estado = proximo;
    aoMudar?.(estado, anterior);
    return true;
  }

  return {
    get estado() { return estado; },
    get encerrado() { return estado === ESTADOS.COMPLETED || estado === ESTADOS.CANCELLED; },
    em: (...estados) => estados.includes(estado),
    pode,
    ir
  };
}
