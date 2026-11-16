// Estrelas do EcoLab e a ordem em que os experimentos abrem.
//
// O progresso é um objeto { idDoExperimento: estrelas } guardado no save
// local. Não vai para a nuvem: a tabela de progresso não tem essa coluna, e
// o EcoLab não mexe em moedas, energia nem ranking.

import { EXPERIMENTOS } from './catalogo.js';

export const MAX_ESTRELAS = 3;

// Classificar e ordenar: quanto menos erros, mais estrelas. Terminar sempre
// vale pelo menos uma, porque o jogador corrigiu cada erro até acertar.
export function estrelasPorErros(erros) {
  if (erros <= 0) return 3;
  if (erros <= 2) return 2;
  return 1;
}

// Decidir: conta o rastro deixado pelas escolhas.
export function estrelasPorRastro(rastro) {
  if (rastro <= 0) return 3;
  if (rastro <= 2) return 2;
  return 1;
}

const estrelasValidas = (valor) => (Number.isInteger(valor) && valor >= 1 && valor <= MAX_ESTRELAS ? valor : 0);

export function estrelasDe(progresso, id) {
  return estrelasValidas(progresso?.[id]);
}

// O primeiro experimento vem aberto; cada um dos outros abre quando o
// anterior tem pelo menos uma estrela.
export function estaAberto(progresso, id) {
  const posicao = EXPERIMENTOS.findIndex((e) => e.id === id);
  if (posicao < 0) return false;
  if (posicao === 0) return true;
  return estrelasDe(progresso, EXPERIMENTOS[posicao - 1].id) > 0;
}

export function totalDeEstrelas(progresso) {
  return EXPERIMENTOS.reduce((soma, e) => soma + estrelasDe(progresso, e.id), 0);
}

// Guarda as estrelas de uma partida se forem mais que as de antes. Devolve
// true quando o progresso mudou.
export function registrarEstrelas(progresso, id, estrelas) {
  if (!EXPERIMENTOS.some((e) => e.id === id)) return false;
  const novas = estrelasValidas(estrelas);
  if (novas <= estrelasDe(progresso, id)) return false;
  progresso[id] = novas;
  return true;
}

// Junta dois progressos (duas abas, por exemplo) ficando com o melhor de
// cada experimento. Ignora o que não for experimento conhecido.
export function juntarProgresso(a, b) {
  const junto = {};
  for (const { id } of EXPERIMENTOS) {
    const melhor = Math.max(estrelasDe(a, id), estrelasDe(b, id));
    if (melhor > 0) junto[id] = melhor;
  }
  return junto;
}
