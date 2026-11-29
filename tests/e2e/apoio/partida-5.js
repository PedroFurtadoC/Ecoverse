import { cenaDoResultado } from './partidas.js';

// Jogador automático da missão 5 (Madagascar). Joga pelas teclas ou pelos
// botões da tela, lendo o que o jogo expõe na raiz: onde o mergulhador está,
// o animal preso mais perto, o perigo mais perto e o ar.

const TECLAS = { esquerda: 'ArrowLeft', direita: 'ArrowRight', nadar: 'Space' };
const DEDOS = { esquerda: 11, direita: 12, nadar: 13 };

const ponto = (texto) => (texto ? texto.split(',').map(Number) : null);

export async function lerEstado(page) {
  const d = await page.locator('.m5-jogo').evaluate((el) => ({ ...el.dataset }));
  return {
    estado: d.estado,
    livres: Number(d.livres),
    recolhidos: Number(d.recolhidos),
    ar: Number(d.ar),
    tempo: Number(d.tempo),
    soltando: Number(d.soltando),
    mergulhador: ponto(d.mergulhador),
    alvo: ponto(d.alvo),
    perigo: ponto(d.perigo),
    rede: ponto(d.rede),
  };
}

// Um evento de dedo num botão da tela. O Playwright só sabe dar toques
// rápidos (tap); segurar, dois dedos ao mesmo tempo e o cancelamento do
// sistema vão como pointer events, que é o que o jogo ouve.
export async function tocar(page, acao, tipo, { primario = true, dedo = DEDOS[acao] } = {}) {
  await page.evaluate(({ acao, tipo, dedo, primario }) => {
    const botao = document.querySelector(`.m5-botao[data-acao="${acao}"]`);
    botao?.dispatchEvent(new PointerEvent(tipo, {
      pointerId: dedo, pointerType: 'touch', isPrimary: primario, button: 0, bubbles: true, cancelable: true,
    }));
  }, { acao, tipo, dedo, primario });
}

// Segura e solta as ações. modo 'teclado' usa as setas e o Espaço; 'botoes'
// manda pointer events de toque para os botões da tela, um dedo por botão.
export function criarControle(page, modo = 'teclado') {
  const segurando = new Set();
  async function segurar(acao, sim) {
    if (sim === segurando.has(acao)) return;
    if (sim) segurando.add(acao); else segurando.delete(acao);
    if (modo === 'teclado') {
      await (sim ? page.keyboard.down(TECLAS[acao]) : page.keyboard.up(TECLAS[acao]));
    } else {
      await tocar(page, acao, sim ? 'pointerdown' : 'pointerup', { primario: segurando.size <= 1 });
    }
  }
  return {
    segurar,
    async definir({ esquerda = false, direita = false, nadar = false }) {
      await segurar('esquerda', esquerda);
      await segurar('direita', direita);
      await segurar('nadar', nadar);
    },
    async soltarTudo() {
      for (const acao of Object.keys(TECLAS)) await segurar(acao, false);
    },
  };
}

// O que fazer neste instante para soltar os animais sem se machucar: subir
// para respirar com o ar baixo, fugir do perigo que chega perto e, no resto
// do tempo, ir até o animal preso mais perto e ficar ali.
function decidirVitoria(e, memoria) {
  const [px, py] = e.mergulhador;
  if (!memoria.respirar && e.ar < 35) memoria.respirar = true;
  if (memoria.respirar && e.ar >= 97) memoria.respirar = false;

  const acao = { esquerda: false, direita: false, nadar: false };
  const perigo = e.perigo && Math.hypot(e.perigo[0] - px, e.perigo[1] - py) < 75 ? e.perigo : null;
  if (perigo) {
    if (perigo[0] > px) acao.esquerda = true; else acao.direita = true;
  }
  if (memoria.respirar) {
    acao.nadar = true;
    return acao;
  }
  if (perigo) {
    // Foge pelo lado de cima, a não ser que o perigo esteja vindo de cima.
    acao.nadar = perigo[1] >= py - 10 || py > 230;
    return acao;
  }
  if (e.alvo) {
    const [ax, ay] = e.alvo;
    const dx = ax - px;
    if (dx > 6) acao.direita = true;
    else if (dx < -6) acao.esquerda = true;
    // Viajando, fica acima dos ouriços do leito; perto do animal, desce até ele.
    const alvoY = Math.abs(dx) > 30 ? Math.min(ay, 240) : ay;
    acao.nadar = py > alvoY + 2;
  }
  return acao;
}

// estrategia:
//   'vencer'   solta os 8 animais, respirando e fugindo dos perigos;
//   'afundar'  não aperta nada e fica no fundo até o ar acabar;
//   'boiar'    fica na superfície até o tempo acabar;
//   'rede'     vai atrás da rede à deriva mais perto até as vidas acabarem.
export async function jogarMadagascar(page, estrategia, { modo = 'teclado', passoMs = 100, ate = null } = {}) {
  const controle = criarControle(page, modo);
  const memoria = { respirar: false };
  try {
    for (let passo = 0; passo < 2000; passo++) {
      if (await cenaDoResultado(page).count()) return;
      const e = await lerEstado(page);
      if (ate && ate(e)) return e;
      if (e.estado === 'jogando') {
        let acao = { esquerda: false, direita: false, nadar: false };
        if (estrategia === 'vencer') acao = decidirVitoria(e, memoria);
        else if (estrategia === 'boiar') acao.nadar = true;
        else if (estrategia === 'rede' && e.rede) {
          const [px, py] = e.mergulhador;
          const [hx, hy] = e.rede;
          // Vai pela superfície, longe das águas-vivas, e só desce em cima da rede.
          const alvoY = Math.abs(hx - px) > 60 ? 20 : hy;
          acao = { esquerda: hx < px - 4, direita: hx > px + 4, nadar: alvoY < py };
        }
        await controle.definir(acao);
      }
      await page.clock.runFor(passoMs);
    }
    throw new Error(`a partida de Madagascar não terminou (${estrategia})`);
  } finally {
    await controle.soltarTudo();
  }
}
