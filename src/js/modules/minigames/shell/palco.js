// A parte visível do shell dos minigames: a barra do topo, a área onde o
// jogo é montado e as cenas que aparecem por cima dela (carregando, pronto
// para jogar, pausa, resultado e erro). Não conhece regra de jogo nem estado
// da partida: só desenha o que o orquestrador pede e avisa quando um botão é
// acionado.

import { QUIZ_ODS_DATA } from '../../../config/data.js';
import { criarDemo } from './demo.js';

let dom = null;
let aoApertarTab = null;
let pararDeOlharOrientacao = null;
let entrouEmTelaCheia = false;

const DE_PE = '(orientation: portrait)';
const TOQUE = '(pointer: coarse)';

function pegarDom() {
  if (dom) return dom;
  dom = {
    container: document.getElementById('minigame-container'),
    titulo:    document.getElementById('mg-title'),
    area:      document.getElementById('mg-grid'),
    cena:      document.getElementById('mg-cena'),
    sair:      document.getElementById('mg-exit-btn'),
    pausa:     document.getElementById('mg-pause-btn'),
    telaCheia: document.getElementById('mg-fullscreen-btn')
  };
  return dom;
}

function criar(tag, { classe, texto, ...atributos } = {}, filhos = []) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  for (const [nome, valor] of Object.entries(atributos)) no.setAttribute(nome, valor);
  no.append(...filhos.filter(Boolean));
  return no;
}

function botao(rotulo, classe, aoClicar) {
  const b = criar('button', { classe: `mg-botao ${classe}`, texto: rotulo, type: 'button' });
  b.addEventListener('click', aoClicar);
  return b;
}

// Troca a cena inteira. O foco vai para o primeiro botão, e o Tab fica
// dentro dela enquanto ela estiver na tela.
function mostrarCena(nome, filhos, { focar = true } = {}) {
  const d = pegarDom();
  pararDeOlharOrientacao?.();
  pararDeOlharOrientacao = null;
  const cartao = criar('div', { classe: `mg-cena__cartao mg-cena__cartao--${nome}` }, filhos);
  d.cena.replaceChildren(cartao);
  d.cena.dataset.cena = nome;
  d.cena.hidden = false;
  d.cena.scrollTop = 0;
  d.area.inert = true;
  if (focar) cartao.querySelector('button')?.focus({ preventScroll: true });
}

export function esconderCena() {
  const d = pegarDom();
  pararDeOlharOrientacao?.();
  pararDeOlharOrientacao = null;
  d.cena.hidden = true;
  d.cena.replaceChildren();
  delete d.cena.dataset.cena;
  delete d.cena.dataset.resultado;
  d.area.inert = false;
}

function cabecalho(jogo) {
  return criar('p', { classe: 'mg-cena__missao', texto: jogo.titulo });
}

export function abrir(jogo, { aoSair, aoPausar }) {
  const d = pegarDom();
  d.titulo.textContent = jogo.titulo;
  d.area.replaceChildren();
  // Jogo que já se ajusta à tela ocupa o palco inteiro; os outros ficam na
  // coluna estreita de antes até serem reformados.
  d.area.className = jogo.palcoCheio ? 'mg-grid mg-grid--cheio' : 'mg-grid';
  d.area.style.display = 'block';
  d.pausa.hidden = true;
  d.sair.onclick = aoSair;
  d.pausa.onclick = aoPausar;
  d.telaCheia.hidden = !document.fullscreenEnabled;
  d.telaCheia.onclick = alternarTelaCheia;
  d.container.classList.add('active');

  aoApertarTab = (e) => {
    if (e.key !== 'Tab' || d.cena.hidden) return;
    const focaveis = [...d.container.querySelectorAll('.mg-barra button:not([hidden]), .mg-cena button')];
    if (!focaveis.length) return;
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    const dentro = focaveis.includes(document.activeElement);
    if (e.shiftKey && (!dentro || document.activeElement === primeiro)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && (!dentro || document.activeElement === ultimo)) { e.preventDefault(); primeiro.focus(); }
  };
  document.addEventListener('keydown', aoApertarTab);
}

export function fechar() {
  const d = pegarDom();
  esconderCena();
  sairDaTelaCheia();
  d.container.classList.remove('active');
  d.area.replaceChildren();
  d.area.className = 'mg-grid';
  d.pausa.hidden = true;
  d.sair.onclick = null;
  d.pausa.onclick = null;
  d.telaCheia.onclick = null;
  if (aoApertarTab) document.removeEventListener('keydown', aoApertarTab);
  aoApertarTab = null;
}

export function area() {
  return pegarDom().area;
}

export function limparArea() {
  pegarDom().area.replaceChildren();
}

/* ── Tela cheia e orientação ─────────────────────────────────────────────── */

// Só funciona a partir de um gesto do jogador, e nem todo aparelho tem (o
// iPhone não tem). Por isso nada depende dela: quando falha, o jogo segue no
// tamanho da janela.
async function entrarEmTelaCheia(orientacao) {
  const d = pegarDom();
  if (document.fullscreenElement || !d.container.requestFullscreen) return;
  try {
    await d.container.requestFullscreen({ navigationUI: 'hide' });
    entrouEmTelaCheia = true;
    if (orientacao === 'paisagem') await screen.orientation?.lock?.('landscape');
  } catch (erro) { /* sem tela cheia ou sem trava de orientação: segue na janela */ }
}

function sairDaTelaCheia() {
  if (!entrouEmTelaCheia) return;
  entrouEmTelaCheia = false;
  try { screen.orientation?.unlock?.(); } catch (erro) { /* nada travado */ }
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

function alternarTelaCheia() {
  if (document.fullscreenElement) {
    entrouEmTelaCheia = true;
    sairDaTelaCheia();
  } else {
    entrarEmTelaCheia(null);
  }
}

// No celular e no tablet, apertar "Jogar" também leva o jogo para a tela
// cheia. No computador a pessoa escolhe pelo botão da barra.
export function prepararTelaParaJogar(jogo) {
  if (window.matchMedia(TOQUE).matches) entrarEmTelaCheia(jogo.orientacao);
}

/* ── Cenas ───────────────────────────────────────────────────────────────── */

export function mostrarCarregando(jogo) {
  const barra = criar('div', {
    classe: 'mg-progresso',
    role: 'progressbar',
    'aria-label': `Carregando ${jogo.titulo}`,
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    'aria-valuenow': '0'
  }, [criar('div', { classe: 'mg-progresso__barra' })]);
  const mensagem = criar('p', { classe: 'mg-cena__mensagem', texto: jogo.carregando[0], 'aria-live': 'polite' });
  const numero = criar('p', { classe: 'mg-cena__numero', texto: '0%', 'aria-hidden': 'true' });

  mostrarCena('carregando', [
    cabecalho(jogo),
    criar('h3', { classe: 'mg-cena__titulo', texto: 'Preparando a missão' }),
    barra,
    numero,
    mensagem
  ], { focar: false });

  return {
    // fracao vai de 0 a 1 e só sobe quando um recurso termina de carregar.
    progredir(fracao) {
      const pct = Math.round(Math.min(Math.max(fracao, 0), 1) * 100);
      barra.setAttribute('aria-valuenow', String(pct));
      barra.firstElementChild.style.transform = `scaleX(${pct / 100})`;
      numero.textContent = `${pct}%`;
      const passo = Math.min(jogo.carregando.length - 1, Math.floor((pct / 100) * jogo.carregando.length));
      if (mensagem.textContent !== jogo.carregando[passo]) mensagem.textContent = jogo.carregando[passo];
    }
  };
}

// Texto ou demonstração que o registro traz em dois sabores, { toque, teclado }.
// Criança no celular não precisa ler sobre teclas, e vice-versa.
function paraEsteAparelho(valor) {
  const emDois = valor && typeof valor === 'object' && ('toque' in valor || 'teclado' in valor);
  if (!emDois) return valor;
  return window.matchMedia(TOQUE).matches ? valor.toque : valor.teclado;
}

// Abertura do jogo: o objetivo em uma frase, o gesto mostrado numa animação
// curta e o botão. Não tem duração: quem já entendeu aperta "Jogar" na hora.
export function mostrarPronto(jogo, { aoJogar }) {
  const jogar = botao('Jogar', 'mg-botao--principal', aoJogar);
  jogar.id = 'mg-jogar';

  // Jogo que fica melhor deitado convida a girar o aparelho, mas nunca
  // obriga: o botão continua lá, e o jogo funciona de pé.
  const girar = criar('div', { classe: 'mg-girar', hidden: '' }, [
    criar('span', { classe: 'mg-girar__aparelho', 'aria-hidden': 'true' }),
    criar('p', { classe: 'mg-girar__texto', texto: 'Este jogo fica melhor com o aparelho deitado.' })
  ]);

  mostrarCena('pronto', [
    cabecalho(jogo),
    criar('h3', { classe: 'mg-cena__titulo', texto: jogo.objetivo }),
    criarDemo(paraEsteAparelho(jogo.demo)),
    criar('p', { classe: 'mg-cena__mensagem', texto: paraEsteAparelho(jogo.comoJogar) }),
    girar,
    jogar
  ]);

  if (jogo.orientacao === 'paisagem') {
    const dePe = window.matchMedia(DE_PE);
    const toque = window.matchMedia(TOQUE);
    const atualizar = () => {
      const convidar = dePe.matches && toque.matches;
      girar.hidden = !convidar;
      jogar.textContent = convidar ? 'Jogar assim mesmo' : 'Jogar';
    };
    atualizar();
    dePe.addEventListener('change', atualizar);
    pararDeOlharOrientacao = () => dePe.removeEventListener('change', atualizar);
  }
}

export function mostrarPausa({ aoContinuar, aoSair }) {
  const continuar = botao('Continuar', 'mg-botao--principal', aoContinuar);
  continuar.id = 'mg-continuar';
  const sair = botao('Sair do jogo', 'mg-botao--secundario', aoSair);
  sair.id = 'mg-sair-da-partida';
  mostrarCena('pausa', [
    criar('h3', { classe: 'mg-cena__titulo', texto: 'Jogo pausado' }),
    criar('p', { classe: 'mg-cena__mensagem', texto: 'Se sair agora, esta partida não conta.' }),
    criar('div', { classe: 'mg-cena__botoes' }, [continuar, sair])
  ]);
}

export function mostrarErro(jogo, { aoTentar, aoSair }) {
  const tentar = botao('Tentar de novo', 'mg-botao--principal', aoTentar);
  tentar.id = 'mg-tentar-de-novo';
  const sair = botao('Voltar ao globo', 'mg-botao--secundario', aoSair);
  mostrarCena('erro', [
    cabecalho(jogo),
    criar('h3', { classe: 'mg-cena__titulo', texto: 'Não deu para carregar o jogo', role: 'alert' }),
    criar('p', { classe: 'mg-cena__mensagem', texto: 'Confira a internet e tente de novo.' }),
    criar('div', { classe: 'mg-cena__botoes' }, [tentar, sair])
  ]);
}

// Fim de partida, igual em todos os jogos: o que aconteceu, os números da
// partida e o que fica de aprendizado (o problema, a saída e a consequência
// das escolhas de quem jogou).
//
// resultado: { venceu, perfeito, titulo, numeros: [[rotulo, valor]], consequencia, recorde }
export function mostrarResultado(jogo, resultado, { aoRepetir, aoContinuar }) {
  const { venceu, perfeito = false, numeros = [], consequencia = '', recorde = false } = resultado;
  const selo = perfeito ? 'Partida perfeita' : venceu ? 'Missão cumprida' : 'Ainda não foi dessa vez';
  const titulo = resultado.titulo ?? (venceu ? 'Você conseguiu!' : 'Quase lá.');

  const lista = criar('dl', { classe: 'mg-resultado__numeros' }, numeros.map(([rotulo, valor]) =>
    criar('div', { classe: 'mg-resultado__numero' }, [
      criar('dt', { texto: rotulo }),
      criar('dd', { texto: String(valor) })
    ])));

  const aprendizado = jogo.aprendizado && criar('section', { classe: 'mg-resultado__aprendizado' }, [
    criar('h4', { texto: 'O que fica desta missão' }),
    criar('p', {}, [criar('strong', { texto: 'O problema: ' }), jogo.aprendizado.problema]),
    criar('p', {}, [criar('strong', { texto: 'A saída: ' }), jogo.aprendizado.saida]),
    consequencia && criar('p', {}, [criar('strong', { texto: 'Na sua partida: ' }), consequencia]),
    jogo.aprendizado.ods?.length && criar('p', { classe: 'mg-resultado__ods' }, jogo.aprendizado.ods.map((id) =>
      criar('span', { classe: 'mg-resultado__ods-item', texto: `ODS ${id} · ${QUIZ_ODS_DATA.find((o) => o.id === id)?.title ?? ''}` })))
  ]);

  // Quem venceu segue em frente; quem perdeu tem a nova tentativa em destaque.
  const continuar = botao(venceu ? 'Continuar' : 'Voltar ao globo', venceu ? 'mg-botao--principal' : 'mg-botao--secundario', aoContinuar);
  continuar.id = 'mg-resultado-continuar';
  const repetir = botao(venceu ? 'Jogar de novo' : 'Tentar de novo', venceu ? 'mg-botao--secundario' : 'mg-botao--principal', aoRepetir);
  repetir.id = 'mg-resultado-repetir';

  mostrarCena('resultado', [
    criar('p', { classe: `mg-resultado__selo mg-resultado__selo--${venceu ? 'vitoria' : 'derrota'}`, texto: selo }),
    criar('h3', { classe: 'mg-cena__titulo', texto: titulo, role: 'status' }),
    recorde && criar('p', { classe: 'mg-resultado__recorde', texto: 'Novo recorde!' }),
    numeros.length ? lista : null,
    aprendizado,
    criar('div', { classe: 'mg-cena__botoes' }, venceu ? [continuar, repetir] : [repetir, continuar])
  ]);
  pegarDom().cena.dataset.resultado = venceu ? 'vitoria' : 'derrota';
}

export function mostrarBotaoDePausa(visivel) {
  pegarDom().pausa.hidden = !visivel;
}

export function cenaAtual() {
  return pegarDom().cena.dataset.cena ?? null;
}
