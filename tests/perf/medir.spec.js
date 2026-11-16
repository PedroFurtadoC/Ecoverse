import fs from 'node:fs';
import path from 'node:path';
import { test, abrirSite, abrirCardDaMissao, iniciarMissao, sairDoJogo } from '../e2e/apoio/base.js';

// MEDICAO dá nome à rodada (base, fase-2...), para comparar antes e depois.
const RODADA = process.env.MEDICAO || 'base';
const SAIDA = path.resolve(import.meta.dirname, '../../interno/reforma/medicoes', RODADA);
const MISSOES = [1, 2, 3, 4, 5, 6, 7, 8];

const TELAS = [
  { nome: 'celular-retrato', viewport: { width: 375, height: 667 }, toque: true },
  { nome: 'celular-paisagem', viewport: { width: 667, height: 375 }, toque: true },
  { nome: 'tablet-retrato', viewport: { width: 768, height: 1024 }, toque: true },
  { nome: 'notebook', viewport: { width: 1366, height: 768 }, toque: false }
];

function gravar(nome, dados) {
  fs.mkdirSync(SAIDA, { recursive: true });
  fs.writeFileSync(path.join(SAIDA, nome), JSON.stringify(dados, null, 2));
}

test('peso e fluidez de cada jogo num celular com CPU 4× mais lenta', async ({ browser }) => {
  const linhas = [];
  for (const missao of MISSOES) {
    const contexto = await browser.newContext({
      viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block'
    });
    const page = await contexto.newPage();
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.route(/e2e\.supabase\.invalid/, (r) => r.abort());
    await abrirSite(page, { dev: true });

    // O jogo começa a baixar quando o card da missão abre, então a contagem
    // começa antes do card.
    const baixados = [];
    page.on('response', async (resposta) => {
      try {
        const corpo = await resposta.body();
        baixados.push({ url: new URL(resposta.url()).pathname, bytes: corpo.length });
      } catch { /* resposta sem corpo */ }
    });
    await abrirCardDaMissao(page, missao);

    const cdp = await contexto.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const inicio = Date.now();
    await iniciarMissao(page);

    const fluidez = await page.evaluate((duracao) => new Promise((pronto) => {
      const comeco = performance.now();
      let quadros = 0;
      let anterior = comeco;
      let maiorIntervalo = 0;
      let lentos = 0;
      const conta = (agora) => {
        quadros++;
        const intervalo = agora - anterior;
        if (intervalo > maiorIntervalo) maiorIntervalo = intervalo;
        if (intervalo > 50) lentos++;
        anterior = agora;
        if (agora - comeco < duracao) requestAnimationFrame(conta);
        else pronto({ fps: quadros / ((agora - comeco) / 1000), maiorIntervalo, lentos });
      };
      requestAnimationFrame(conta);
    }), 6000);

    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    // A foto do card da missão não é do jogo.
    const imagens = baixados.filter((b) => /\.(png|jpe?g|webp|avif|svg)$/.test(b.url) && !b.url.includes('/photo-'));
    linhas.push({
      missao,
      fps: Number(fluidez.fps.toFixed(1)),
      maiorIntervaloMs: Math.round(fluidez.maiorIntervalo),
      quadrosAcimaDe50ms: fluidez.lentos,
      pedidosAoAbrir: baixados.length,
      bytesAoAbrir: baixados.reduce((soma, b) => soma + b.bytes, 0),
      imagens: imagens.length,
      bytesDeImagem: imagens.reduce((soma, b) => soma + b.bytes, 0),
      medidoEmMs: Date.now() - inicio
    });
    await contexto.close();
  }
  gravar('jogos.json', linhas);
  console.table(linhas);
});

test('capturas de cada jogo em quatro telas', async ({ browser }) => {
  const pasta = path.join(SAIDA, 'capturas');
  fs.mkdirSync(pasta, { recursive: true });
  for (const tela of TELAS) {
    const contexto = await browser.newContext({
      viewport: tela.viewport, hasTouch: tela.toque, isMobile: tela.toque, deviceScaleFactor: 1, serviceWorkers: 'block'
    });
    const page = await contexto.newPage();
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.route(/e2e\.supabase\.invalid/, (r) => r.abort());
    await abrirSite(page, { dev: true });
    await page.screenshot({ path: path.join(pasta, `${tela.nome}-0-globo.png`) });
    for (const missao of MISSOES) {
      await abrirCardDaMissao(page, missao);
      if (missao === 1) await page.screenshot({ path: path.join(pasta, `${tela.nome}-0-card.png`) });
      await iniciarMissao(page);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: path.join(pasta, `${tela.nome}-${missao}.png`) });
      await sairDoJogo(page);
    }
    await contexto.close();
  }
});
