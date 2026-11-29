// Demonstração animada da tela de abertura de um minigame: mostra o gesto
// principal do jogo em vez de explicar com texto. É só enfeite informativo:
// fica escondida de leitores de tela, que recebem o "como jogar" por escrito.
//
// Três formatos, escolhidos no registro do jogo:
//   { tipo: 'escolher', item?, opcoes: [...], certa: 1 }   tocar na opção certa
//   { tipo: 'arrastar', item, alvo }                        arrastar até o alvo
//   { tipo: 'teclas', comandos: [['← →', 'nadar'], ...] }   teclas ou botões
//
// Cada figura é { sprite: 'nome' } ou { emoji: '🔥' }.

import { sprite } from './sprites.js';

function criar(tag, classe, texto) {
  const no = document.createElement(tag);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
}

function figura(dados, classe) {
  if (dados.sprite) {
    const img = criar('img', classe);
    img.src = sprite(dados.sprite);
    img.alt = '';
    img.decoding = 'async';
    return img;
  }
  return criar('span', `${classe} mg-demo__emoji`, dados.emoji);
}

function mao() {
  return criar('span', 'mg-demo__mao', '👆');
}

function demoEscolher({ item, opcoes, certa }) {
  const cena = criar('div', 'mg-demo mg-demo--escolher');
  // Posição horizontal da opção certa, para o dedo e o item saberem aonde ir.
  cena.style.setProperty('--alvo', `${((certa + 0.5) / opcoes.length) * 100}%`);

  const fileira = criar('div', 'mg-demo__opcoes');
  opcoes.forEach((opcao, i) => {
    const caixa = criar('div', `mg-demo__opcao${i === certa ? ' mg-demo__opcao--certa' : ''}`);
    caixa.append(figura(opcao, 'mg-demo__figura'));
    if (i === certa) caixa.append(criar('span', 'mg-demo__marca', '✓'));
    fileira.append(caixa);
  });
  cena.append(fileira);
  if (item) cena.append(figura(item, 'mg-demo__item'));
  cena.append(mao());
  return cena;
}

function demoArrastar({ item, alvo }) {
  const cena = criar('div', 'mg-demo mg-demo--arrastar');
  const destino = criar('div', 'mg-demo__opcao mg-demo__opcao--certa');
  destino.append(figura(alvo, 'mg-demo__figura'), criar('span', 'mg-demo__marca', '✓'));
  cena.append(figura(item, 'mg-demo__item'), destino, mao());
  return cena;
}

function demoTeclas({ comandos }) {
  const cena = criar('div', 'mg-demo mg-demo--teclas');
  for (const [tecla, acao] of comandos) {
    const linha = criar('div', 'mg-demo__comando');
    linha.append(criar('kbd', 'mg-demo__tecla', tecla), criar('span', 'mg-demo__acao', acao));
    cena.append(linha);
  }
  return cena;
}

const FORMATOS = { escolher: demoEscolher, arrastar: demoArrastar, teclas: demoTeclas };

export function criarDemo(demo) {
  const montar = FORMATOS[demo?.tipo];
  if (!montar) return null;
  const cena = montar(demo);
  cena.setAttribute('aria-hidden', 'true');
  return cena;
}
