// EcoLab: o painel com os nove experimentos. Baixado só quando o jogador
// abre o laboratório.

import { MiniGames } from '../minigames.js';
import { EXPERIMENTOS } from './catalogo.js';
import { estaAberto, estrelasDe, totalDeEstrelas, MAX_ESTRELAS } from './progresso.js';
import '../../../css/components/ecolab.css';

const MECANICA = {
  classificar: { nome: 'Separar', icone: '🗂️' },
  ordenar: { nome: 'Pôr em ordem', icone: '🔢' },
  decidir: { nome: 'Escolher', icone: '🤔' }
};

// Destinos sem sprite aparecem na demonstração da abertura com um emoji.
const EMOJI_DO_ALVO = {
  reciclaveis: '♻️', mantimentos: '🫙', organizar: '📦', vaso: '🌱', embrulho: '🎁', lapis: '✏️'
};

// No celular a abertura fala só de toque; no computador, de mouse e teclado.
function comoJogar(experimento) {
  if (experimento.mecanica === 'classificar') {
    const quantos = experimento.alvos.length;
    return {
      toque: 'Toque no destino certo de cada item. Errou? A explicação aparece e você tenta de novo.',
      teclado: `Clique no destino certo de cada item. Errou? A explicação aparece e você tenta de novo. No teclado, as teclas de 1 a ${quantos} escolhem e Enter segue.`
    };
  }
  if (experimento.mecanica === 'ordenar') {
    return {
      toque: 'Toque no cartão que vem a seguir, até montar a sequência inteira.',
      teclado: 'Clique no cartão que vem a seguir, até montar a sequência inteira. No teclado, Tab ou as setas andam pelos cartões, e Enter ou Espaço escolhe.'
    };
  }
  return {
    toque: `Toque no que você faria em cada situação e veja o medidor "${experimento.medidor}".`,
    teclado: `Escolha o que fazer em cada situação e veja o medidor "${experimento.medidor}". No teclado, as teclas 1 e 2 escolhem e Enter segue.`
  };
}

function demo(experimento) {
  if (experimento.mecanica === 'classificar') {
    const item = experimento.itens[0];
    const certo = experimento.alvos.find((a) => a.id === item.alvo);
    const outros = experimento.alvos.filter((a) => a !== certo).slice(0, 2);
    const opcoes = [outros[0], certo, outros[1]].filter(Boolean);
    const figura = (alvo) => (alvo.sprite ? { sprite: alvo.sprite } : { emoji: EMOJI_DO_ALVO[alvo.id] ?? '📍' });
    return {
      tipo: 'escolher',
      item: { sprite: item.sprite },
      opcoes: opcoes.map(figura),
      certa: opcoes.indexOf(certo)
    };
  }
  if (experimento.mecanica === 'ordenar') {
    return {
      toque: { tipo: 'teclas', comandos: [['1º', 'toque no primeiro passo'], ['2º', 'depois no seguinte, até o fim']] },
      teclado: { tipo: 'teclas', comandos: [['Clique', 'no próximo passo'], ['Tab ou setas', 'andar pelos cartões'], ['Enter', 'escolher']] }
    };
  }
  return {
    toque: { tipo: 'teclas', comandos: [['Toque', 'na sua escolha'], ['Próximo', 'seguir para a outra situação']] },
    teclado: { tipo: 'teclas', comandos: [['1 ou 2', 'escolher'], ['Enter', 'seguir para a próxima']] }
  };
}

let registrados = false;

// Apresenta os experimentos ao orquestrador dos minigames, uma vez só.
export function registrarExperimentos() {
  if (registrados) return;
  registrados = true;
  for (const experimento of EXPERIMENTOS) {
    MiniGames.registrar(`ecolab_${experimento.id}`, {
      titulo: experimento.titulo,
      carregar: () => import('./experimento.js'),
      classe: 'Experimento',
      opcoes: { experimento: experimento.id },
      palcoCheio: true,
      orientacao: 'qualquer',
      objetivo: experimento.objetivo,
      comoJogar: comoJogar(experimento),
      demo: demo(experimento),
      aprendizado: experimento.aprendizado,
      carregando: ['Arrumando a bancada…', 'Separando o material…', 'Quase lá…']
    });
  }
}

function el(tag, classe, texto) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
}

function estrelas(ganhas) {
  const caixa = el('span', 'ecolab-estrelas');
  caixa.setAttribute('role', 'img');
  caixa.setAttribute('aria-label', `${ganhas} de ${MAX_ESTRELAS} estrelas`);
  for (let i = 1; i <= MAX_ESTRELAS; i++) {
    const estrela = el('span', 'ecolab-estrelas__uma', i <= ganhas ? '★' : '☆');
    estrela.dataset.ganha = String(i <= ganhas);
    caixa.append(estrela);
  }
  return caixa;
}

function resumoDoPainel(lista, progresso) {
  let resumo = lista.parentElement.querySelector('.ecolab-resumo');
  if (!resumo) {
    resumo = el('div', 'ecolab-resumo');
    lista.before(resumo);
  }
  const total = totalDeEstrelas(progresso);
  const maximo = EXPERIMENTOS.length * MAX_ESTRELAS;
  const feitos = EXPERIMENTOS.filter((e) => estrelasDe(progresso, e.id) > 0).length;
  const barra = el('span', 'ecolab-resumo__trilho');
  barra.setAttribute('aria-hidden', 'true');
  const cheio = el('span', 'ecolab-resumo__barra');
  cheio.style.transform = `scaleX(${total / maximo})`;
  barra.append(cheio);
  resumo.replaceChildren(
    el('span', 'ecolab-resumo__estrelas', `★ ${total} de ${maximo} estrelas`),
    barra,
    el('span', 'ecolab-resumo__feitos', `${feitos} de ${EXPERIMENTOS.length} experimentos feitos`)
  );
}

function avisoDoPainel(lista) {
  let aviso = lista.parentElement.querySelector('.ecolab-aviso');
  if (!aviso) {
    aviso = el('p', 'ecolab-aviso');
    aviso.setAttribute('role', 'status');
    lista.after(aviso);
  }
  aviso.textContent = '';
  return aviso;
}

// Desenha um cartão por experimento. aoAbrir(experimento) é do main.js.
export function preencherPainel(lista, progresso, { aoAbrir }) {
  registrarExperimentos();
  resumoDoPainel(lista, progresso);
  const aviso = avisoDoPainel(lista);

  lista.replaceChildren(...EXPERIMENTOS.map((experimento, i) => {
    const ganhas = estrelasDe(progresso, experimento.id);
    const aberto = estaAberto(progresso, experimento.id);
    const situacao = !aberto ? 'bloqueado' : ganhas > 0 ? 'concluido' : 'aberto';
    const anterior = EXPERIMENTOS[i - 1];
    const mecanica = MECANICA[experimento.mecanica];

    const cartao = el('button', 'ecolab-cartao');
    cartao.type = 'button';
    cartao.dataset.experimento = experimento.id;
    cartao.dataset.situacao = situacao;
    cartao.dataset.mecanica = experimento.mecanica;

    const numero = el('span', 'ecolab-cartao__numero', String(i + 1));
    numero.setAttribute('aria-hidden', 'true');
    const corpo = el('span', 'ecolab-cartao__corpo');
    const tema = el('span', 'ecolab-cartao__tema', experimento.tema);
    const titulo = el('span', 'ecolab-cartao__titulo', experimento.titulo);
    const rodape = el('span', 'ecolab-cartao__rodape');
    const tipo = el('span', 'ecolab-cartao__mecanica');
    const iconeTipo = el('span', '', mecanica.icone);
    iconeTipo.setAttribute('aria-hidden', 'true');
    tipo.append(iconeTipo, ` ${mecanica.nome}`);
    rodape.append(tipo, estrelas(ganhas));

    const ROTULO = { aberto: 'Novo', concluido: 'Concluído', bloqueado: 'Bloqueado' };
    const selo = el('span', 'ecolab-cartao__selo');
    const iconeSelo = el('span', '', situacao === 'bloqueado' ? '🔒' : situacao === 'concluido' ? '✓' : '▶');
    iconeSelo.setAttribute('aria-hidden', 'true');
    selo.append(iconeSelo, ` ${ROTULO[situacao]}`);

    const topo = el('span', 'ecolab-cartao__topo');
    topo.append(tema, selo);
    corpo.append(topo, titulo, rodape);
    cartao.append(numero, corpo);
    // Começa com o número, para quem navega pela lista ouvir a ordem.
    cartao.prepend(el('span', 'sr-only', `Experimento ${i + 1}: `));

    if (situacao === 'bloqueado') {
      cartao.setAttribute('aria-disabled', 'true');
      const falta = `Faça antes o experimento ${i}, “${anterior.titulo}”.`;
      corpo.append(el('span', 'ecolab-cartao__falta', falta));
      cartao.addEventListener('click', () => {
        aviso.textContent = `“${experimento.titulo}” ainda está fechado. ${falta}`;
        cartao.classList.remove('ecolab-cartao--avisa');
        void cartao.offsetWidth;
        cartao.classList.add('ecolab-cartao--avisa');
      });
    } else {
      cartao.addEventListener('click', () => aoAbrir(experimento));
    }

    const item = el('li', 'ecolab-lista__item');
    item.append(cartao);
    return item;
  }));
}
