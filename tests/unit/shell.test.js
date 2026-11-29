import { describe, expect, it, vi } from 'vitest';
import { criarCiclo, ESTADOS } from '../../src/js/modules/minigames/shell/ciclo.js';
import { criarRelogio } from '../../src/js/modules/minigames/shell/relogio.js';
import { criarCarregador, ErroDeCarregamento } from '../../src/js/modules/minigames/shell/carregador.js';

const { IDLE, LOADING, READY, STARTING, PLAYING, PAUSED, COMPLETED, ERROR, CANCELLED } = ESTADOS;

describe('ciclo de vida da partida', () => {
  const ate = (...caminho) => {
    const ciclo = criarCiclo();
    for (const estado of caminho) expect(ciclo.ir(estado), `passagem para ${estado}`).toBe(true);
    return ciclo;
  };

  it('percorre o caminho feliz até o fim', () => {
    const ciclo = ate(LOADING, READY, STARTING, PLAYING, PAUSED, PLAYING, COMPLETED);
    expect(ciclo.estado).toBe(COMPLETED);
    expect(ciclo.encerrado).toBe(true);
  });

  it('começa parado', () => {
    expect(criarCiclo().estado).toBe(IDLE);
  });

  it('não começa a jogar sem ter carregado', () => {
    const ciclo = criarCiclo();
    expect(ciclo.ir(STARTING)).toBe(false);
    expect(ciclo.ir(PLAYING)).toBe(false);
    expect(ciclo.ir(READY)).toBe(false);
    expect(ciclo.estado).toBe(IDLE);
  });

  it('não pula do carregamento direto para o jogo', () => {
    const ciclo = ate(LOADING);
    expect(ciclo.ir(PLAYING)).toBe(false);
    expect(ciclo.ir(STARTING)).toBe(false);
    expect(ciclo.estado).toBe(LOADING);
  });

  it('segundo "Jogar" é recusado', () => {
    const ciclo = ate(LOADING, READY, STARTING);
    expect(ciclo.ir(STARTING)).toBe(false);
    expect(ciclo.ir(PLAYING)).toBe(true);
    expect(ciclo.ir(STARTING)).toBe(false);
  });

  it('só pausa o que está rodando e só retoma o que está pausado', () => {
    expect(ate(LOADING, READY).ir(PAUSED)).toBe(false);
    const ciclo = ate(LOADING, READY, STARTING, PLAYING, PAUSED);
    expect(ciclo.ir(PAUSED)).toBe(false);
    expect(ciclo.ir(COMPLETED)).toBe(false);
    expect(ciclo.ir(PLAYING)).toBe(true);
  });

  it('de erro dá para tentar de novo ou desistir, nunca jogar', () => {
    const ciclo = ate(LOADING, ERROR);
    expect(ciclo.ir(READY)).toBe(false);
    expect(ciclo.ir(PLAYING)).toBe(false);
    expect(ciclo.ir(LOADING)).toBe(true);
    expect(ate(LOADING, ERROR).ir(CANCELLED)).toBe(true);
  });

  it('partida encerrada não volta', () => {
    for (const fim of [ate(LOADING, READY, STARTING, PLAYING, COMPLETED), ate(LOADING, CANCELLED)]) {
      for (const estado of Object.values(ESTADOS)) expect(fim.ir(estado), estado).toBe(false);
      expect(fim.encerrado).toBe(true);
    }
  });

  it('dá para cancelar em qualquer ponto antes do fim', () => {
    for (const caminho of [[], [LOADING], [LOADING, READY], [LOADING, READY, STARTING], [LOADING, READY, STARTING, PLAYING], [LOADING, READY, STARTING, PLAYING, PAUSED], [LOADING, ERROR]]) {
      expect(ate(...caminho).ir(CANCELLED), caminho.join(' → ')).toBe(true);
    }
  });

  it('avisa cada mudança, e só as que aconteceram', () => {
    const vistas = [];
    const ciclo = criarCiclo({ aoMudar: (novo, antigo) => vistas.push(`${antigo}→${novo}`) });
    ciclo.ir(LOADING);
    ciclo.ir(PLAYING);
    ciclo.ir(READY);
    expect(vistas).toEqual(['idle→loading', 'loading→ready']);
  });
});

describe('relógio da partida', () => {
  function relogioDeTeste() {
    let real = 0;
    const relogio = criarRelogio({ agoraReal: () => real, ligarBatida: () => 1, desligarBatida: () => {} });
    const passar = (ms) => {
      // Anda em pedaços pequenos, como as batidas de verdade.
      for (let resto = ms; resto > 0; resto -= 50) { real += Math.min(50, resto); relogio.bater(); }
    };
    return { relogio, passar };
  }

  it('conta o tempo que passa', () => {
    const { relogio, passar } = relogioDeTeste();
    passar(1200);
    expect(relogio.agora()).toBe(1200);
  });

  it('dispara o que foi agendado, na ordem', () => {
    const { relogio, passar } = relogioDeTeste();
    const ordem = [];
    relogio.depois(() => ordem.push('b'), 300);
    relogio.depois(() => ordem.push('a'), 100);
    passar(250);
    expect(ordem).toEqual(['a']);
    passar(100);
    expect(ordem).toEqual(['a', 'b']);
    expect(relogio.pendentes).toBe(0);
  });

  it('na pausa o tempo para e nada dispara', () => {
    const { relogio, passar } = relogioDeTeste();
    const fn = vi.fn();
    relogio.depois(fn, 500);
    passar(300);
    relogio.pausar();
    passar(10_000);
    expect(fn).not.toHaveBeenCalled();
    expect(relogio.agora()).toBe(300);

    relogio.retomar();
    passar(150);
    expect(fn).not.toHaveBeenCalled();
    passar(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('repete enquanto ninguém cancelar', () => {
    const { relogio, passar } = relogioDeTeste();
    const fn = vi.fn();
    const id = relogio.aCada(fn, 1000);
    passar(3500);
    expect(fn).toHaveBeenCalledTimes(3);
    relogio.cancelar(id);
    passar(3000);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('limpar solta tudo de uma vez', () => {
    const { relogio, passar } = relogioDeTeste();
    const fn = vi.fn();
    relogio.depois(fn, 100);
    relogio.aCada(fn, 100);
    relogio.limpar();
    passar(1000);
    expect(fn).not.toHaveBeenCalled();
    expect(relogio.pendentes).toBe(0);
  });

  it('uma tarefa pode cancelar outra da mesma batida', () => {
    const { relogio, passar } = relogioDeTeste();
    const segunda = vi.fn();
    let idDaSegunda = null;
    relogio.depois(() => relogio.cancelar(idDaSegunda), 100);
    idDaSegunda = relogio.depois(segunda, 100);
    passar(200);
    expect(segunda).not.toHaveBeenCalled();
  });

  it('um salto longo do aparelho não vira minutos de jogo', () => {
    let real = 0;
    const relogio = criarRelogio({ agoraReal: () => real, ligarBatida: () => 1, desligarBatida: () => {} });
    real = 600_000;
    expect(relogio.agora()).toBe(2000);
  });

  it('só mantém a batida ligada quando há algo agendado e o jogo roda', () => {
    const ligadas = new Set();
    let proxima = 1;
    const relogio = criarRelogio({
      agoraReal: () => 0,
      ligarBatida: () => { const id = proxima++; ligadas.add(id); return id; },
      desligarBatida: (id) => ligadas.delete(id)
    });
    expect(ligadas.size).toBe(0);
    const id = relogio.depois(() => {}, 100);
    expect(ligadas.size).toBe(1);
    relogio.pausar();
    expect(ligadas.size).toBe(0);
    relogio.retomar();
    expect(ligadas.size).toBe(1);
    relogio.cancelar(id);
    expect(ligadas.size).toBe(0);
  });
});

describe('carregador de recursos', () => {
  const imagem = (url) => ({ tipo: 'imagem', url });

  // Carregador de mentira: cada recurso fica pendente até o teste resolver.
  function carregadorDeTeste() {
    const pendentes = new Map();
    const pedidos = [];
    const carregador = criarCarregador({
      limiteMs: 1000,
      carregadores: {
        imagem: ({ url }) => new Promise((ok, falha) => { pedidos.push(url); pendentes.set(url, { ok, falha }); })
      }
    });
    return {
      carregador,
      pedidos,
      resolver: (url) => pendentes.get(url).ok(`img:${url}`),
      falhar: (url) => pendentes.get(url).falha(new Error('404'))
    };
  }

  it('manifesto vazio fica pronto na hora', async () => {
    const pacote = await criarCarregador({ carregadores: {} }).carregar({});
    expect(pacote.falhasOpcionais).toEqual([]);
  });

  it('o progresso só sobe quando um recurso termina, e só chega ao fim no último', async () => {
    const { carregador, resolver } = carregadorDeTeste();
    const passos = [];
    const promessa = carregador.carregar(
      { essenciais: [imagem('a'), imagem('b'), imagem('c')] },
      { aoProgredir: (feitos, total) => passos.push(`${feitos}/${total}`) }
    );
    let pronto = false;
    promessa.then(() => { pronto = true; });

    await Promise.resolve();
    expect(passos).toEqual(['0/3']);
    resolver('b');
    await vi.waitFor(() => expect(passos).toEqual(['0/3', '1/3']));
    resolver('a');
    await vi.waitFor(() => expect(passos).toEqual(['0/3', '1/3', '2/3']));
    expect(pronto).toBe(false);
    resolver('c');
    const pacote = await promessa;
    expect(passos.at(-1)).toBe('3/3');
    expect(pacote.imagem('a')).toBe('img:a');
  });

  it('essencial que falha impede o início e diz qual foi', async () => {
    const { carregador, resolver, falhar } = carregadorDeTeste();
    const promessa = carregador.carregar({ essenciais: [imagem('a'), imagem('b')] });
    await Promise.resolve();
    resolver('a');
    falhar('b');
    await expect(promessa).rejects.toBeInstanceOf(ErroDeCarregamento);
    await promessa.catch((erro) => expect(erro.falhas).toEqual([{ chave: 'imagem:b', motivo: '404' }]));
  });

  it('opcional que falha não impede: o jogo recebe a lista e segue', async () => {
    const { carregador, resolver, falhar } = carregadorDeTeste();
    const promessa = carregador.carregar({ essenciais: [imagem('a')], opcionais: [imagem('enfeite')] });
    await Promise.resolve();
    resolver('a');
    falhar('enfeite');
    const pacote = await promessa;
    expect(pacote.falhasOpcionais).toEqual([{ chave: 'imagem:enfeite', motivo: '404' }]);
    expect(pacote.imagem('enfeite')).toBeNull();
  });

  it('tentar de novo só pede o que faltou', async () => {
    const { carregador, pedidos, resolver, falhar } = carregadorDeTeste();
    const primeira = carregador.carregar({ essenciais: [imagem('a'), imagem('b')] });
    await Promise.resolve();
    resolver('a');
    falhar('b');
    await expect(primeira).rejects.toBeInstanceOf(ErroDeCarregamento);

    const segunda = carregador.carregar({ essenciais: [imagem('a'), imagem('b')] });
    await vi.waitFor(() => expect(pedidos).toEqual(['a', 'b', 'b']));
    resolver('b');
    await expect(segunda).resolves.toBeTruthy();
  });

  it('dois pedidos ao mesmo tempo baixam cada arquivo uma vez só', async () => {
    const { carregador, pedidos, resolver } = carregadorDeTeste();
    const precarga = carregador.carregar({ essenciais: [imagem('a')] });
    const abertura = carregador.carregar({ essenciais: [imagem('a')] });
    await vi.waitFor(() => expect(pedidos).toEqual(['a']));
    resolver('a');
    await Promise.all([precarga, abertura]);
    expect(pedidos).toEqual(['a']);
  });

  it('quem cancela não derruba o download de quem continua esperando', async () => {
    const { carregador, resolver } = carregadorDeTeste();
    const controle = new AbortController();
    const cancelado = carregador.carregar({ essenciais: [imagem('a')] }, { sinal: controle.signal });
    const outro = carregador.carregar({ essenciais: [imagem('a')] });
    await Promise.resolve();
    controle.abort();
    await expect(cancelado).rejects.toMatchObject({ name: 'AbortError' });
    resolver('a');
    await expect(outro).resolves.toBeTruthy();
  });

  it('cancelar interrompe na hora, mesmo com recurso pendente', async () => {
    const { carregador } = carregadorDeTeste();
    const controle = new AbortController();
    const promessa = carregador.carregar({ essenciais: [imagem('lenta')] }, { sinal: controle.signal });
    await Promise.resolve();
    controle.abort();
    await expect(promessa).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('pedido já cancelado nem começa', async () => {
    const { carregador, pedidos } = carregadorDeTeste();
    const controle = new AbortController();
    controle.abort();
    await expect(carregador.carregar({ essenciais: [imagem('a')] }, { sinal: controle.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(pedidos).toEqual([]);
  });

  it('recurso que não responde estoura o limite e conta como falha', async () => {
    vi.useFakeTimers();
    try {
      const { carregador } = carregadorDeTeste();
      const promessa = carregador.carregar({ essenciais: [imagem('muda')] });
      const esperado = expect(promessa).rejects.toBeInstanceOf(ErroDeCarregamento);
      await vi.advanceTimersByTimeAsync(1100);
      await esperado;
    } finally {
      vi.useRealTimers();
    }
  });

  it('tipo desconhecido é falha, não silêncio', async () => {
    const carregador = criarCarregador({ carregadores: {} });
    await expect(carregador.carregar({ essenciais: [{ tipo: 'holograma', url: 'x' }] })).rejects.toBeInstanceOf(ErroDeCarregamento);
  });
});
