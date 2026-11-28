import { SUPABASE_FALSO } from './base.js';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
  'access-control-expose-headers': '*'
};

const base64url = (objeto) => Buffer.from(JSON.stringify(objeto)).toString('base64url');

// Sessão que o cliente do Supabase aceita como válida sem falar com o
// servidor: token sem assinatura e validade no futuro. Nenhum servidor de
// verdade aceitaria esse token, então ele só serve contra o mock.
export function sessaoFalsa({ id = '00000000-0000-4000-8000-000000000001', email = 'aluna@escola.teste' } = {}) {
  const expira = Math.floor(Date.now() / 1000) + 3600;
  const token = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ sub: id, email, role: 'authenticated', exp: expira })}.`;
  const user = {
    id, email, aud: 'authenticated', role: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z', app_metadata: {}, user_metadata: {}
  };
  return {
    id,
    email,
    chave: 'sb-e2e-auth-token',
    valor: JSON.stringify({
      access_token: token, refresh_token: 'refresh-falso', token_type: 'bearer',
      expires_in: 3600, expires_at: expira, user
    })
  };
}

// Faz o papel do Supabase: guarda uma linha de progresso e um perfil por
// conta, na memória do teste, e anota tudo o que o site tentou gravar.
// rankingPorAdesao: false imita o banco de antes da migração 04, em que as
// funções de adesão não existem. noRanking: ids de quem já aderiu.
// demoraDaLeitura: milissegundos que o progresso leva para responder.
export async function mockNuvem(page, { perfis = {}, progresso = {}, ranking = [], falharLeitura = false, rankingPorAdesao = true, noRanking = [], demoraDaLeitura = 0 } = {}) {
  const nuvem = {
    perfis: { ...perfis },
    progresso: { ...progresso },
    ranking,
    rankingPorAdesao,
    noRanking: new Set(noRanking),
    adesoes: [],
    falharLeitura,
    demoraDaLeitura,
    falharGravacao: false,
    gravacoes: [],
    pomodoros: [],
    pedidos: []
  };

  const responder = (rota, status, corpo) => rota.fulfill({
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
    body: corpo === undefined ? '' : JSON.stringify(corpo)
  });
  const idDoFiltro = (url, campo) => url.searchParams.get(campo)?.replace(/^eq\./, '') ?? null;

  await page.route(`${SUPABASE_FALSO}/**`, async (rota) => {
    const pedido = rota.request();
    const url = new URL(pedido.url());
    const metodo = pedido.method();
    nuvem.pedidos.push(`${metodo} ${url.pathname}`);

    if (metodo === 'OPTIONS') return rota.fulfill({ status: 204, headers: CORS });

    if (url.pathname === '/rest/v1/profiles') {
      const id = idDoFiltro(url, 'id');
      if (metodo === 'GET') return responder(rota, 200, nuvem.perfis[id] ? [nuvem.perfis[id]] : []);
      if (metodo === 'PATCH') {
        nuvem.perfis[id] = { ...nuvem.perfis[id], ...pedido.postDataJSON() };
        return responder(rota, 200, nuvem.perfis[id]);
      }
    }

    if (url.pathname === '/rest/v1/progress') {
      if (metodo === 'GET') {
        if (nuvem.falharLeitura) return responder(rota, 503, { message: 'fora do ar' });
        if (nuvem.demoraDaLeitura) await new Promise((r) => setTimeout(r, nuvem.demoraDaLeitura));
        const linha = nuvem.progresso[idDoFiltro(url, 'user_id')];
        return responder(rota, 200, linha ? [linha] : []);
      }
      if (metodo === 'POST') {
        if (nuvem.falharGravacao) return responder(rota, 503, { message: 'fora do ar' });
        const linha = pedido.postDataJSON();
        nuvem.gravacoes.push(linha);
        nuvem.progresso[linha.user_id] = { ...linha, updated_at: new Date().toISOString() };
        return responder(rota, 201);
      }
    }

    if (url.pathname === '/rest/v1/pomodoro_sessions') {
      if (metodo === 'GET') return responder(rota, 200, nuvem.pomodoros);
      if (metodo === 'POST') {
        nuvem.pomodoros.push(pedido.postDataJSON());
        return responder(rota, 201);
      }
    }

    if (url.pathname === '/rest/v1/rpc/get_leaderboard') return responder(rota, 200, nuvem.ranking);

    const funcaoDeAdesao = /^\/rest\/v1\/rpc\/(ranking_por_adesao|estou_no_ranking|entrar_no_ranking|sair_do_ranking)$/.exec(url.pathname)?.[1];
    if (funcaoDeAdesao) {
      // É assim que o PostgREST responde por uma função que não existe.
      if (!nuvem.rankingPorAdesao) return responder(rota, 404, { code: 'PGRST202', message: `Could not find the function public.${funcaoDeAdesao}` });
      if (funcaoDeAdesao === 'ranking_por_adesao') return responder(rota, 200, true);
      const token = (pedido.headers().authorization ?? '').replace(/^Bearer /, '');
      let quem = null;
      try { quem = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub ?? null; } catch (e) { /* visitante */ }
      if (!quem) return responder(rota, 401, { message: 'permission denied' });
      if (funcaoDeAdesao === 'estou_no_ranking') return responder(rota, 200, nuvem.noRanking.has(quem));
      if (funcaoDeAdesao === 'entrar_no_ranking') {
        const corpo = pedido.postDataJSON();
        nuvem.adesoes.push(corpo);
        if (corpo.maior_de_idade !== true || corpo.apelido_inventado !== true) return responder(rota, 400, { code: '22023', message: 'as duas confirmações são obrigatórias' });
        nuvem.noRanking.add(quem);
        return responder(rota, 200, new Date().toISOString());
      }
      nuvem.noRanking.delete(quem);
      return responder(rota, 204);
    }
    if (url.pathname === '/auth/v1/logout') return responder(rota, 204);

    return responder(rota, 404, { message: `sem mock para ${metodo} ${url.pathname}` });
  });

  // O tempo real usa WebSocket. O mock aceita a conexão e fica calado.
  await page.routeWebSocket(/e2e\.supabase\.invalid\/realtime/, () => {});

  return nuvem;
}
