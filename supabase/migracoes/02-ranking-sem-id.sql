-- Migração 2: o ranking deixa de devolver o id das contas.
-- Aplicada em produção em 28/11/2026. Num banco novo, rodar depois do
-- schema.sql e do policies.sql, na ordem dos números.
--
-- Hoje get_leaderboard devolve o user_id (uuid) de cada jogador para
-- qualquer visitante. O site só usa esse id para destacar a linha de quem
-- está logado. A função nova faz essa comparação no banco e devolve um
-- booleano (eu), e o identificador não sai mais. O avatar também sai: o
-- jogo não mostra avatar em lugar nenhum.
--
-- O site já aceita os dois formatos (com user_id ou com eu), então esta
-- migração pode entrar antes ou depois do deploy do código.
--
-- A assinatura de retorno muda, e o Postgres não deixa trocar o retorno de
-- uma função com create or replace: por isso o drop antes.

drop function if exists public.get_leaderboard(text, int);

create function public.get_leaderboard(
  period text default 'total',
  max_rows int default 50
)
returns table (
  display_name text,
  coins int,
  impact numeric,
  pomodoros_completed int,
  missions_count int,
  last_active timestamptz,
  eu boolean
)
language sql
security definer
set search_path = public
stable
as $$
  select
    pr.display_name,
    p.coins,
    p.impact,
    p.pomodoros_completed,
    jsonb_array_length(p.completed)::int as missions_count,
    p.updated_at as last_active,
    p.user_id = (select auth.uid()) as eu
  from public.progress p
  join public.profiles pr on pr.id = p.user_id
  where (
    period = 'total'
    or (period = 'month' and p.updated_at >= date_trunc('month', now()))
  )
  order by p.coins desc, p.impact desc
  -- Teto no pedido: ninguém puxa a tabela inteira de uma vez.
  limit least(greatest(max_rows, 1), 100)
$$;

comment on function public.get_leaderboard(text, int) is
  'Ranking público de turma. Devolve só apelido e números, sem id nem email.';

revoke execute on function public.get_leaderboard(text, int) from public;
grant execute on function public.get_leaderboard(text, int) to anon, authenticated;
