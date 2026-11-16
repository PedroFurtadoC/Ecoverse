-- EcoSquad, proposta: turmas, metas coletivas e painéis.
-- NÃO APLICADA. É parte de uma proposta que depende de decisão do Pedro, da
-- escola e da UNAERP (contas de professor, turmas e dados de menores). O
-- desenho e os motivos estão em docs/ecosquad-proposta.md.
--
-- Ideias que o SQL abaixo garante:
--   - aluno não escolhe nome: o apelido é sorteado pelo banco numa lista de
--     bichos, então não entra nome de gente na turma;
--   - ninguém lê as tabelas direto. Tudo passa por funções que devolvem só
--     apelido e números, nunca id nem e-mail;
--   - o aluno vê o total da turma e a própria parte, nunca o número de um
--     colega. Só quem criou a turma vê o progresso por apelido;
--   - turma tem data para acabar, e os dados dela somem junto;
--   - conta anônima (sem e-mail) pode ser aluno, mas não pode criar turma.
--
-- Depende de schema.sql e policies.sql já aplicados (tabela progress).
-- Idempotente: pode rodar mais de uma vez.

create table if not exists public.turmas (
  id            uuid primary key default gen_random_uuid(),
  -- Seis caracteres sem 0, O, 1 e I, que se confundem na lousa.
  codigo        text not null unique check (codigo ~ '^[A-HJ-NP-Z2-9]{6}$'),
  nome          text not null check (char_length(btrim(nome)) between 1 and 40),
  professor_id  uuid not null references auth.users(id) on delete cascade,
  criada_em     timestamptz not null default now(),
  encerra_em    timestamptz not null default (now() + interval '200 days')
);

create table if not exists public.turma_membros (
  turma_id   uuid not null references public.turmas(id) on delete cascade,
  -- Um aluno fica em uma turma por vez.
  user_id    uuid not null unique references auth.users(id) on delete cascade,
  apelido    text not null,
  entrou_em  timestamptz not null default now(),
  primary key (turma_id, user_id),
  unique (turma_id, apelido)
);

create table if not exists public.turma_metas (
  id         uuid primary key default gen_random_uuid(),
  turma_id   uuid not null references public.turmas(id) on delete cascade,
  tipo       text not null check (tipo in ('missoes', 'quizzes', 'pomodoros')),
  alvo       int  not null check (alvo between 1 and 100000),
  criada_em  timestamptz not null default now(),
  unique (turma_id, tipo)
);

create index if not exists turmas_professor_idx on public.turmas (professor_id);
create index if not exists turma_membros_turma_idx on public.turma_membros (turma_id);

-- RLS ligada e nenhuma policy: pela API, as tabelas ficam fechadas para
-- todo mundo. O acesso é só pelas funções abaixo.
alter table public.turmas        enable row level security;
alter table public.turma_membros enable row level security;
alter table public.turma_metas   enable row level security;

revoke all on public.turmas, public.turma_membros, public.turma_metas from anon, authenticated;

-- ── Apoio ──────────────────────────────────────────────────────────────

-- Conta com e-mail confirmado, e não a conta anônima de um aluno.
create or replace function public.eh_conta_de_adulto()
returns boolean
language sql
stable
set search_path = public
as $$
  select (select auth.uid()) is not null
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
$$;

create or replace function public.sortear_apelido(da_turma uuid)
returns text
language plpgsql
set search_path = public
as $$
declare
  bichos constant text[] := array[
    'Arara', 'Boto', 'Capivara', 'Tamanduá', 'Tucano', 'Onça', 'Lobo-guará', 'Jabuti',
    'Tatu', 'Sagui', 'Preguiça', 'Quati', 'Jacaré', 'Ema', 'Garça', 'Peixe-boi',
    'Tartaruga', 'Coruja', 'Beija-flor', 'Lontra', 'Anta', 'Bugio', 'Cutia', 'Sabiá'
  ];
  tentativa text;
begin
  for i in 1..200 loop
    tentativa := bichos[1 + floor(random() * array_length(bichos, 1))::int]
                 || ' ' || lpad((1 + floor(random() * 99))::int::text, 2, '0');
    if not exists (select 1 from public.turma_membros where turma_id = da_turma and apelido = tentativa) then
      return tentativa;
    end if;
  end loop;
  raise exception 'não foi possível sortear um apelido' using errcode = 'P0001';
end;
$$;

-- Quizzes com 3 acertos ou mais num progresso.
create or replace function public.quizzes_aprovados(q jsonb)
returns int
language sql
immutable
as $$
  select count(*)::int
  from jsonb_each(case when jsonb_typeof(q) = 'object' then q else '{}'::jsonb end) e
  where jsonb_typeof(e.value -> 'score') = 'number' and (e.value ->> 'score')::numeric >= 3
$$;

-- ── Professor ──────────────────────────────────────────────────────────

create or replace function public.criar_turma(nome_da_turma text)
returns table (id uuid, codigo text, nome text, encerra_em timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  novo text;
  eu uuid := (select auth.uid());
begin
  if not public.eh_conta_de_adulto() then
    raise exception 'só uma conta com e-mail pode criar turma' using errcode = '42501';
  end if;
  if (select count(*) from public.turmas t where t.professor_id = eu) >= 10 then
    raise exception 'limite de 10 turmas por conta' using errcode = 'P0001';
  end if;
  loop
    novo := '';
    for i in 1..6 loop
      novo := novo || substr(letras, 1 + floor(random() * length(letras))::int, 1);
    end loop;
    exit when not exists (select 1 from public.turmas t where t.codigo = novo);
  end loop;
  return query
    insert into public.turmas as t (codigo, nome, professor_id)
    values (novo, btrim(nome_da_turma), eu)
    returning t.id, t.codigo, t.nome, t.encerra_em;
end;
$$;

create or replace function public.minhas_turmas()
returns table (id uuid, codigo text, nome text, membros int, criada_em timestamptz, encerra_em timestamptz)
language sql
security definer
stable
set search_path = public
as $$
  select t.id, t.codigo, t.nome,
         (select count(*)::int from public.turma_membros m where m.turma_id = t.id),
         t.criada_em, t.encerra_em
  from public.turmas t
  where t.professor_id = (select auth.uid())
  order by t.criada_em desc
$$;

-- Define a meta coletiva de um tipo (ou troca o alvo da que já existe).
create or replace function public.definir_meta(da_turma uuid, tipo_da_meta text, alvo_da_meta int)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.turmas t where t.id = da_turma and t.professor_id = (select auth.uid())) then
    raise exception 'turma não encontrada' using errcode = '42501';
  end if;
  insert into public.turma_metas (turma_id, tipo, alvo)
  values (da_turma, tipo_da_meta, alvo_da_meta)
  on conflict (turma_id, tipo) do update set alvo = excluded.alvo;
end;
$$;

-- Progresso por apelido, só para quem criou a turma. Serve para o professor
-- ver quem precisa de ajuda; não é mostrado aos alunos.
create or replace function public.relatorio_da_turma(da_turma uuid)
returns table (apelido text, missoes int, quizzes int, pomodoros int, ultimo_dia date)
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  if not exists (select 1 from public.turmas t where t.id = da_turma and t.professor_id = (select auth.uid())) then
    raise exception 'turma não encontrada' using errcode = '42501';
  end if;
  return query
    select m.apelido,
           coalesce(jsonb_array_length(p.completed), 0)::int,
           coalesce(public.quizzes_aprovados(p.quizzes), 0),
           coalesce(p.pomodoros_completed, 0),
           p.updated_at::date
    from public.turma_membros m
    left join public.progress p on p.user_id = m.user_id
    where m.turma_id = da_turma
    order by m.apelido;
end;
$$;

create or replace function public.remover_da_turma(da_turma uuid, apelido_do_aluno text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.turmas t where t.id = da_turma and t.professor_id = (select auth.uid())) then
    raise exception 'turma não encontrada' using errcode = '42501';
  end if;
  delete from public.turma_membros m where m.turma_id = da_turma and m.apelido = apelido_do_aluno;
end;
$$;

-- Apaga a turma, os vínculos e as metas. O progresso de cada aluno é dele e
-- continua na conta dele.
create or replace function public.encerrar_turma(da_turma uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.turmas t where t.id = da_turma and t.professor_id = (select auth.uid())
$$;

-- ── Aluno ──────────────────────────────────────────────────────────────

create or replace function public.entrar_na_turma(codigo_da_turma text)
returns table (nome text, apelido text)
language plpgsql
security definer
set search_path = public
as $$
declare
  eu uuid := (select auth.uid());
  alvo public.turmas%rowtype;
  meu_apelido text;
begin
  if eu is null then
    raise exception 'é preciso estar com uma sessão aberta' using errcode = '42501';
  end if;
  select * into alvo from public.turmas t
  where t.codigo = upper(btrim(codigo_da_turma)) and t.encerra_em > now();
  if not found then
    raise exception 'código de turma não encontrado' using errcode = 'P0002';
  end if;

  select m.apelido into meu_apelido from public.turma_membros m where m.user_id = eu and m.turma_id = alvo.id;
  if meu_apelido is null then
    if (select count(*) from public.turma_membros m where m.turma_id = alvo.id) >= 60 then
      raise exception 'a turma está cheia' using errcode = 'P0001';
    end if;
    -- Entrar numa turma nova sai da anterior.
    delete from public.turma_membros m where m.user_id = eu;
    meu_apelido := public.sortear_apelido(alvo.id);
    insert into public.turma_membros (turma_id, user_id, apelido) values (alvo.id, eu, meu_apelido);
  end if;
  return query select alvo.nome, meu_apelido;
end;
$$;

create or replace function public.sair_da_turma()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.turma_membros m where m.user_id = (select auth.uid())
$$;

-- O painel que o aluno vê: os totais da turma, as metas, a própria parte e
-- quem participou na semana, em ordem alfabética e sem número ao lado.
create or replace function public.painel_da_turma()
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  eu uuid := (select auth.uid());
  minha public.turma_membros%rowtype;
  resultado jsonb;
begin
  select * into minha from public.turma_membros m where m.user_id = eu;
  if not found then return null; end if;

  with dos_membros as (
    select m.apelido, m.user_id,
           coalesce(jsonb_array_length(p.completed), 0) as missoes,
           coalesce(public.quizzes_aprovados(p.quizzes), 0) as quizzes,
           coalesce(p.pomodoros_completed, 0) as pomodoros,
           p.updated_at
    from public.turma_membros m
    left join public.progress p on p.user_id = m.user_id
    where m.turma_id = minha.turma_id
  ),
  totais as (
    select count(*)::int as membros, coalesce(sum(missoes), 0)::int as missoes,
           coalesce(sum(quizzes), 0)::int as quizzes, coalesce(sum(pomodoros), 0)::int as pomodoros
    from dos_membros
  )
  select jsonb_build_object(
    'turma', (select t.nome from public.turmas t where t.id = minha.turma_id),
    'apelido', minha.apelido,
    'membros', totais.membros,
    'totais', jsonb_build_object('missoes', totais.missoes, 'quizzes', totais.quizzes, 'pomodoros', totais.pomodoros),
    'minha_parte', (select jsonb_build_object('missoes', d.missoes, 'quizzes', d.quizzes, 'pomodoros', d.pomodoros)
                    from dos_membros d where d.user_id = eu),
    'metas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'tipo', g.tipo, 'alvo', g.alvo,
        'feito', case g.tipo when 'missoes' then totais.missoes when 'quizzes' then totais.quizzes else totais.pomodoros end
      ) order by g.criada_em)
      from public.turma_metas g where g.turma_id = minha.turma_id), '[]'::jsonb),
    'participaram_na_semana', coalesce((
      select jsonb_agg(d.apelido order by d.apelido)
      from dos_membros d where d.updated_at >= now() - interval '7 days'), '[]'::jsonb)
  ) into resultado
  from totais;
  return resultado;
end;
$$;

-- ── Limpeza ────────────────────────────────────────────────────────────

-- Apaga as turmas vencidas. Para agendar com o pg_cron do Supabase:
--   select cron.schedule('ecosquad-limpeza', '15 4 * * *', 'select public.limpar_turmas_vencidas()');
create or replace function public.limpar_turmas_vencidas()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  apagadas int;
begin
  delete from public.turmas t where t.encerra_em <= now();
  get diagnostics apagadas = row_count;
  return apagadas;
end;
$$;

-- ── Quem pode chamar o quê ─────────────────────────────────────────────

revoke execute on function
  public.eh_conta_de_adulto(), public.sortear_apelido(uuid), public.quizzes_aprovados(jsonb),
  public.criar_turma(text), public.minhas_turmas(), public.definir_meta(uuid, text, int),
  public.relatorio_da_turma(uuid), public.remover_da_turma(uuid, text), public.encerrar_turma(uuid),
  public.entrar_na_turma(text), public.sair_da_turma(), public.painel_da_turma(),
  public.limpar_turmas_vencidas()
from public, anon;

grant execute on function
  public.criar_turma(text), public.minhas_turmas(), public.definir_meta(uuid, text, int),
  public.relatorio_da_turma(uuid), public.remover_da_turma(uuid, text), public.encerrar_turma(uuid),
  public.entrar_na_turma(text), public.sair_da_turma(), public.painel_da_turma()
to authenticated;

-- Para desfazer tudo:
--   drop function if exists public.painel_da_turma(), public.sair_da_turma(), public.entrar_na_turma(text),
--     public.encerrar_turma(uuid), public.remover_da_turma(uuid, text), public.relatorio_da_turma(uuid),
--     public.definir_meta(uuid, text, int), public.minhas_turmas(), public.criar_turma(text),
--     public.limpar_turmas_vencidas(), public.quizzes_aprovados(jsonb), public.sortear_apelido(uuid),
--     public.eh_conta_de_adulto();
--   drop table if exists public.turma_metas, public.turma_membros, public.turmas;
