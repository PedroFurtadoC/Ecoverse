// EcoSquad: protótipo do painel da turma, com uma turma de demonstração.
// Nada aqui fala com a rede. Baixado só por quem ligou o protótipo.

import { painel, relatorio, CODIGO } from './demo.js';
import { NOMES, quantos, progressoDaMeta, conquistasDaTurma, diasDesde } from './metas.js';
import {
  ROTEIRO, DURACAO, CHAVE_DA_AULA, lerRelogio, rodando, decorrido, iniciar, pausar, zerar,
  acertarFim, ateAVirada, etapaNoTempo, formatarTempo, faixaDaEtapa
} from './aula.js';
import '../../../css/components/squad.css';

const AVISO = 'Protótipo com uma turma de demonstração. Nada do que aparece aqui é enviado ou guardado fora deste aparelho.';

const ICONES = { missoes: '🗺️', quizzes: '🧠', pomodoros: '⏱️' };

const ABAS = [
  { id: 'turma', nome: 'Turma' },
  { id: 'professor', nome: 'Professor' },
  { id: 'aula', nome: 'Aula de 50 minutos' }
];

let pararAnterior = null;

function el(tag, classe, texto) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
}

function titulo(texto, nivel = 'h3') {
  return el(nivel, 'sq-titulo', texto);
}

function listaEmTexto(itens) {
  if (itens.length < 2) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
}

// ── Turma ───────────────────────────────────────────────────────────────

function cartaoDaMeta(meta) {
  const { fracao, batida, faltam } = progressoDaMeta(meta);
  const nome = NOMES[meta.tipo];
  const texto = `${meta.feito} de ${quantos(meta.tipo, meta.alvo)}`;

  const cartao = el('li', 'sq-meta');
  cartao.dataset.tipo = meta.tipo;
  cartao.dataset.batida = String(batida);

  const topo = el('div', 'sq-meta__topo');
  const icone = el('span', 'sq-meta__icone', ICONES[meta.tipo]);
  icone.setAttribute('aria-hidden', 'true');
  const nomeDaMeta = el('h4', 'sq-meta__nome', nome.titulo);
  nomeDaMeta.id = `sq-meta-${meta.tipo}`;
  topo.append(icone, nomeDaMeta);

  const numero = el('p', 'sq-meta__numero');
  numero.append(el('strong', '', String(meta.feito)), ` de ${quantos(meta.tipo, meta.alvo)}`);

  const barra = el('div', 'sq-barra');
  barra.setAttribute('role', 'progressbar');
  barra.setAttribute('aria-labelledby', nomeDaMeta.id);
  barra.setAttribute('aria-valuemin', '0');
  barra.setAttribute('aria-valuemax', String(meta.alvo));
  barra.setAttribute('aria-valuenow', String(Math.min(meta.feito, meta.alvo)));
  barra.setAttribute('aria-valuetext', texto);
  const preenchido = el('span', 'sq-barra__feito');
  preenchido.style.width = `${Math.round(fracao * 100)}%`;
  barra.append(preenchido);

  const situacao = el('p', 'sq-meta__situacao');
  if (batida) {
    const marca = el('span', 'sq-meta__marca', '✓');
    marca.setAttribute('aria-hidden', 'true');
    situacao.append(marca, 'Meta batida');
  } else {
    situacao.textContent = `${faltam === 1 ? 'Falta' : 'Faltam'} ${quantos(meta.tipo, faltam)}`;
  }

  cartao.append(topo, numero, barra, situacao);
  return cartao;
}

function abaDaTurma(dados) {
  const painelDaAba = el('div', 'sq-turma');

  const cabeca = el('div', 'sq-cabeca');
  const nome = el('h3', 'sq-cabeca__turma', dados.turma);
  const quem = el('p', 'sq-cabeca__quem');
  quem.append('Você está na turma como ', el('strong', 'sq-apelido', dados.apelido), `. A turma tem ${dados.membros} pessoas.`);
  cabeca.append(nome, quem);

  const metas = el('section', 'sq-bloco');
  metas.setAttribute('aria-labelledby', 'sq-titulo-metas');
  const tituloMetas = titulo('Metas da turma');
  tituloMetas.id = 'sq-titulo-metas';
  const listaDeMetas = el('ul', 'sq-metas');
  listaDeMetas.append(...dados.metas.map(cartaoDaMeta));
  metas.append(tituloMetas, el('p', 'sq-nota', 'Cada missão, quiz aprovado e sessão de foco de qualquer pessoa da turma entra no total.'), listaDeMetas);

  const parte = dados.minha_parte ?? { missoes: 0, quizzes: 0, pomodoros: 0 };
  const minha = el('section', 'sq-bloco sq-parte');
  minha.setAttribute('aria-labelledby', 'sq-titulo-parte');
  const tituloParte = titulo('A sua parte');
  tituloParte.id = 'sq-titulo-parte';
  const frase = el('p', 'sq-parte__frase');
  frase.textContent = `Você somou ${listaEmTexto(['missoes', 'quizzes', 'pomodoros'].map((tipo) => quantos(tipo, parte[tipo])))}.`;
  minha.append(tituloParte, frase);

  const conquistas = conquistasDaTurma(dados.metas);
  const blocoConquistas = el('section', 'sq-bloco');
  blocoConquistas.setAttribute('aria-labelledby', 'sq-titulo-conquistas');
  const tituloConquistas = titulo('Conquistas da turma');
  tituloConquistas.id = 'sq-titulo-conquistas';
  blocoConquistas.append(tituloConquistas);
  if (conquistas.length) {
    const lista = el('ul', 'sq-conquistas');
    lista.append(...conquistas.map((c) => {
      const item = el('li', 'sq-conquista');
      item.dataset.tipo = c.tipo;
      const selo = el('span', 'sq-conquista__selo', '🏅');
      selo.setAttribute('aria-hidden', 'true');
      const texto = el('div');
      texto.append(el('strong', 'sq-conquista__titulo', c.titulo), el('span', 'sq-conquista__texto', c.descricao));
      item.append(selo, texto);
      return item;
    }));
    blocoConquistas.append(lista);
  } else {
    blocoConquistas.append(el('p', 'sq-nota', 'Quando a turma bater uma meta, a conquista aparece aqui para todo mundo.'));
  }

  const semana = el('section', 'sq-bloco');
  semana.setAttribute('aria-labelledby', 'sq-titulo-semana');
  const tituloSemana = titulo('Quem participou esta semana');
  tituloSemana.id = 'sq-titulo-semana';
  semana.append(tituloSemana);
  if (dados.participaram_na_semana.length) {
    semana.append(el('p', 'sq-nota', 'Em ordem alfabética. Aparece aqui quem jogou nos últimos 7 dias.'));
    const lista = el('ul', 'sq-semana');
    lista.append(...dados.participaram_na_semana.map((apelido) => {
      const item = el('li', 'sq-semana__item', apelido);
      if (apelido === dados.apelido) {
        item.dataset.voce = 'true';
        item.append(el('span', 'sq-voce', ' (você)'));
      }
      return item;
    }));
    semana.append(lista);
  } else {
    semana.append(el('p', 'sq-nota', 'Ninguém jogou nos últimos 7 dias.'));
  }

  painelDaAba.append(cabeca, metas, minha, blocoConquistas, semana);
  return painelDaAba;
}

// ── Professor ───────────────────────────────────────────────────────────

function textoDoDia(ultimoDia, hoje) {
  const dias = diasDesde(ultimoDia, hoje);
  if (dias === null) return 'Ainda não jogou';
  if (dias <= 0) return 'Hoje';
  if (dias === 1) return 'Ontem';
  if (dias < 7) return `Há ${dias} dias`;
  const [, mes, dia] = ultimoDia.split('-');
  return `${dia}/${mes}`;
}

function abaDoProfessor(linhas, apelidoDoJogador, hoje) {
  const painelDaAba = el('div', 'sq-professor');

  const aviso = el('p', 'sq-alerta');
  const icone = el('span', 'sq-alerta__icone', '🔒');
  icone.setAttribute('aria-hidden', 'true');
  aviso.append(icone, el('span', '', 'Esta tela é só para quem criou a turma. Não projete na sala: ela mostra o progresso de cada aluno.'));

  const resumo = el('p', 'sq-nota');
  resumo.append('Código para escrever na lousa: ', el('strong', 'sq-codigo', CODIGO), ` (de demonstração). ${linhas.length} alunos na turma.`);

  const rolagem = el('div', 'sq-tabela');
  rolagem.setAttribute('role', 'region');
  rolagem.setAttribute('aria-labelledby', 'sq-legenda');
  rolagem.tabIndex = 0;

  const tabela = el('table');
  const legenda = el('caption', '', 'Progresso por apelido, em ordem alfabética');
  legenda.id = 'sq-legenda';
  const cabeca = el('thead');
  const linhaCabeca = el('tr');
  for (const nome of ['Apelido', 'Missões', 'Quizzes aprovados', 'Sessões de foco', 'Último dia']) {
    const th = el('th', '', nome);
    th.scope = 'col';
    linhaCabeca.append(th);
  }
  cabeca.append(linhaCabeca);

  const corpo = el('tbody');
  for (const linha of linhas) {
    const tr = el('tr');
    const th = el('th', '', linha.apelido);
    th.scope = 'row';
    if (linha.apelido === apelidoDoJogador) {
      tr.dataset.voce = 'true';
      th.append(el('span', 'sq-voce', ' (você)'));
    }
    const dia = el('td');
    const quando = el('time', '', textoDoDia(linha.ultimo_dia, hoje));
    if (linha.ultimo_dia) quando.dateTime = linha.ultimo_dia;
    dia.append(quando);
    const parado = diasDesde(linha.ultimo_dia, hoje);
    if (parado === null || parado >= 7) dia.className = 'sq-parado';
    tr.append(th, el('td', '', String(linha.missoes)), el('td', '', String(linha.quizzes)), el('td', '', String(linha.pomodoros)), dia);
    corpo.append(tr);
  }
  tabela.append(legenda, cabeca, corpo);
  rolagem.append(tabela);

  painelDaAba.append(
    aviso,
    resumo,
    rolagem,
    el('p', 'sq-nota', 'Quem está sem jogar há uma semana ou mais pode precisar de ajuda para continuar.')
  );
  return painelDaAba;
}

// ── Aula de 50 minutos ──────────────────────────────────────────────────

function lerAula() {
  try {
    return lerRelogio(sessionStorage.getItem(CHAVE_DA_AULA));
  } catch (e) {
    return lerRelogio(null);
  }
}

function guardarAula(relogio) {
  try {
    sessionStorage.setItem(CHAVE_DA_AULA, JSON.stringify(relogio));
  } catch (e) {
    // Sem sessionStorage o relógio funciona, só não sobrevive a reabrir.
  }
}

function botao(texto, classe, id) {
  const b = el('button', classe, texto);
  b.type = 'button';
  b.id = id;
  return b;
}

function abaDaAula() {
  let relogio = lerAula();
  const painelDaAba = el('div', 'sq-aula');

  const intro = el('p', 'sq-nota', 'Um roteiro para dar uma aula com o jogo, usando só o que já existe nele. É só um guia para o professor: não mexe em energia, moedas nem regra nenhuma do jogo.');

  const caixa = el('section', 'sq-relogio');
  caixa.setAttribute('aria-labelledby', 'sq-titulo-relogio');
  const tituloRelogio = titulo('Relógio da aula');
  tituloRelogio.id = 'sq-titulo-relogio';

  const mostrador = el('p', 'sq-relogio__mostrador');
  const tempo = el('span', 'sq-relogio__tempo', '00:00');
  tempo.id = 'sq-tempo';
  tempo.setAttribute('role', 'timer');
  tempo.setAttribute('aria-label', 'Tempo de aula');
  mostrador.append(tempo, el('span', 'sq-relogio__total', 'de 50:00'));

  const barra = el('div', 'sq-barra sq-barra--aula');
  barra.setAttribute('role', 'progressbar');
  barra.setAttribute('aria-labelledby', 'sq-titulo-relogio');
  barra.setAttribute('aria-valuemin', '0');
  barra.setAttribute('aria-valuemax', '50');
  const preenchido = el('span', 'sq-barra__feito');
  barra.append(preenchido);

  const agora = el('p', 'sq-relogio__agora');
  agora.id = 'sq-agora';
  agora.setAttribute('aria-live', 'polite');

  const controles = el('div', 'sq-relogio__controles');
  const btIniciar = botao('Iniciar', 'sq-botao sq-botao--principal', 'sq-iniciar');
  const btPausar = botao('Pausar', 'sq-botao', 'sq-pausar');
  const btZerar = botao('Zerar', 'sq-botao', 'sq-zerar');
  controles.append(btIniciar, btPausar, btZerar);

  caixa.append(tituloRelogio, mostrador, controles, barra, agora);

  const roteiro = el('section', 'sq-bloco');
  roteiro.setAttribute('aria-labelledby', 'sq-titulo-roteiro');
  const tituloRoteiro = titulo('Roteiro');
  tituloRoteiro.id = 'sq-titulo-roteiro';
  const lista = el('ol', 'sq-etapas');
  const itens = ROTEIRO.map((etapa, i) => {
    const item = el('li', 'sq-etapa');
    item.dataset.etapa = String(i);
    const rotulo = el('label', 'sq-etapa__rotulo');
    const caixaDeMarcar = el('input', 'sq-etapa__marcar');
    caixaDeMarcar.type = 'checkbox';
    caixaDeMarcar.checked = relogio.marcadas.includes(i);
    caixaDeMarcar.addEventListener('change', () => {
      const marcadas = new Set(relogio.marcadas);
      if (caixaDeMarcar.checked) marcadas.add(i); else marcadas.delete(i);
      relogio = { ...relogio, marcadas: [...marcadas].sort((a, b) => a - b) };
      guardarAula(relogio);
      desenhar();
    });
    const texto = el('span', 'sq-etapa__texto');
    const linhaTopo = el('span', 'sq-etapa__topo');
    linhaTopo.append(el('span', 'sq-etapa__faixa', faixaDaEtapa(etapa)), el('span', 'sq-etapa__agora', 'Agora'));
    const onde = el('span', 'sq-etapa__onde');
    onde.append(el('span', 'sq-etapa__onde-rotulo', 'Onde: '), etapa.onde);
    texto.append(linhaTopo, el('span', 'sq-etapa__descricao', etapa.texto), onde);
    rotulo.append(caixaDeMarcar, texto);
    item.append(rotulo);
    lista.append(item);
    return item;
  });
  roteiro.append(tituloRoteiro, lista);

  const variacao = el('p', 'sq-nota sq-variacao');
  variacao.append(
    el('strong', '', 'Variação. '),
    'Numa aula de produção de texto ou de exercícios, ligue o Pomodoro de 25 minutos no telão enquanto a turma faz a atividade no caderno. Quem deixou o próprio contador rodando ganha a energia da missão 3.'
  );

  painelDaAba.append(intro, caixa, roteiro, variacao);

  let ultimaEtapa = null;
  function desenhar() {
    const instante = Date.now();
    const fim = acertarFim(relogio, instante);
    if (fim !== relogio) { relogio = fim; guardarAula(relogio); }

    const ms = decorrido(relogio, instante);
    const andando = rodando(relogio);
    const comecou = andando || ms > 0;
    const terminou = ms >= DURACAO;
    const etapa = comecou ? etapaNoTempo(ms) : null;
    const minutos = Math.floor(ms / 60000);

    tempo.textContent = formatarTempo(ms);
    painelDaAba.dataset.relogio = andando ? 'rodando' : comecou ? 'pausado' : 'parado';
    preenchido.style.width = `${(ms / DURACAO) * 100}%`;
    barra.setAttribute('aria-valuenow', String(minutos));
    barra.setAttribute('aria-valuetext', `${minutos} de 50 minutos`);

    let frase;
    if (!comecou) frase = 'Aperte Iniciar quando a aula começar.';
    else if (terminou) frase = 'A aula chegou aos 50 minutos.';
    else frase = `Agora: ${ROTEIRO[etapa].onde} (${faixaDaEtapa(ROTEIRO[etapa])})${andando ? '' : ', relógio pausado'}.`;
    if (frase !== agora.textContent) agora.textContent = frase;

    btIniciar.textContent = comecou && !andando && !terminou ? 'Continuar' : 'Iniciar';
    btIniciar.disabled = andando || terminou;
    btPausar.disabled = !andando;
    btZerar.disabled = !comecou;

    if (etapa !== ultimaEtapa) {
      itens.forEach((item, i) => {
        if (i === etapa) item.setAttribute('aria-current', 'step');
        else item.removeAttribute('aria-current');
      });
      ultimaEtapa = etapa;
    }
    itens.forEach((item, i) => { item.dataset.feita = String(relogio.marcadas.includes(i)); });
  }

  // Botão que some do Tab ao ser apertado entrega o foco ao vizinho que faz sentido.
  const focarSePreciso = (de, para) => { if (document.activeElement === de && de.disabled) para.focus(); };
  btIniciar.addEventListener('click', () => {
    relogio = iniciar(relogio, Date.now());
    guardarAula(relogio);
    desenhar();
    focarSePreciso(btIniciar, btPausar);
  });
  btPausar.addEventListener('click', () => {
    relogio = pausar(relogio, Date.now());
    guardarAula(relogio);
    desenhar();
    focarSePreciso(btPausar, btIniciar);
  });
  btZerar.addEventListener('click', () => {
    relogio = zerar(relogio);
    guardarAula(relogio);
    desenhar();
    focarSePreciso(btZerar, btIniciar);
  });

  desenhar();
  return { conteudo: painelDaAba, desenhar, esperaDoTique: () => ateAVirada(relogio, Date.now()) };
}

// ── Janela ──────────────────────────────────────────────────────────────

function montarAbas(conteudos) {
  const lista = el('div', 'sq-abas');
  lista.setAttribute('role', 'tablist');
  lista.setAttribute('aria-label', 'Partes do painel');

  const botoes = [];
  const paineis = [];
  ABAS.forEach((aba, i) => {
    const b = el('button', 'sq-aba', aba.nome);
    b.type = 'button';
    b.id = `sq-aba-${aba.id}`;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', `sq-painel-${aba.id}`);
    b.dataset.aba = aba.id;

    const p = el('section', 'sq-painel');
    p.id = `sq-painel-${aba.id}`;
    p.setAttribute('role', 'tabpanel');
    p.setAttribute('aria-labelledby', b.id);
    p.tabIndex = 0;
    p.append(conteudos[aba.id]);

    b.addEventListener('click', () => escolher(i));
    botoes.push(b);
    paineis.push(p);
    lista.append(b);
  });

  function escolher(i, focar = false) {
    botoes.forEach((b, j) => {
      const ativo = i === j;
      b.setAttribute('aria-selected', String(ativo));
      b.tabIndex = ativo ? 0 : -1;
      paineis[j].hidden = !ativo;
    });
    if (focar) botoes[i].focus();
  }

  lista.addEventListener('keydown', (e) => {
    const atual = botoes.indexOf(document.activeElement);
    if (atual === -1) return;
    const destino = {
      ArrowRight: (atual + 1) % botoes.length,
      ArrowLeft: (atual - 1 + botoes.length) % botoes.length,
      Home: 0,
      End: botoes.length - 1
    }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    escolher(destino, true);
  });

  escolher(0);
  return { lista, paineis };
}

// Desenha o painel dentro do contêiner. `estado` é o progresso do jogador.
export function abrirPainel(conteiner, { estado }) {
  pararAnterior?.();

  const hoje = new Date();
  const dados = painel(estado, hoje);
  const aula = abaDaAula();
  const { lista, paineis } = montarAbas({
    turma: abaDaTurma(dados),
    professor: abaDoProfessor(relatorio(estado, hoje), dados.apelido, hoje),
    aula: aula.conteudo
  });

  const raiz = el('div', 'sq');
  const topo = el('div', 'sq-topo');
  const aviso = el('p', 'sq-aviso');
  aviso.id = 'sq-aviso';
  const marca = el('span', 'sq-aviso__icone', '🧪');
  marca.setAttribute('aria-hidden', 'true');
  aviso.append(marca, el('span', '', AVISO));
  topo.append(aviso, lista);
  raiz.append(topo, ...paineis);
  conteiner.replaceChildren(raiz);

  // O relógio se redesenha na virada de cada segundo enquanto a janela está
  // aberta, e na hora em que a aba volta a aparecer.
  const aberta = () => Boolean(conteiner.closest('.modal-overlay.active'));
  let tique = null;
  const bater = () => {
    if (aberta()) aula.desenhar();
    tique = setTimeout(bater, aula.esperaDoTique());
  };
  tique = setTimeout(bater, aula.esperaDoTique());
  const aoVoltar = () => { if (!document.hidden) aula.desenhar(); };
  document.addEventListener('visibilitychange', aoVoltar);
  pararAnterior = () => {
    clearTimeout(tique);
    document.removeEventListener('visibilitychange', aoVoltar);
  };
}
