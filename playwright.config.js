import { defineConfig, devices } from '@playwright/test';

// E2E_PORTA troca a porta, para duas rodadas não disputarem a mesma.
const PORTA = Number(process.env.E2E_PORTA) || 4317;
const ENDERECO = `http://localhost:${PORTA}`;
const VITE = 'vite --config tests/e2e/vite.config.js --mode e2e';

// Por padrão os testes rodam contra o build, que é o que vai para o ar.
// E2E_DEV=1 usa o servidor de desenvolvimento, mais rápido para iterar.
const EM_DEV = process.env.E2E_DEV === '1';

// O globo é WebGL. No headless antigo ele roda por software e trava a página
// quando vários testes rodam juntos; o Chromium completo usa a placa de vídeo
// quando existe, e cai para software sozinho onde não existe (CI).
// E2E_SEM_PLACA=1 força o desenho pela CPU, para rodar em casa como roda no CI.
const NAVEGADOR = {
  channel: 'chromium',
  launchOptions: {
    args: process.env.E2E_SEM_PLACA === '1'
      ? ['--disable-gpu']
      : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default']
  }
};

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: ENDERECO,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    // Com o service worker ativo, os pedidos não passam pelos mocks de rede.
    // Os testes de uso offline ligam de volta.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    {
      name: 'notebook',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 }, ...NAVEGADOR }
    }
  ],
  webServer: {
    command: EM_DEV ? VITE : `${VITE.replace('vite', 'vite build')} && ${VITE.replace('vite', 'vite preview')}`,
    url: ENDERECO,
    reuseExistingServer: EM_DEV,
    timeout: 180_000
  }
});
