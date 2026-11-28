import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const vazio = (arquivo) => fileURLToPath(new URL(`./src/js/vazios/${arquivo}`, import.meta.url));

// Lista o JavaScript e o CSS do build em offline.json. O service worker lê
// essa lista ao instalar e guarda tudo, inclusive o código dos minigames,
// que só é baixado quando a missão abre.
function listaParaOffline() {
  return {
    name: 'ecoverse-lista-para-offline',
    apply: 'build',
    // Depois dos plugins do Vite, que tiram do pacote os pedaços que ficaram vazios.
    enforce: 'post',
    generateBundle(_opcoes, pacote) {
      // O protótipo do EcoSquad fica de fora: ele só pode ser baixado por
      // quem ligou a chave, e a lista de offline é baixada por todo mundo.
      const deFora = new Set();
      for (const [nome, pedaco] of Object.entries(pacote)) {
        if (pedaco.type !== 'chunk' || !pedaco.moduleIds.some((id) => id.includes('/modules/squad/painel.js'))) continue;
        deFora.add(nome);
        for (const css of pedaco.viteMetadata?.importedCss ?? []) deFora.add(css);
      }
      const arquivos = Object.keys(pacote)
        .filter((nome) => /\.(js|css)$/.test(nome) && !deFora.has(nome))
        .sort()
        .map((nome) => `/${nome}`);
      this.emitFile({ type: 'asset', fileName: 'offline.json', source: JSON.stringify({ arquivos }) });
    }
  };
}

export default defineConfig({
  root: '.',
  publicDir: 'public',
  plugins: [listaParaOffline()],
  resolve: {
    // O globo usa uma fração do que as bibliotecas dele importam. Estes três
    // módulos somam perto de metade do pacote do globo e só atendem recursos
    // que o Ecoverse não liga (WebGPU, mapa de calor e grade de hexágonos).
    alias: [
      { find: /^three\/webgpu$/, replacement: vazio('three-webgpu.js') },
      { find: /^three\/tsl$/, replacement: vazio('three-tsl.js') },
      { find: /^h3-js$/, replacement: vazio('h3.js') }
    ]
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets',
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks: {
          // Globe.GL + Three.js: pesados, separados pra carregar em paralelo
          // enquanto o loading screen está visível.
          globe: ['globe.gl']
        }
      }
    },
    chunkSizeWarningLimit: 700
  },
  server: {
    port: 3000,
    open: true
  }
});
