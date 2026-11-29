-- Migração 4: o ranking geral mostra só quem pediu para aparecer.
-- Aplicada em produção em 28/11/2026. Num banco novo, rodar depois do
-- schema.sql e do policies.sql, na ordem dos números.
--
-- Hoje toda conta aparece no ranking, com o apelido que a pessoa escreveu.
-- Num jogo usado em escola isso expõe criança sem ninguém ter escolhido.
-- Decisão do Pedro (16/11/2026): o ranking geral passa a ser só de quem
-- declara ter 18 anos ou mais e confirma que o apelido não é o próprio nome.
-- Aluno de turma, que entra por código e não tem e-mail, nunca aparece nele.
--
-- A adesão fica numa tabela própria, e não numa coluna de profiles, porque
-- o dono do perfil pode gravar no próprio perfil: numa tabela sem policy, o
-- único caminho para entrar é a função abaixo, que exige as duas confirmações.
--
-- Efeito ao aplicar: o ranking fica vazio até alguém aderir. É o esperado.
--
-- O site novo funciona antes e depois desta migração: sem ela, avisa que o
-- ranking volta em breve e não mostra a lista antiga; com ela, mostra quem
-- aderiu e oferece a adesão. Aplicar junto com a publicação do site.
--
-- Idempotente: pode rodar mais de uma vez.

create table if not exists public.ranking_adesoes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  desde   timestamptz not null default now()
);

comment on table public.ranking_adesoes is
  'Quem pediu para aparecer no ranking geral, e quando declarou ter 18 anos ou mais.';

-- RLS ligada e nenhuma policy: ninguém lê nem grava pela API. Só as funções.
alter table public.ranking_adesoes enable row level security;
revoke all on public.ranking_adesoes from anon, authenticated;

create or replace function public.entrar_no_ranking(
  maior_de_idade boolean,
  apelido_inventado boolean
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  eu uuid := (select auth.uid());
  quando timestamptz;
begin
  if eu is null then
    raise exception 'entre na sua conta para aparecer no ranking' using errcode = '28000';
  end if;
  -- Conta anônima é a do aluno que entrou por código de turma.
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'conta de turma não entra no ranking geral' using errcode = '42501';
  end if;
  if maior_de_idade is not true or apelido_inventado is not true then
    raise exception 'as duas confirmações são obrigatórias' using errcode = '22023';
  end if;

  insert into public.ranking_adesoes (user_id) values (eu)
  on conflict (user_id) do nothing;

  select desde into quando from public.ranking_adesoes where user_id = eu;
  return quando;
end;
$$;

comment on function public.entrar_no_ranking(boolean, boolean) is
  'Adesão ao ranking geral. Exige a declaração de 18 anos ou mais e de apelido que não identifica a pessoa.';

create or replace function public.sair_do_ranking()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.ranking_adesoes where user_id = (select auth.uid());
$$;

comment on function public.sair_do_ranking() is
  'Tira quem chama do ranking geral. O progresso não muda.';

create or replace function public.estou_no_ranking()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.ranking_adesoes where user_id = (select auth.uid()));
$$;

comment on function public.estou_no_ranking() is
  'Diz se quem chama aderiu ao ranking geral.';

-- O site pergunta isto antes de mostrar o ranking. Enquanto a função não
-- existir, ele sabe que o banco ainda é o antigo, em que todo mundo aparecia,
-- e não mostra lista nenhuma.
create or replace function public.ranking_por_adesao()
returns boolean
language sql
immutable
set search_path = ''
as $$ select true $$;

comment on function public.ranking_por_adesao() is
  'Marca que o ranking geral só mostra quem aderiu.';

revoke execute on function public.ranking_por_adesao() from public;
grant execute on function public.ranking_por_adesao() to anon, authenticated;

revoke execute on function public.entrar_no_ranking(boolean, boolean) from public, anon;
revoke execute on function public.sair_do_ranking() from public, anon;
revoke execute on function public.estou_no_ranking() from public, anon;
grant execute on function public.entrar_no_ranking(boolean, boolean) to authenticated;
grant execute on function public.sair_do_ranking() to authenticated;
grant execute on function public.estou_no_ranking() to authenticated;

-- O ranking é o da migração 02, agora só com quem aderiu. O drop antes do
-- create deixa esta migração valer sozinha, com a 02 aplicada ou não.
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
  join public.ranking_adesoes ra on ra.user_id = p.user_id
  where (
    period = 'total'
    or (period = 'month' and p.updated_at >= date_trunc('month', now()))
  )
  order by p.coins desc, p.impact desc
  limit least(greatest(max_rows, 1), 100)
$$;

comment on function public.get_leaderboard(text, int) is
  'Ranking geral. Só quem aderiu (maiores de 18, por declaração). Devolve apelido e números, sem id nem email.';

revoke execute on function public.get_leaderboard(text, int) from public;
grant execute on function public.get_leaderboard(text, int) to anon, authenticated;

-- Para desfazer: rodar de novo a 02 (que recria get_leaderboard sem o filtro)
-- e, se quiser apagar as adesões:
--   drop function if exists public.entrar_no_ranking(boolean, boolean);
--   drop function if exists public.sair_do_ranking();
--   drop function if exists public.estou_no_ranking();
--   drop function if exists public.ranking_por_adesao();
--   drop table if exists public.ranking_adesoes;
