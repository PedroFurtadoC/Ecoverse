// A lógica do jogo só precisa do localStorage. Um Map resolve sem trazer um
// DOM inteiro para os testes de unidade.
class MemoriaLocal {
  #dados = new Map();
  get length() { return this.#dados.size; }
  key(i) { return [...this.#dados.keys()][i] ?? null; }
  getItem(k) { return this.#dados.has(k) ? this.#dados.get(k) : null; }
  setItem(k, v) { this.#dados.set(String(k), String(v)); }
  removeItem(k) { this.#dados.delete(k); }
  clear() { this.#dados.clear(); }
}

const memoria = new MemoriaLocal();

// Object.keys(localStorage) lista as chaves no navegador; o Proxy repete isso.
globalThis.localStorage = new Proxy(memoria, {
  ownKeys: (alvo) => Array.from({ length: alvo.length }, (_, i) => alvo.key(i)),
  getOwnPropertyDescriptor: (alvo, chave) => (
    alvo.getItem(chave) === null ? undefined : { enumerable: true, configurable: true, value: alvo.getItem(chave) }
  ),
  get: (alvo, chave) => {
    const valor = alvo[chave];
    return typeof valor === 'function' ? valor.bind(alvo) : valor;
  }
});
