// "Minha jornada": a janela. Baixada só quando o jogador abre.

import { QUIZ_ODS_DATA } from '../../config/data.js';
import { retratoDaJornada } from './retrato.js';
import '../../../css/components/jornada.css';

function el(tag, classe, texto) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
}

function barra(fracao, rotulo) {
  const trilho = el('span', 'jor-barra');
  trilho.setAttribute('role', 'img');
  trilho.setAttribute('aria-label', rotulo);
  const cheio = el('span', 'jor-barra__cheio');
  cheio.style.transform = `scaleX(${Math.max(0, Math.min(1, fracao))})`;
  trilho.append(cheio);
  return trilho;
}

const ROTULO_DE_ONDE = { missoes: 'Ver as missões', quizzes: 'Abrir os quizzes', ecolab: 'Abrir o EcoLab', estudar: 'Estudar agora' };

function botaoDeIr(onde, rotulo, aoIr, classe = 'jor-ir') {
  const botao = el('button', classe, rotulo ?? ROTULO_DE_ONDE[onde]);
  botao.type = 'button';
  botao.dataset.onde = onde;
  botao.addEventListener('click', () => aoIr(onde));
  return botao;
}

function cabecalho(retrato, aoIr) {
  const { atual, seguinte, faltam, andado } = retrato.titulo;
  const bloco = el('section', 'jor-topo');
  bloco.setAttribute('aria-labelledby', 'jor-titulo');

  const selo = el('div', 'jor-selo');
  selo.setAttribute('aria-hidden', 'true');
  selo.textContent = atual.icone;

  const textos = el('div', 'jor-topo__textos');
  textos.append(el('p', 'jor-topo__rotulo', 'Seu título'));
  const titulo = el('h3', 'jor-topo__titulo', atual.nome);
  titulo.id = 'jor-titulo';
  textos.append(titulo, el('p', 'jor-topo__frase', atual.frase));

  const caminho = el('div', 'jor-topo__caminho');
  if (seguinte) {
    const passos = faltam === 1 ? 'Falta 1 passo' : `Faltam ${faltam} passos`;
    caminho.append(
      barra(andado, `${retrato.passos} de ${seguinte.passos} passos para ${seguinte.nome}`),
      el('p', 'jor-topo__falta', `${passos} para ${seguinte.nome}.`)
    );
  } else {
    caminho.append(barra(1, 'Último título alcançado'), el('p', 'jor-topo__falta', 'Este é o título mais alto.'));
  }
  caminho.append(el('p', 'jor-topo__nota', 'Cada missão concluída, quiz aprovado ou experimento feito é um passo.'));

  const proximo = el('div', 'jor-proximo');
  proximo.append(
    el('p', 'jor-proximo__texto', retrato.proximo.texto),
    botaoDeIr(retrato.proximo.onde, retrato.proximo.rotulo, aoIr, 'jor-ir jor-ir--principal')
  );

  bloco.append(selo, textos, caminho, proximo);
  return bloco;
}

function numeros(retrato) {
  const lista = el('dl', 'jor-numeros');
  for (const n of retrato.numeros) {
    const item = el('div', 'jor-numero');
    item.dataset.numero = n.id;
    const valor = el('dd', 'jor-numero__valor');
    valor.append(String(n.valor));
    if (n.total !== null) {
      const de = el('span', 'jor-numero__total', ` de ${n.total}`);
      valor.append(de);
    }
    item.append(el('dt', 'jor-numero__nome', n.nome), valor);
    lista.append(item);
  }
  return lista;
}

function trilha(dados, aoIr) {
  const item = el('li', 'jor-trilha');
  item.dataset.trilha = dados.id;
  item.dataset.completa = String(dados.completa);

  const detalhes = el('details', 'jor-trilha__detalhes');
  const resumo = el('summary', 'jor-trilha__resumo');
  const icone = el('span', 'jor-trilha__icone', dados.icone);
  icone.setAttribute('aria-hidden', 'true');
  const textos = el('span', 'jor-trilha__textos');
  textos.append(
    el('span', 'jor-trilha__nome', dados.nome),
    el('span', 'jor-trilha__frase', dados.resumo)
  );
  const conta = el('span', 'jor-trilha__conta', dados.completa ? `✓ ${dados.total} de ${dados.total}` : `${dados.feitos} de ${dados.total}`);
  resumo.append(icone, textos, conta, barra(dados.feitos / dados.total, `${dados.feitos} de ${dados.total} feitos`));
  detalhes.append(resumo);

  const lista = el('ul', 'jor-itens');
  for (const feito of dados.itens) {
    const linha = el('li', 'jor-item');
    linha.dataset.feito = String(feito.feito);
    const marca = el('span', 'jor-item__marca', feito.feito ? '✓' : '');
    marca.setAttribute('aria-hidden', 'true');
    linha.append(marca, el('span', 'jor-item__texto', feito.texto), el('span', 'sr-only', feito.feito ? ' (feito)' : ' (falta)'));
    lista.append(linha);
  }
  detalhes.append(lista);
  if (dados.proximo) detalhes.append(botaoDeIr(dados.proximo.onde, undefined, aoIr));
  item.append(detalhes);
  return item;
}

const nomeDoOds = (id) => QUIZ_ODS_DATA.find((q) => q.id === id)?.title ?? '';

function licoes(retrato) {
  const bloco = el('section', 'jor-licoes');
  const titulo = el('h3', 'jor-secao__titulo', 'O que você já sabe');
  titulo.id = 'jor-licoes-titulo';
  bloco.setAttribute('aria-labelledby', titulo.id);
  bloco.append(titulo);

  if (!retrato.licoes.length) {
    bloco.append(el('p', 'jor-vazio', 'Aqui aparece o que cada missão e cada experimento ensinou. Ainda não há nada: a primeira missão resolve isso.'));
    return bloco;
  }
  const lista = el('ul', 'jor-licoes__lista');
  for (const licao of retrato.licoes) {
    const item = el('li', 'jor-licao');
    const ods = el('span', 'jor-licao__ods');
    ods.append(...licao.ods.map((id) => {
      const etiqueta = el('span', 'jor-ods', `ODS ${id}`);
      etiqueta.title = nomeDoOds(id);
      return etiqueta;
    }));
    const topo = el('p', 'jor-licao__origem');
    topo.append(el('span', '', licao.origem), ods);
    item.append(topo, el('p', 'jor-licao__texto', licao.texto));
    lista.append(item);
  }
  bloco.append(lista);
  return bloco;
}

// Desenha a jornada dentro do contêiner. aoIr('missoes' | 'quizzes' | 'ecolab'
// | 'estudar') é do main.js, que fecha esta janela e abre a outra.
export function preencherJornada(conteiner, estado, { aoIr }) {
  const retrato = retratoDaJornada(estado);

  const trilhas = el('section', 'jor-trilhas');
  const tituloDasTrilhas = el('h3', 'jor-secao__titulo', 'Suas trilhas');
  tituloDasTrilhas.id = 'jor-trilhas-titulo';
  trilhas.setAttribute('aria-labelledby', tituloDasTrilhas.id);
  const lista = el('ul', 'jor-trilhas__lista');
  lista.append(...retrato.trilhas.map((t) => trilha(t, aoIr)));
  trilhas.append(
    tituloDasTrilhas,
    el('p', 'jor-secao__nota', 'Abra uma trilha para ver o que conta nela e o que falta.'),
    lista
  );

  conteiner.replaceChildren(
    cabecalho(retrato, aoIr),
    numeros(retrato),
    trilhas,
    licoes(retrato),
    el('p', 'jor-rodape', 'Tudo aqui sai do seu progresso no jogo. Nada novo é guardado nem enviado.')
  );
  return retrato;
}
