-- Migração 1: o perfil de cada pessoa só é lido por ela mesma.
-- Aplicada em produção em 28/11/2026. Num banco novo, rodar depois do
-- schema.sql e do policies.sql, na ordem dos números.
--
-- Hoje a policy profiles_select_all deixa qualquer visitante, sem login,
-- listar todos os perfis: apelido, avatar, escola e data de cadastro de
-- cada conta. O jogo não precisa disso: o ranking sai da função
-- get_leaderboard, e a tela do menu lê só o perfil de quem está logado.
-- Com o Ecoverse nas escolas, a lista de apelidos de uma turma não deve
-- ficar aberta na internet.
--
-- O ping de manutenção (api/keep-alive.js e o workflow keep-supabase-warm)
-- consulta profiles sem login. Ele continua funcionando: a consulta chega ao
-- banco e volta vazia, com status 200, que é o que mantém o projeto acordado.
-- Por isso o GRANT de SELECT para anon fica como está; quem passa a
-- restringir é a policy.
--
-- Idempotente: pode rodar mais de uma vez.

drop policy if exists profiles_select_all on public.profiles;
drop policy if exists profiles_select_own on public.profiles;

create policy profiles_select_own
  on public.profiles for select
  using ((select auth.uid()) = id);

-- Para desfazer:
--   drop policy if exists profiles_select_own on public.profiles;
--   create policy profiles_select_all on public.profiles for select using (true);
