// EcoLab: o painel com os nove experimentos. Baixado só quando o jogador
// abre o laboratório.

import { MiniGames } from '../minigames.js';
import { EXPERIMENTOS } from './catalogo.js';
import { estaAberto, estrelasDe } from './progresso.js';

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
      comoJogar: 'Toque na resposta. No teclado, use as teclas de número ou Tab e Enter.',
      aprendizado: experimento.aprendizado,
      carregando: ['Arrumando a bancada…', 'Quase lá…']
    });
  }
}

// Desenha um cartão por experimento. aoAbrir(experimento) é do main.js.
export function preencherPainel(lista, progresso, { aoAbrir }) {
  registrarExperimentos();
  lista.replaceChildren(...EXPERIMENTOS.map((experimento, i) => {
    const item = document.createElement('li');
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.dataset.experimento = experimento.id;
    const aberto = estaAberto(progresso, experimento.id);
    botao.textContent = `${i + 1}. ${experimento.titulo} (${estrelasDe(progresso, experimento.id)} de 3 estrelas)`;
    if (!aberto) botao.setAttribute('aria-disabled', 'true');
    botao.addEventListener('click', () => { if (aberto) aoAbrir(experimento); });
    item.append(botao);
    return item;
  }));
}
