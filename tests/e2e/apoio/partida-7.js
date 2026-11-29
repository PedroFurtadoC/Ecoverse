// Jogador automático da missão 7 (Grande Barreira de Coral). Lê os itens que
// estão passando pelo recife (cada um é um botão com data-tipo e data-id) e
// recolhe o plástico com o mouse, clicando no centro do botão, ou pelo
// teclado: as setas levam o foco ao item e o Enter recolhe. Nunca chama
// função interna do jogo.
//
// Com o relógio simulado parado, nada anda entre ler a tela e clicar.

export const raizDoRecife = (page) => page.locator('.m7-jogo');

// Tudo o que o jogador precisa saber num passo, numa leitura só.
export function lerRecife(page) {
  return page.evaluate(() => {
    const raiz = document.querySelector('.m7-jogo');
    const itens = [...document.querySelectorAll('.m7-item[data-estado="nadando"]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.id, tipo: el.dataset.tipo, item: el.dataset.item, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    return {
      estado: raiz?.dataset.estado ?? null,
      foco: raiz?.dataset.foco ?? '',
      resultado: document.getElementById('mg-cena')?.dataset.cena === 'resultado',
      itens
    };
  });
}

export async function itensNoRecife(page) {
  return (await lerRecife(page)).itens;
}

// Recolhe pelo teclado: seta até o foco cair num plástico, e Enter.
async function recolherPeloTeclado(page, pular) {
  for (let tentativa = 0; tentativa < 16; tentativa++) {
    const { estado, itens } = await lerRecife(page);
    if (estado !== 'jogando') return;
    if (!itens.some((i) => i.tipo === 'plastico' && !pular.has(i.id))) return;
    await page.keyboard.press('ArrowRight');
    const { foco } = await lerRecife(page);
    const item = itens.find((i) => i.id === foco);
    if (item?.tipo === 'plastico' && !pular.has(item.id)) await page.keyboard.press('Enter');
  }
}

// estrategia:
//   'recolher'  recolhe todo o plástico e deixa os peixes passarem
//   'esperar'   não faz nada
//   'peixes'    toca só nos peixes
// deixarPassar: quantas das primeiras peças de plástico o jogador ignora.
// modo: 'clique' ou 'teclado'.
export async function jogarRecife(page, estrategia, { modo = 'clique', deixarPassar = 0, passoMs = 900 } = {}) {
  const pular = new Set();
  for (let passo = 0; passo < 260; passo++) {
    const tela = await lerRecife(page);
    if (tela.resultado) return;
    if (estrategia !== 'esperar' && tela.estado === 'jogando') {
      for (const item of tela.itens) {
        if (item.tipo === 'plastico' && pular.size < deixarPassar && !pular.has(item.id)) pular.add(item.id);
      }
      if (estrategia === 'recolher' && modo === 'teclado') {
        await recolherPeloTeclado(page, pular);
      } else {
        const alvo = estrategia === 'peixes' ? 'peixe' : 'plastico';
        const alvos = tela.itens.filter((i) => i.tipo === alvo && !pular.has(i.id));
        for (const [n, item] of alvos.entries()) {
          // Tocar em peixe pode encerrar a partida, e aí o clique seguinte
          // cairia na tela de resultado.
          if (alvo === 'peixe' && n > 0 && (await lerRecife(page)).estado !== 'jogando') break;
          await page.mouse.click(item.x, item.y);
        }
      }
    }
    await page.clock.runFor(passoMs);
  }
  throw new Error('a partida do recife não terminou');
}
