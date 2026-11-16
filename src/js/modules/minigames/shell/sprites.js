// Endereço dos sprites dos minigames. Eles saem de design/sprites-recortados
// pelo ferramentas/gerar-sprites.py, em dois tamanhos; a tela densa (celular
// e tablet com 2x ou mais) recebe o maior.

const PASTA = `/assets/sprites/${(globalThis.devicePixelRatio ?? 1) >= 1.5 ? 512 : 256}/`;

export const sprite = (nome) => `${PASTA}${nome}.webp`;

// Lista de nomes de sprite no formato que o manifesto de um jogo espera.
export const imagens = (nomes) => [...new Set(nomes)].map((nome) => ({ tipo: 'imagem', url: sprite(nome) }));
