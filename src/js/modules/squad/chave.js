// O EcoSquad é uma proposta: o protótipo fica desligado e só aparece para
// quem abre o site com ?squad=1. A escolha vale para a aba, até ela fechar.
// Com ?squad=0, desliga de novo.

const CHAVE = 'ecoverse_squad';

export function squadLigado() {
  try {
    const pedido = new URLSearchParams(location.search).get('squad');
    if (pedido === '1') sessionStorage.setItem(CHAVE, '1');
    if (pedido === '0') sessionStorage.removeItem(CHAVE);
    return sessionStorage.getItem(CHAVE) === '1';
  } catch (e) {
    return false;
  }
}
