// A parte visível do shell dos minigames: a barra do topo, a área onde o
// jogo é montado e as cenas que aparecem por cima dela (carregando, pronto
// para jogar, pausa e erro). Não conhece regra de jogo nem estado da partida:
// só desenha o que o orquestrador pede e avisa quando um botão é acionado.

let dom = null;
let aoApertarTab = null;

function pegarDom() {
  if (dom) return dom;
  dom = {
    container: document.getElementById('minigame-container'),
    titulo:    document.getElementById('mg-title'),
    area:      document.getElementById('mg-grid'),
    cena:      document.getElementById('mg-cena'),
    sair:      document.getElementById('mg-exit-btn'),
    pausa:     document.getElementById('mg-pause-btn')
  };
  return dom;
}

function criar(tag, { classe, texto, ...atributos } = {}, filhos = []) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  for (const [nome, valor] of Object.entries(atributos)) no.setAttribute(nome, valor);
  no.append(...filhos);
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
  const cartao = criar('div', { classe: `mg-cena__cartao mg-cena__cartao--${nome}` }, filhos);
  d.cena.replaceChildren(cartao);
  d.cena.dataset.cena = nome;
  d.cena.hidden = false;
  d.area.inert = true;
  if (focar) cartao.querySelector('button')?.focus({ preventScroll: true });
}

export function esconderCena() {
  const d = pegarDom();
  d.cena.hidden = true;
  d.cena.replaceChildren();
  delete d.cena.dataset.cena;
  d.area.inert = false;
}

function cabecalho(jogo) {
  return criar('p', { classe: 'mg-cena__missao', texto: jogo.titulo });
}

export function abrir(jogo, { aoSair, aoPausar }) {
  const d = pegarDom();
  d.titulo.textContent = jogo.titulo;
  d.area.replaceChildren();
  d.area.className = 'mg-grid';
  d.area.style.display = 'block';
  d.pausa.hidden = true;
  d.sair.onclick = aoSair;
  d.pausa.onclick = aoPausar;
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
  d.container.classList.remove('active');
  d.area.replaceChildren();
  d.pausa.hidden = true;
  d.sair.onclick = null;
  d.pausa.onclick = null;
  if (aoApertarTab) document.removeEventListener('keydown', aoApertarTab);
  aoApertarTab = null;
}

export function area() {
  return pegarDom().area;
}

export function limparArea() {
  const d = pegarDom();
  d.area.replaceChildren();
  d.area.className = 'mg-grid';
}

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

export function mostrarPronto(jogo, { aoJogar }) {
  const jogar = botao('Jogar', 'mg-botao--principal', aoJogar);
  jogar.id = 'mg-jogar';
  mostrarCena('pronto', [
    cabecalho(jogo),
    criar('h3', { classe: 'mg-cena__titulo', texto: jogo.objetivo }),
    criar('p', { classe: 'mg-cena__mensagem', texto: jogo.comoJogar }),
    jogar
  ]);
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

export function mostrarBotaoDePausa(visivel) {
  pegarDom().pausa.hidden = !visivel;
}

export function cenaAtual() {
  return pegarDom().cena.dataset.cena ?? null;
}
