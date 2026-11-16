// Ícones em SVG para os destinos e itens que não têm sprite no projeto.
// Traço em currentColor, para seguirem a cor do botão.

const SVG = (corpo) =>
  `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${corpo}</svg>`;

const DESENHOS = {
  reciclaveis: SVG('<path d="M19 9l-6 10h8"/><path d="M13 19l6-10 6 10"/><path d="M33 17l6 10-8 1"/><path d="M39 27l-12 1"/><path d="M15 31l-6 7h12"/><path d="M9 38l3-9"/><path d="M27 38h10l-4-7"/>'),
  mantimentos: SVG('<rect x="12" y="14" width="24" height="26" rx="5"/><path d="M14 8h20v6H14z"/><path d="M18 24h12M18 30h8"/>'),
  organizar: SVG('<path d="M6 18l18-8 18 8-18 8z"/><path d="M6 18v16l18 8 18-8V18"/><path d="M24 26v16"/>'),
  vaso: SVG('<path d="M14 26h20l-3 16H17z"/><path d="M24 26V14"/><path d="M24 18c-6 0-9-4-9-8 5 0 9 3 9 8z"/><path d="M24 15c5 0 8-3 8-7-5 0-8 3-8 7z"/>'),
  embrulho: SVG('<rect x="8" y="18" width="32" height="22" rx="3"/><path d="M8 26h32M24 18v22"/><path d="M24 18c-4-8-12-6-9-1 1 2 5 1 9 1zM24 18c4-8 12-6 9-1-1 2-5 1-9 1z"/>'),
  lapis: SVG('<path d="M14 20h20l-2 20H16z"/><path d="M20 20V8l3-3 3 3v12"/><path d="M28 20V11"/>'),
  item: SVG('<rect x="10" y="10" width="28" height="28" rx="6"/><path d="M18 24h12M24 18v12"/>')
};

export function icone(nome) {
  const span = document.createElement('span');
  span.className = 'eco-icone';
  span.innerHTML = DESENHOS[nome] ?? DESENHOS.item;
  return span;
}
