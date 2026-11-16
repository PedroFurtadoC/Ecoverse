// Ecoverse Impact: o painel dos oito biomas e o cartão de recompensa que
// aparece quando uma missão é concluída. Este arquivo e as cenas só são
// baixados quando um dos dois é aberto.

import { etapasDeTodos, etapaDoBioma, ETAPAS } from './etapas.js';
import { criarCena, mudarNivel } from './cenas.js';
import '../../../css/components/impacto.css';

function el(tag, classe, texto) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
}

function marcas(nivel) {
  const caixa = el('span', 'imp-marcas');
  caixa.setAttribute('aria-hidden', 'true');
  for (let i = 1; i <= 3; i++) {
    const marca = el('span');
    marca.dataset.feita = String(nivel >= i);
    caixa.append(marca);
  }
  return caixa;
}

function linhaDaEtapa(nivel) {
  const linha = el('p', 'imp-cartao__etapa');
  linha.append(marcas(nivel), el('span', '', nivel === 0 ? ETAPAS[0].nome : `Etapa ${nivel} de 3: ${ETAPAS[nivel].nome}`));
  return linha;
}

function blocoDoProximoPasso(classe, proximo, dica) {
  const bloco = el('p', classe);
  bloco.append(el('strong', '', 'Próximo passo'), `${proximo.texto}.${dica ? ` ${dica}` : ''}`);
  return bloco;
}

// Preenche a lista do painel. aoIrParaMissao(missao) e aoAbrirQuizzes() são
// do main.js, que é quem sabe abrir o card da missão e a galeria de quizzes.
export function preencherPainel(lista, estado, { aoIrParaMissao, aoAbrirQuizzes }) {
  lista.replaceChildren(...etapasDeTodos(estado).map(({ missao, nivel, etapa, proximo, dica }) => {
    const cartao = el('article', 'imp-cartao');
    cartao.dataset.bioma = String(missao.id);
    cartao.dataset.nivel = String(nivel);

    cartao.append(
      criarCena(missao, nivel),
      el('h3', 'imp-cartao__titulo', missao.location),
      linhaDaEtapa(nivel),
      el('p', 'imp-cartao__texto', etapa.resumo)
    );

    if (proximo) {
      cartao.append(blocoDoProximoPasso('imp-cartao__proximo', proximo, dica));
      const missaoAberta = !missao.prereqId || (estado.completed ?? []).includes(missao.prereqId);
      if (proximo.id === 'missao' && missaoAberta) {
        const botao = el('button', 'imp-cartao__acao', 'Ver a missão');
        botao.type = 'button';
        botao.addEventListener('click', () => aoIrParaMissao(missao));
        cartao.append(botao);
      } else if (proximo.id === 'quiz' && dica?.startsWith('O quiz já está aberto')) {
        const botao = el('button', 'imp-cartao__acao', 'Abrir os quizzes');
        botao.type = 'button';
        botao.addEventListener('click', () => aoAbrirQuizzes());
        cartao.append(botao);
      }
    }

    const item = el('li');
    item.append(cartao);
    return item;
  }));
}

// Cartão de missão concluída: o que o jogador ganhou, o que mudou no bioma,
// e o que fazer em seguida. A cena entra na etapa de antes e passa para a
// nova diante do jogador.
export function mostrarRecompensa({ missao, estadoAntes, estadoDepois, ganhos, emEquilibrio = 0, aoFechar }) {
  const antes = etapaDoBioma(missao, estadoAntes);
  const depois = etapaDoBioma(missao, estadoDepois);

  const fundo = el('div', 'imp-recompensa');
  fundo.setAttribute('role', 'dialog');
  fundo.setAttribute('aria-modal', 'true');
  fundo.setAttribute('aria-labelledby', 'imp-recompensa-titulo');

  const cartao = el('div', 'imp-recompensa__cartao');
  const cena = criarCena(missao, antes.nivel);
  const corpo = el('div', 'imp-recompensa__corpo');

  const titulo = el('h2', 'imp-recompensa__titulo', missao.title);
  titulo.id = 'imp-recompensa-titulo';

  const lista = el('ul', 'imp-recompensa__ganhos');
  lista.append(...ganhos.map((ganho) => el('li', '', ganho)));

  const mudou = el('p', 'imp-recompensa__texto');
  mudou.append(el('strong', '', `${depois.etapa.nome}. `), depois.etapa.resumo);
  if (emEquilibrio > 1) {
    mudou.append(` Com as oito missões concluídas, ${emEquilibrio} biomas entraram em equilíbrio.`);
  }

  const continuar = el('button', 'imp-recompensa__continuar', 'Continuar');
  continuar.type = 'button';

  corpo.append(
    el('span', 'imp-recompensa__selo', 'Missão concluída'),
    titulo,
    el('p', 'imp-recompensa__lugar', missao.location),
    lista,
    mudou
  );
  if (depois.proximo) corpo.append(blocoDoProximoPasso('imp-recompensa__proximo', depois.proximo, depois.dica));
  corpo.append(continuar);
  cartao.append(cena, corpo);
  fundo.append(cartao);

  const focoDeAntes = document.activeElement;
  let fechado = false;
  const fechar = () => {
    if (fechado) return;
    fechado = true;
    document.removeEventListener('keydown', aoTeclar, true);
    fundo.classList.remove('active');
    setTimeout(() => fundo.remove(), 350);
    if (focoDeAntes?.isConnected) focoDeAntes.focus({ preventScroll: true });
    aoFechar?.();
  };
  const aoTeclar = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); fechar(); }
    // Só existe um controle no cartão: o Tab fica nele.
    if (e.key === 'Tab') { e.preventDefault(); continuar.focus(); }
  };
  continuar.addEventListener('click', fechar);
  fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
  document.addEventListener('keydown', aoTeclar, true);

  document.body.append(fundo);
  requestAnimationFrame(() => {
    fundo.classList.add('active');
    continuar.focus({ preventScroll: true });
    // A cena muda de etapa depois de o cartão assentar, para a troca ser vista.
    setTimeout(() => mudarNivel(cena, depois.nivel), 650);
  });
  return { fechar };
}
