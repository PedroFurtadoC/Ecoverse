// EcoLab: um experimento. A mesma classe serve às três mecânicas do
// catálogo (classificar, ordenar e decidir); quem diz qual é o experimento
// é opcoes.experimento.
//
// Contrato de ciclo de vida: src/js/modules/minigames/README.md

import { experimentoPorId } from './catalogo.js';

export const MANIFESTO = { essenciais: [], opcionais: [] };

export class Experimento {
  constructor(area, aoFim, opcoes = {}) {
    this.area = area;
    this.aoFim = aoFim;
    this.experimento = experimentoPorId(opcoes.experimento);
  }

  montar() {
    const aviso = document.createElement('p');
    aviso.textContent = this.experimento?.titulo ?? 'Experimento';
    this.area.replaceChildren(aviso);
  }

  start() {}

  pause() {}

  resume() {}

  destroy() {
    this.area.replaceChildren();
  }
}
