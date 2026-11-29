// Relógio de uma partida. Conta só o tempo em que o jogo está de fato
// rodando: na pausa ele para, e tudo o que foi agendado nele espera junto.
// Os jogos usam este relógio no lugar de setTimeout, setInterval e Date.now,
// para que pausar, trocar de aba ou sair nunca deixe um timer correndo solto.

const BATIDA_MS = 50;
// Teto do que uma batida pode avançar. Se o aparelho dormiu sem avisar a
// página, o jogo não acorda tendo "passado" minutos de uma vez.
const SALTO_MAXIMO_MS = 2000;

export function criarRelogio({
  agoraReal = () => performance.now(),
  ligarBatida = (fn, ms) => setInterval(fn, ms),
  desligarBatida = (id) => clearInterval(id)
} = {}) {
  const tarefas = new Map();
  let proximoId = 1;
  let tempo = 0;
  let rodando = true;
  let ultimoReal = agoraReal();
  let batida = null;

  function avancar() {
    if (!rodando) return;
    const real = agoraReal();
    tempo += Math.min(Math.max(real - ultimoReal, 0), SALTO_MAXIMO_MS);
    ultimoReal = real;
  }

  function bater() {
    avancar();
    const vencidas = [...tarefas.entries()]
      .filter(([, t]) => t.quando <= tempo)
      .sort((a, b) => a[1].quando - b[1].quando);
    for (const [id, tarefa] of vencidas) {
      // Uma tarefa anterior desta mesma batida pode ter cancelado esta.
      if (!tarefas.has(id)) continue;
      if (tarefa.intervalo === null) tarefas.delete(id);
      else tarefa.quando = Math.max(tarefa.quando + tarefa.intervalo, tempo);
      tarefa.fn();
    }
    ajustarBatida();
  }

  function ajustarBatida() {
    const precisa = rodando && tarefas.size > 0;
    if (precisa && batida === null) batida = ligarBatida(bater, BATIDA_MS);
    if (!precisa && batida !== null) { desligarBatida(batida); batida = null; }
  }

  function agendar(fn, ms, intervalo) {
    avancar();
    const id = proximoId++;
    tarefas.set(id, { fn, quando: tempo + Math.max(0, ms), intervalo });
    ajustarBatida();
    return id;
  }

  return {
    // Milissegundos de jogo desde que o relógio foi criado.
    agora() { avancar(); return tempo; },
    depois: (fn, ms) => agendar(fn, ms, null),
    aCada: (fn, ms) => agendar(fn, ms, Math.max(1, ms)),
    cancelar(id) { tarefas.delete(id); ajustarBatida(); },
    pausar() {
      if (!rodando) return;
      avancar();
      rodando = false;
      ajustarBatida();
    },
    retomar() {
      if (rodando) return;
      rodando = true;
      ultimoReal = agoraReal();
      ajustarBatida();
    },
    // Solta tudo o que estava agendado. Usado quando a partida é destruída.
    limpar() { tarefas.clear(); ajustarBatida(); },
    get pausado() { return !rodando; },
    get pendentes() { return tarefas.size; },
    // Para os testes: processa as tarefas vencidas sem esperar a batida.
    bater
  };
}

// Relógio que nunca pausa, para os sistemas do gamekit usados fora de uma
// partida controlada pelo shell.
export const relogioLivre = criarRelogio();
