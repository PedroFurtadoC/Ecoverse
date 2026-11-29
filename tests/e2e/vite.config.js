import { mergeConfig } from 'vite';
import base from '../../vite.config.js';

// Servidor dos testes de ponta a ponta. Lê as variáveis de tests/e2e, e não
// o .env.local da raiz, que pode apontar para o banco de produção.
const porta = Number(process.env.E2E_PORTA) || 4317;

export default mergeConfig(base, {
  envDir: 'tests/e2e',
  build: { outDir: 'dist-e2e' },
  server: { port: porta, strictPort: true, open: false },
  preview: { port: porta, strictPort: true, open: false }
});
