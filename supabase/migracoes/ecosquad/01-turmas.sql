-- EcoSquad, proposta: turmas, cartão do aluno, metas coletivas e painéis.
-- NÃO APLICADA. É parte de uma proposta que depende de decisão do Pedro, da
-- escola e da UNAERP (contas de professor, turmas e dados de menores). O
-- desenho e os motivos estão em docs/ecosquad-proposta.md.
--
-- Ideias que o SQL abaixo garante:
--   - professor entra com e-mail; aluno entra com o código da turma, numa
--     conta anônima, sem e-mail e sem nome;
--   - aluno não escolhe nome: o apelido é sorteado pelo banco numa lista de
--     bichos, então não entra nome de gente na turma;
--   - ao entrar, o aluno recebe um cartão (um código pessoal) para voltar em
--     outro aparelho. O banco guarda só o resumo do código, nunca o código;
--   - o cartão só serve para voltar. Nada que apague ou tire o aluno da turma
--     está ao alcance de quem tem o cartão: só o professor remove alguém. Se
--     um cartão vazar, o professor troca, e os aparelhos ligados caem;
--   - errar código tem limite por hora, para ninguém adivinhar por tentativa;
--   - ninguém lê as tabelas direto. Tudo passa por funções que devolvem só
--     apelido e números, nunca id nem e-mail;
--   - o aluno vê o total da turma e a própria parte. Ranking da turma só
--     existe se o professor ligar, e mostra os cinco primeiros e a posição de
--     quem olha, nunca a lista inteira;
--   - o professor pode fechar a entrada depois que a turma estiver completa,
--     e trocar o código da turma;
--   - turma tem data para acabar, e os dados dela somem junto.
--
-- Depende de schema.sql e policies.sql já aplicados (tabela progress).
-- Idempotente: pode rodar mais de uma vez.

create table if not exists public.turmas (
  id              uuid primary key default gen_random_uuid(),
  -- Seis caracteres sem 0, O, 1 e I, que se confundem na lousa.
  codigo          text not null unique check (codigo ~ '^[A-HJ-NP-Z2-9]{6}$'),
  nome            text not null check (char_length(btrim(nome)) between 1 and 40),
  professor_id    uuid not null references auth.users(id) on delete cascade,
  ranking_ligado  boolean not null default false,
  aceita_entrada  boolean not null default true,
  criada_em       timestamptz not null default now(),
  encerra_em      timestamptz not null default (now() + interval '200 days')
);

-- O aluno na turma. Não aponta para conta nenhuma: quem liga o aluno a um
-- aparelho é turma_aparelhos, e por isso apagar a conta de um aparelho não
-- apaga o aluno.
create table if not exists public.turma_membros (
  id           uuid primary key default gen_random_uuid(),
  turma_id     uuid not null references public.turmas(id) on delete cascade,
  apelido      text not null,
  -- Resumo (SHA-256) do cartão. O código em si não fica guardado.
  cartao_hash  text not null,
  entrou_em    timestamptz not null default now(),
  unique (turma_id, apelido),
  unique (turma_id, cartao_hash)
);

-- Cada aparelho (conta anônima) fica ligado a um aluno por vez.
create table if not exists public.turma_aparelhos (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  membro_id  uuid not null references public.turma_membros(id) on delete cascade,
  ligado_em  timestamptz not null default now()
);

create table if not exists public.turma_metas (
  id         uuid primary key default gen_random_uuid(),
  turma_id   uuid not null references public.turmas(id) on delete cascade,
  tipo       text not null check (tipo in ('missoes', 'quizzes', 'pomodoros')),
  alvo       int  not null check (alvo between 1 and 100000),
  criada_em  timestamptz not null default now(),
  unique (turma_id, tipo)
);

-- Códigos errados, para o limite por hora.
create table if not exists public.turma_tentativas (
  user_id  uuid not null references auth.users(id) on delete cascade,
  quando   timestamptz not null default now()
);

create index if not exists turmas_professor_idx on public.turmas (professor_id);
create index if not exists turma_membros_turma_idx on public.turma_membros (turma_id);
create index if not exists turma_aparelhos_membro_idx on public.turma_aparelhos (membro_id);
create index if not exists turma_tentativas_idx on public.turma_tentativas (user_id, quando);

-- RLS ligada e nenhuma policy: pela API, as tabelas ficam fechadas para
-- todo mundo. O acesso é só pelas funções abaixo.
alter table public.turmas            enable row level security;
alter table public.turma_membros     enable row level security;
alter table public.turma_aparelhos   enable row level security;
alter table public.turma_metas       enable row level security;
alter table public.turma_tentativas  enable row level security;

revoke all on public.turmas, public.turma_membros, public.turma_aparelhos, public.turma_metas, public.turma_tentativas
  from anon, authenticated;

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

-- Código de letras e números sem 0, O, 1 e I. Sai de gen_random_uuid(), que
-- usa o gerador forte do sistema; random() não serve para segredo. São 32
-- símbolos, e 256 é múltiplo de 32, então nenhum símbolo sai mais que outro.
-- Os bytes 6 e 8 do uuid têm bits fixos e ficam de fora.
create or replace function public.gerar_codigo(tamanho int)
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  saida text := '';
  i int := 0;
begin
  while char_length(saida) < tamanho loop
    if i % 16 = 0 then bytes := uuid_send(gen_random_uuid()); end if;
    if i % 16 not in (6, 8) then
      saida := saida || substr(letras, 1 + (get_byte(bytes, i % 16) % 32), 1);
    end if;
    i := i + 1;
  end loop;
  return saida;
end;
$$;

-- O cartão é lido sem diferenciar maiúsculas, espaços e traços.
create or replace function public.limpar_codigo(texto text)
returns text
language sql
immutable
as $$
  select upper(regexp_replace(coalesce(texto, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create or replace function public.hash_do_cartao(da_turma uuid, cartao text)
returns text
language sql
immutable
as $$
  select encode(sha256(convert_to(da_turma::text || ':' || public.limpar_codigo(cartao), 'UTF8')), 'hex')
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

-- O progresso de cada aluno da turma, juntando os aparelhos dele: missões e
-- quizzes contam uma vez mesmo feitos em dois aparelhos, e as sessões de
-- foco valem pelo aparelho que tem mais.
create or replace function public.progresso_dos_membros(da_turma uuid)
returns table (membro_id uuid, apelido text, missoes int, quizzes int, pomodoros int, atualizado_em timestamptz, aparelhos int)
language sql
stable
set search_path = public
as $$
  select
    m.id,
    m.apelido,
    (select count(distinct e.value)::int
       from public.turma_aparelhos a
       join public.progress p on p.user_id = a.user_id
       cross join lateral jsonb_array_elements(case when jsonb_typeof(p.completed) = 'array' then p.completed else '[]'::jsonb end) e
      where a.membro_id = m.id),
    (select count(distinct q.key)::int
       from public.turma_aparelhos a
       join public.progress p on p.user_id = a.user_id
       cross join lateral jsonb_each(case when jsonb_typeof(p.quizzes) = 'object' then p.quizzes else '{}'::jsonb end) q
      where a.membro_id = m.id
        and jsonb_typeof(q.value -> 'score') = 'number' and (q.value ->> 'score')::numeric >= 3),
    coalesce((select max(p.pomodoros_completed)
                from public.turma_aparelhos a join public.progress p on p.user_id = a.user_id
               where a.membro_id = m.id), 0)::int,
    (select max(p.updated_at)
       from public.turma_aparelhos a join public.progress p on p.user_id = a.user_id
      where a.membro_id = m.id),
    (select count(*)::int from public.turma_aparelhos a where a.membro_id = m.id)
  from public.turma_membros m
  where m.turma_id = da_turma
$$;

-- Passou do limite de códigos errados na última hora?
create or replace function public.tentativas_esgotadas(de_quem uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select count(*) >= 8
  from public.turma_tentativas t
  where t.user_id = de_quem and t.quando > now() - interval '1 hour'
$$;

create or replace function public.eh_minha_turma(da_turma uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (select 1 from public.turmas t where t.id = da_turma and t.professor_id = (select auth.uid()))
$$;

-- ── Professor ──────────────────────────────────────────────────────────

create or replace function public.criar_turma(nome_da_turma text)
returns table (id uuid, codigo text, nome text, encerra_em timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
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
    novo := public.gerar_codigo(6);
    exit when not exists (select 1 from public.turmas t where t.codigo = novo);
  end loop;
  return query
    insert into public.turmas as t (codigo, nome, professor_id)
    values (novo, btrim(nome_da_turma), eu)
    returning t.id, t.codigo, t.nome, t.encerra_em;
end;
$$;

create or replace function public.minhas_turmas()
returns table (id uuid, codigo text, nome text, membros int, ranking_ligado boolean, aceita_entrada boolean, criada_em timestamptz, encerra_em timestamptz)
language sql
security definer
stable
set search_path = public
as $$
  select t.id, t.codigo, t.nome,
         (select count(*)::int from public.turma_membros m where m.turma_id = t.id),
         t.ranking_ligado, t.aceita_entrada, t.criada_em, t.encerra_em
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
  if not public.eh_minha_turma(da_turma) then
    raise exception 'turma não encontrada' using errcode = '42501';
  end if;
  insert into public.turma_metas (turma_id, tipo, alvo)
  values (da_turma, tipo_da_meta, alvo_da_meta)
  on conflict (turma_id, tipo) do update set alvo = excluded.alvo;
end;
$$;

-- Progresso por apelido, só para quem criou a turma. Serve para o professor
-- ver quem precisa de ajuda. O número de aparelhos ajuda a notar um cartão
-- que foi parar em mãos erradas.
create or replace function public.relatorio_da_turma(da_turma uuid)
returns table (apelido text, missoes int, quizzes int, pomodoros int, ultimo_dia date, aparelhos int)
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  if not public.eh_minha_turma(da_turma) then
    raise exception 'turma não encontrada' using errcode = '42501';
  end if;
  return query
    select d.apelido, d.missoes, d.quizzes, d.pomodoros, d.atualizado_em::date, d.aparelhos
    from public.progresso_dos_membros(da_turma) d
    order by d.apelido;
end;
$$;

-- Só o professor tira um aluno da turma. O progresso do aluno continua nos
-- aparelhos dele.
create or replace function public.remover_da_turma(da_turma uuid, apelido_do_aluno text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.eh_minha_turma(da_turma) then
    raise exception 'turma não encontrada' using errcode = '42501';
  end if;
  delete from public.turma_membros m where m.turma_id = da_turma and m.apelido = apelido_do_aluno;
end;
$$;

-- Cartão perdido ou que vazou: o professor gera outro. O antigo deixa de
-- valer e todos os aparelhos ligados ao aluno caem. O aluno volta com o novo.
-- O código novo aparece uma vez, para o professor entregar.
create or replace function public.trocar_cartao(da_turma uuid, apelido_do_aluno text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  alvo uuid;
  novo text;
begin
  if not public.eh_minha_turma(da_turma) then
    raise exception 'turma não encontrada' using errcode = '42501';
  end if;
  select m.id into alvo from public.turma_membros m where m.turma_id = da_turma and m.apelido = apelido_do_aluno;
  if alvo is null then
    raise exception 'aluno não encontrado' using errcode = 'P0002';
  end if;
  novo := public.gerar_codigo(8);
  update public.turma_membros m set cartao_hash = public.hash_do_cartao(da_turma, novo) where m.id = alvo;
  delete from public.turma_aparelhos a where a.membro_id = alvo;
  return novo;
end;
$$;

create or replace function public.ligar_ranking(da_turma uuid, ligado boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.eh_minha_turma(da_turma) then
    raise exception 'turma não encontrada' using errcode = '42501';
  end if;
  update public.turmas t set ranking_ligado = coalesce(ligado, false) where t.id = da_turma;
end;
$$;

-- Com a turma completa, o professor fecha a entrada: o código da lousa deixa
-- de aceitar aluno novo. Quem já está continua voltando com o cartão.
create or replace function public.fechar_entrada(da_turma uuid, fechada boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.eh_minha_turma(da_turma) then
    raise exception 'turma não encontrada' using errcode = '42501';
  end if;
  update public.turmas t set aceita_entrada = not coalesce(fechada, true) where t.id = da_turma;
end;
$$;

-- Código da turma que saiu da sala: o professor troca. Os alunos ficam, e os
-- cartões continuam valendo.
create or replace function public.trocar_codigo_da_turma(da_turma uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  novo text;
begin
  if not public.eh_minha_turma(da_turma) then
    raise exception 'turma não encontrada' using errcode = '42501';
  end if;
  loop
    novo := public.gerar_codigo(6);
    exit when not exists (select 1 from public.turmas t where t.codigo = novo);
  end loop;
  update public.turmas t set codigo = novo where t.id = da_turma;
  return novo;
end;
$$;

-- Apaga a turma, os alunos dela, os vínculos e as metas. O progresso de cada
-- aparelho continua no aparelho e na conta dele.
create or replace function public.encerrar_turma(da_turma uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.turmas t where t.id = da_turma and t.professor_id = (select auth.uid())
$$;

-- ── Aluno ──────────────────────────────────────────────────────────────

-- Entra pela primeira vez com o código da lousa. Devolve o apelido e o
-- cartão, que só aparece aqui: depois disso o banco guarda só o resumo.
-- Código errado devolve vazio (e conta como tentativa); não dá erro porque
-- um erro desfaria o registro da tentativa.
create or replace function public.entrar_na_turma(codigo_da_turma text)
returns table (nome text, apelido text, cartao text)
language plpgsql
security definer
set search_path = public
as $$
declare
  eu uuid := (select auth.uid());
  alvo public.turmas%rowtype;
  meu public.turma_membros%rowtype;
  novo_cartao text;
begin
  if eu is null then
    raise exception 'é preciso estar com uma sessão aberta' using errcode = '42501';
  end if;
  if public.tentativas_esgotadas(eu) then
    raise exception 'muitas tentativas; espere uma hora' using errcode = 'P0001';
  end if;

  select * into alvo from public.turmas t
  where t.codigo = public.limpar_codigo(codigo_da_turma) and t.encerra_em > now();
  if not found then
    insert into public.turma_tentativas (user_id) values (eu);
    return;
  end if;

  -- Aparelho que já está nesta turma só recebe o apelido de volta.
  select m.* into meu
  from public.turma_aparelhos a join public.turma_membros m on m.id = a.membro_id
  where a.user_id = eu and m.turma_id = alvo.id;
  if found then
    return query select alvo.nome, meu.apelido, null::text;
    return;
  end if;

  if not alvo.aceita_entrada then
    raise exception 'a turma não está aceitando aluno novo' using errcode = 'P0001';
  end if;
  if (select count(*) from public.turma_membros m where m.turma_id = alvo.id) >= 60 then
    raise exception 'a turma está cheia' using errcode = 'P0001';
  end if;

  novo_cartao := public.gerar_codigo(8);
  insert into public.turma_membros (turma_id, apelido, cartao_hash)
  values (alvo.id, public.sortear_apelido(alvo.id), public.hash_do_cartao(alvo.id, novo_cartao))
  returning * into meu;

  -- O aparelho sai do aluno em que estava (se estava) e passa para este.
  insert into public.turma_aparelhos (user_id, membro_id) values (eu, meu.id)
  on conflict (user_id) do update set membro_id = excluded.membro_id, ligado_em = now();

  return query select alvo.nome, meu.apelido, novo_cartao;
end;
$$;

-- Volta para a turma em outro aparelho, com o código da turma e o cartão.
-- Código que não confere devolve vazio e conta como tentativa.
create or replace function public.voltar_com_cartao(codigo_da_turma text, cartao_do_aluno text)
returns table (nome text, apelido text)
language plpgsql
security definer
set search_path = public
as $$
declare
  eu uuid := (select auth.uid());
  alvo public.turmas%rowtype;
  meu public.turma_membros%rowtype;
begin
  if eu is null then
    raise exception 'é preciso estar com uma sessão aberta' using errcode = '42501';
  end if;
  if public.tentativas_esgotadas(eu) then
    raise exception 'muitas tentativas; espere uma hora' using errcode = 'P0001';
  end if;

  select * into alvo from public.turmas t
  where t.codigo = public.limpar_codigo(codigo_da_turma) and t.encerra_em > now();
  if found then
    select * into meu from public.turma_membros m
    where m.turma_id = alvo.id and m.cartao_hash = public.hash_do_cartao(alvo.id, cartao_do_aluno);
  end if;
  if meu.id is null then
    insert into public.turma_tentativas (user_id) values (eu);
    return;
  end if;

  if not exists (select 1 from public.turma_aparelhos a where a.user_id = eu and a.membro_id = meu.id)
     and (select count(*) from public.turma_aparelhos a where a.membro_id = meu.id) >= 5 then
    raise exception 'este cartão já está em 5 aparelhos; peça um cartão novo ao professor' using errcode = 'P0001';
  end if;

  insert into public.turma_aparelhos (user_id, membro_id) values (eu, meu.id)
  on conflict (user_id) do update set membro_id = excluded.membro_id, ligado_em = now();

  return query select alvo.nome, meu.apelido;
end;
$$;

-- Desliga só este aparelho. O aluno continua na turma, com o apelido e o
-- progresso que os outros aparelhos dele já mandaram: assim, quem pega um
-- cartão emprestado não consegue tirar o dono da turma.
create or replace function public.sair_da_turma()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.turma_aparelhos a where a.user_id = (select auth.uid())
$$;

-- O progresso mais recente entre os aparelhos do aluno, para o aparelho novo
-- começar de onde o outro parou. O site junta com o que já tem no aparelho
-- pelas regras de sempre (união das missões, maior valor nos contadores).
create or replace function public.progresso_do_cartao()
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select to_jsonb(p) - 'user_id'
  from public.turma_aparelhos eu
  join public.turma_aparelhos a on a.membro_id = eu.membro_id
  join public.progress p on p.user_id = a.user_id
  where eu.user_id = (select auth.uid())
  order by p.updated_at desc
  limit 1
$$;

-- O painel que o aluno vê: os totais da turma, as metas, a própria parte e
-- quem participou na semana, em ordem alfabética e sem número ao lado. Com o
-- ranking ligado pelo professor, entram os cinco primeiros e a posição de
-- quem olha. A lista inteira nunca sai daqui.
create or replace function public.painel_da_turma()
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  eu uuid := (select auth.uid());
  meu public.turma_membros%rowtype;
  da_turma public.turmas%rowtype;
  resultado jsonb;
begin
  select m.* into meu
  from public.turma_aparelhos a join public.turma_membros m on m.id = a.membro_id
  where a.user_id = eu;
  if not found then return null; end if;
  select * into da_turma from public.turmas t where t.id = meu.turma_id;

  with dos_membros as (
    select d.*, (d.missoes + d.quizzes) as passos from public.progresso_dos_membros(meu.turma_id) d
  ),
  totais as (
    select count(*)::int as membros, coalesce(sum(missoes), 0)::int as missoes,
           coalesce(sum(quizzes), 0)::int as quizzes, coalesce(sum(pomodoros), 0)::int as pomodoros
    from dos_membros
  ),
  eu_mesmo as (
    select * from dos_membros d where d.membro_id = meu.id
  )
  select jsonb_build_object(
    'turma', da_turma.nome,
    'apelido', meu.apelido,
    'membros', totais.membros,
    'meus_aparelhos', (select e.aparelhos from eu_mesmo e),
    'totais', jsonb_build_object('missoes', totais.missoes, 'quizzes', totais.quizzes, 'pomodoros', totais.pomodoros),
    'minha_parte', (select jsonb_build_object('missoes', e.missoes, 'quizzes', e.quizzes, 'pomodoros', e.pomodoros) from eu_mesmo e),
    'metas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'tipo', g.tipo, 'alvo', g.alvo,
        'feito', case g.tipo when 'missoes' then totais.missoes when 'quizzes' then totais.quizzes else totais.pomodoros end
      ) order by g.criada_em)
      from public.turma_metas g where g.turma_id = meu.turma_id), '[]'::jsonb),
    'participaram_na_semana', coalesce((
      select jsonb_agg(d.apelido order by d.apelido)
      from dos_membros d where d.atualizado_em >= now() - interval '7 days'), '[]'::jsonb),
    'ranking', case when da_turma.ranking_ligado then jsonb_build_object(
      'primeiros', coalesce((
        select jsonb_agg(jsonb_build_object('apelido', r.apelido, 'passos', r.passos, 'eu', r.membro_id = meu.id) order by r.passos desc, r.apelido)
        from (select * from dos_membros d order by d.passos desc, d.apelido limit 5) r), '[]'::jsonb),
      'minha_posicao', (select 1 + count(*)::int from dos_membros d where d.passos > (select e.passos from eu_mesmo e))
    ) else null end
  ) into resultado
  from totais;
  return resultado;
end;
$$;

-- ── Limpeza ────────────────────────────────────────────────────────────

-- Apaga as turmas vencidas e as tentativas antigas. Para agendar com o
-- pg_cron do Supabase:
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
  delete from public.turma_tentativas t where t.quando < now() - interval '1 day';
  return apagadas;
end;
$$;

-- ── Quem pode chamar o quê ─────────────────────────────────────────────

revoke execute on function
  public.eh_conta_de_adulto(), public.gerar_codigo(int), public.limpar_codigo(text), public.hash_do_cartao(uuid, text),
  public.sortear_apelido(uuid), public.quizzes_aprovados(jsonb), public.progresso_dos_membros(uuid),
  public.tentativas_esgotadas(uuid), public.eh_minha_turma(uuid),
  public.criar_turma(text), public.minhas_turmas(), public.definir_meta(uuid, text, int),
  public.relatorio_da_turma(uuid), public.remover_da_turma(uuid, text), public.trocar_cartao(uuid, text),
  public.ligar_ranking(uuid, boolean), public.fechar_entrada(uuid, boolean), public.trocar_codigo_da_turma(uuid),
  public.encerrar_turma(uuid),
  public.entrar_na_turma(text), public.voltar_com_cartao(text, text), public.sair_da_turma(),
  public.progresso_do_cartao(), public.painel_da_turma(),
  public.limpar_turmas_vencidas()
from public, anon;

grant execute on function
  public.criar_turma(text), public.minhas_turmas(), public.definir_meta(uuid, text, int),
  public.relatorio_da_turma(uuid), public.remover_da_turma(uuid, text), public.trocar_cartao(uuid, text),
  public.ligar_ranking(uuid, boolean), public.fechar_entrada(uuid, boolean), public.trocar_codigo_da_turma(uuid),
  public.encerrar_turma(uuid),
  public.entrar_na_turma(text), public.voltar_com_cartao(text, text), public.sair_da_turma(),
  public.progresso_do_cartao(), public.painel_da_turma()
to authenticated;

-- Para desfazer tudo:
--   drop function if exists public.painel_da_turma(), public.progresso_do_cartao(), public.sair_da_turma(),
--     public.voltar_com_cartao(text, text), public.entrar_na_turma(text), public.encerrar_turma(uuid),
--     public.trocar_codigo_da_turma(uuid), public.fechar_entrada(uuid, boolean), public.ligar_ranking(uuid, boolean),
--     public.trocar_cartao(uuid, text), public.remover_da_turma(uuid, text), public.relatorio_da_turma(uuid),
--     public.definir_meta(uuid, text, int), public.minhas_turmas(), public.criar_turma(text),
--     public.limpar_turmas_vencidas(), public.eh_minha_turma(uuid), public.tentativas_esgotadas(uuid),
--     public.progresso_dos_membros(uuid), public.quizzes_aprovados(jsonb), public.sortear_apelido(uuid),
--     public.hash_do_cartao(uuid, text), public.limpar_codigo(text), public.gerar_codigo(int),
--     public.eh_conta_de_adulto();
--   drop table if exists public.turma_tentativas, public.turma_metas, public.turma_aparelhos,
--     public.turma_membros, public.turmas;
