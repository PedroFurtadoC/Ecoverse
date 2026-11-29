-- Migração 3: o banco recusa progresso impossível.
-- Aplicada em produção em 28/11/2026. Num banco novo, rodar depois do
-- schema.sql e do policies.sql, na ordem dos números.
--
-- O progresso é calculado no navegador e gravado pela própria conta. As
-- regras de acesso impedem mexer na conta dos outros, mas não conferem os
-- valores: quem está logado consegue, pela API, gravar um placar falso para
-- si e subir no ranking. No plano gratuito não há como recalcular o jogo no
-- servidor, mas dá para recusar o que nenhum jogador de verdade alcança.
--
-- O que o gatilho confere, a cada gravação em progress:
--   - missões: lista de números de 1 a 8, sem repetição;
--   - impacto: no máximo a soma do impacto das missões concluídas;
--   - moedas: no máximo o que as missões concluídas, os quizzes feitos e os
--     Pomodoros poderiam ter rendido;
--   - energia: de 0 até 3 mais 2 por Pomodoro;
--   - conquistas: só ids que existem, sem repetição;
--   - quizzes: ids de 1 a 17, pontuação de 0 a 5;
--   - tamanho: nenhuma coluna vira depósito de dados.
--
-- O que ele NÃO resolve: alguém ainda pode gravar "8 missões concluídas"
-- sem ter jogado, ou um número alto de Pomodoros. O teto fica no máximo que
-- o jogo permite, e não acima dele. Para fechar isso de vez seria preciso
-- validar cada partida no servidor.
--
-- Os números abaixo repetem a economia de src/js/config/data.js. Se o custo
-- ou a recompensa de uma missão ou de um quiz mudar lá, tem de mudar aqui.
--
-- ANTES DE APLICAR, confira se alguma conta de verdade já está fora dos
-- limites (save antigo, por exemplo). A consulta do fim deste arquivo lista
-- essas contas sem alterar nada. Com o gatilho ligado, a gravação de uma
-- conta fora dos limites passa a falhar, e o progresso dela fica só no
-- navegador.

create or replace function public.progress_dentro_dos_limites()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  moedas_da_missao  constant int[]     := array[10, 15, 25, 28, 35, 40, 60, 75];
  impacto_da_missao constant numeric[] := array[0.5, 0.8, 1.2, 1.5, 2.0, 2.4, 3.0, 3.5];
  conquistas_validas constant text[] := array[
    'first_pomodoro', 'pomo_5', 'pomo_10', 'pomo_25', 'streak_3',
    'first_mission', 'missions_3', 'logistics_5', 'all_missions',
    'minigame_perfect', 'separates_3', 'coins_50', 'coins_200',
    'impact_5', 'impact_10', 'egg_triagem'
  ];
  teto_de_moedas  int := 0;
  teto_de_impacto numeric := 0;
  item jsonb;
  chave text;
  numero int;
begin
  if jsonb_typeof(new.completed) <> 'array' or jsonb_array_length(new.completed) > 8 then
    raise exception 'progresso recusado: lista de missões inválida' using errcode = '23514';
  end if;
  for item in select * from jsonb_array_elements(new.completed) loop
    if jsonb_typeof(item) <> 'number' or (item #>> '{}') !~ '^[1-8]$' then
      raise exception 'progresso recusado: missão desconhecida' using errcode = '23514';
    end if;
    numero := (item #>> '{}')::int;
    teto_de_moedas  := teto_de_moedas  + moedas_da_missao[numero];
    teto_de_impacto := teto_de_impacto + impacto_da_missao[numero];
  end loop;
  if (select count(*) <> count(distinct e) from jsonb_array_elements_text(new.completed) e) then
    raise exception 'progresso recusado: missão repetida' using errcode = '23514';
  end if;

  if jsonb_typeof(new.quizzes) <> 'object' then
    raise exception 'progresso recusado: quizzes inválidos' using errcode = '23514';
  end if;
  for chave, item in select * from jsonb_each(new.quizzes) loop
    if chave !~ '^([1-9]|1[0-7])$'
       or jsonb_typeof(item -> 'score') <> 'number'
       or (item ->> 'score')::numeric not between 0 and 5 then
      raise exception 'progresso recusado: quiz inválido' using errcode = '23514';
    end if;
    -- Um quiz paga no primeiro acerto e de novo a cada melhora. O máximo é
    -- quatro vezes a recompensa da fase: 15 nos ODS 1 a 6, 20 nos 7 a 12 e
    -- 25 nos 13 a 17.
    teto_de_moedas := teto_de_moedas + 4 * case
      when chave::int <= 6 then 15
      when chave::int <= 12 then 20
      else 25
    end;
  end loop;

  if new.pomodoros_completed < 0 or new.pomodoros_completed > 100000 then
    raise exception 'progresso recusado: número de Pomodoros inválido' using errcode = '23514';
  end if;
  teto_de_moedas := teto_de_moedas + 5 * new.pomodoros_completed;

  if new.coins < 0 or new.coins > teto_de_moedas then
    raise exception 'progresso recusado: moedas acima do que o jogo permite' using errcode = '23514';
  end if;
  if new.impact < 0 or new.impact > teto_de_impacto + 0.05 then
    raise exception 'progresso recusado: impacto acima do que as missões dão' using errcode = '23514';
  end if;
  if new.energy < 0 or new.energy > 3 + 2 * new.pomodoros_completed then
    raise exception 'progresso recusado: energia acima do que o jogo permite' using errcode = '23514';
  end if;
  if new.best_streak < 0 or new.best_streak > new.pomodoros_completed then
    raise exception 'progresso recusado: sequência maior que o número de Pomodoros' using errcode = '23514';
  end if;
  if new.perfect_minigames < 0 or new.perfect_minigames > 100000 then
    raise exception 'progresso recusado: partidas perfeitas inválidas' using errcode = '23514';
  end if;

  if jsonb_typeof(new.achievements) <> 'array'
     or exists (
       select 1 from jsonb_array_elements(new.achievements) e
       where jsonb_typeof(e) <> 'string' or not ((e #>> '{}') = any (conquistas_validas))
     )
     or (select count(*) <> count(distinct e) from jsonb_array_elements_text(new.achievements) e) then
    raise exception 'progresso recusado: conquista desconhecida ou repetida' using errcode = '23514';
  end if;

  -- Cada missão planta até 3 árvores e cada Pomodoro, 1.
  if jsonb_typeof(new.planted_trees) <> 'array'
     or jsonb_array_length(new.planted_trees) > 24 + new.pomodoros_completed
     or pg_column_size(new.planted_trees) > 2000000 then
    raise exception 'progresso recusado: árvores acima do que o jogo permite' using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_progress_limites on public.progress;
create trigger trg_progress_limites
  before insert or update on public.progress
  for each row execute function public.progress_dentro_dos_limites();

-- A função só existe para o gatilho; ninguém da API precisa chamá-la.
revoke execute on function public.progress_dentro_dos_limites() from public, anon, authenticated;

-- Para desfazer:
--   drop trigger if exists trg_progress_limites on public.progress;
--   drop function if exists public.progress_dentro_dos_limites();

-- Conferência antes de aplicar. Só leitura: lista as contas que hoje já
-- estariam fora dos limites mais simples. Rode esta consulta primeiro; se
-- vier vazia, o gatilho não vai barrar ninguém que já joga.
--
--   select user_id, coins, impact, energy, pomodoros_completed, best_streak,
--          jsonb_array_length(completed) as missoes
--   from public.progress
--   where coins < 0
--      or coins > 288 + 1340 + 5 * pomodoros_completed
--      or impact > 14.95
--      or energy < 0
--      or energy > 3 + 2 * pomodoros_completed
--      or best_streak > pomodoros_completed
--      or jsonb_array_length(completed) > 8;
