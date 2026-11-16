# EcoSquad: proposta de cooperação por turma

Este documento é uma proposta. Nada do que está aqui roda em produção: as tabelas não existem no banco, e o que há no site é um protótipo com uma turma de demonstração, desligado por padrão. Ligar o EcoSquad de verdade envolve contas de professor, turmas e dados de menores, e essas decisões são do Pedro, da escola e da UNAERP. A última seção lista o que precisa ser decidido.

## O que o EcoSquad é

Hoje cada aluno joga sozinho e o único retrato do grupo é o ranking, que põe um contra o outro. O EcoSquad troca a pergunta "quem está na frente?" por "quanto a turma já fez junta?".

- **Metas coletivas.** O professor escolhe metas para a turma inteira, por exemplo 40 missões concluídas, 30 quizzes aprovados ou 50 sessões de foco. Cada aluno soma para a meta jogando do jeito de sempre.
- **Painel da turma.** Mostra o total da turma, quanto falta para cada meta e a parte de quem está olhando.
- **Conquistas colaborativas.** Meta batida vira conquista da turma, de todos ao mesmo tempo.
- **Reconhecimento sem constrangimento.** O painel do aluno lista quem participou na semana em ordem alfabética, sem número ao lado. Ninguém aparece em último. O aluno vê o total da turma e a própria parte, nunca o número de um colega.
- **Visão do professor.** Só quem criou a turma vê o progresso por apelido, para saber quem precisa de ajuda. Essa tela não é projetada para a sala.

## Como funciona sem tempo real

Não há multiplayer nem conexão permanente. O jogo já grava o progresso de cada conta na tabela `progress`, com envio em lote e tolerância a ficar sem rede. O EcoSquad só acrescenta o vínculo entre a conta e a turma. O painel é uma consulta feita quando alguém o abre, com um botão de atualizar, e a última resposta fica guardada no aparelho para abrir mesmo sem internet.

```
aluno joga  →  progresso local  →  envio em lote para progress (já existe)
                                          │
painel aberto  →  função painel_da_turma()  →  soma o progress dos membros
```

Isso cabe no plano gratuito do Supabase: uma turma tem no máximo 60 alunos, a soma é uma consulta pequena e não há canal de tempo real aberto.

## Dados: o mínimo possível

| O quê | Como fica | Por quê |
|---|---|---|
| Identidade do aluno | Conta anônima do Supabase, sem e-mail, presa ao aparelho | O aluno não informa nenhum dado pessoal para entrar na turma |
| Nome na turma | Apelido sorteado pelo banco numa lista de bichos ("Capivara 07") | Não entra nome de gente, nem apelido ofensivo |
| Entrada na turma | Código de seis caracteres que o professor escreve na lousa | Sem convite por e-mail, sem lista de chamada no sistema |
| Professor | Conta com e-mail (o link mágico que já existe) | É um adulto e responde pela turma |
| Nome da turma | Texto curto do professor ("6º B") | O professor é orientado a não pôr nome de aluno |
| Prazo | Toda turma tem data para acabar (200 dias) e some com os vínculos | Nada fica guardado depois do ano letivo |
| O que o aluno vê dos colegas | Apelidos de quem participou na semana, sem números | Reconhecer sem comparar |
| O que o professor vê | Apelido, missões, quizzes, sessões de foco e o último dia de atividade | O necessário para acompanhar, sem horário exato |

O apelido só liga a uma criança de verdade na cabeça do professor, que vê quem sentou em qual aparelho. O sistema não guarda essa ligação.

**Limite conhecido da conta anônima:** ela mora no navegador. Se o aluno limpar os dados do navegador ou trocar de aparelho, vira um aluno novo na turma. Para uma turma que usa sempre os mesmos tablets, funciona; para aluno que joga em casa e na escola, só uma conta com e-mail resolve, e aí entram as regras de consentimento.

**Limite do Supabase a ajustar:** a entrada anônima vem limitada a 30 por hora por endereço IP, e uma sala inteira costuma sair pela mesma rede. O limite muda no painel do Supabase (Authentication, Rate Limits). A documentação também recomenda ligar um CAPTCHA invisível na entrada anônima.

## Banco

A migração está escrita em [`supabase/migracoes/ecosquad/01-turmas.sql`](../supabase/migracoes/ecosquad/01-turmas.sql) e **não foi aplicada**. Foi testada num Postgres em memória, com 26 conferências: quem cria, quem entra, quem vê o quê, turma cheia, turma vencida e limpeza.

- Três tabelas: `turmas`, `turma_membros` e `turma_metas`. As três têm RLS ligada e nenhuma policy, então ninguém as lê pela API.
- Todo acesso passa por funções que devolvem só apelido e números:

| Função | Quem chama | O que faz |
|---|---|---|
| `criar_turma(nome)` | Conta com e-mail | Cria a turma e devolve o código. Até 10 turmas por conta |
| `minhas_turmas()` | Professor | Lista as turmas dele |
| `definir_meta(turma, tipo, alvo)` | Professor | Meta de missões, quizzes ou sessões de foco |
| `relatorio_da_turma(turma)` | Professor | Progresso por apelido |
| `remover_da_turma(turma, apelido)` | Professor | Tira um aluno |
| `encerrar_turma(turma)` | Professor | Apaga a turma, os vínculos e as metas |
| `entrar_na_turma(codigo)` | Aluno | Entra e recebe o apelido. Até 60 por turma |
| `sair_da_turma()` | Aluno | Sai |
| `painel_da_turma()` | Aluno | Totais, metas, a própria parte e quem participou na semana |
| `limpar_turmas_vencidas()` | Só o banco (agendada) | Apaga o que passou do prazo |

O progresso de cada aluno continua sendo dele: encerrar a turma apaga o vínculo, não o jogo.

## O que mudaria no site

1. Entrada anônima quando o aluno digita um código de turma (`supabase.auth.signInAnonymously()`), em vez de pedir e-mail.
2. Tela "Turma" no menu, com o painel do aluno.
3. Tela do professor, com criar turma, metas e relatório.
4. Texto novo na política de privacidade e um aviso para os responsáveis.

O protótipo já mostra os itens 2 e 3 com dados de demonstração. Para ver: abra o site com `?squad=1` no endereço. Sem isso, o menu não mostra nada e o código do protótipo nem é baixado.

## Modo aula: o Ecoverse em 50 minutos

A economia do jogo não muda. Com a energia inicial (3), dá para fazer as missões 1 e 2 numa aula só; o EcoLab e os quizzes não custam energia. O roteiro abaixo usa só o que já existe.

| Tempo | O que acontece | Onde no jogo |
|---|---|---|
| 0 a 5 min | O professor apresenta o tema e a turma abre o site. Ninguém precisa de conta | Globo |
| 5 a 12 min | Missão 1, na Amazônia. No fim, ler juntos o que o resultado ensina | Missão 1 |
| 12 a 18 min | Quiz do ODS 6. Quem acerta 3 ou mais vê o bioma da Amazônia mudar | Quizzes e Biomas |
| 18 a 30 min | EcoLab: experimentos 1, 2 e 3 (separar, caminho da garrafa, reutilizar) | EcoLab |
| 30 a 38 min | Missão 2, no Congo, sobre resíduos eletrônicos | Missão 2 |
| 38 a 48 min | Roda de conversa: o que cada um errou e para onde aquele resíduo ia de verdade | Tela de resultado |
| 48 a 50 min | Combinado para casa: uma sessão de foco de 25 minutos estudando rende a energia da missão 3 | Estudar |

Variação para uma aula de produção de texto ou de exercícios: o professor liga o Pomodoro de 25 minutos no telão enquanto a turma faz a atividade no caderno. Ao final, cada aluno que deixou o próprio contador rodando ganha a energia da missão 3.

O protótipo traz esse roteiro numa tela com as etapas e um relógio de 50 minutos, para o professor acompanhar. É só um guia: não mexe em energia, moedas nem regras.

## O que precisa de decisão antes de ligar

| Quem | Decisão |
|---|---|
| Pedro, escola e UNAERP | Se o EcoSquad entra, e se a escola aceita aluno com conta anônima |
| Escola e UNAERP | Como os responsáveis são avisados e, para menores de 12 anos, como consentem (LGPD, art. 14) |
| UNAERP (jurídico) | Enquadramento no ECA Digital (Lei 15.211/2025), em vigor desde março de 2026: aferição de idade e supervisão dos responsáveis num serviço voltado a crianças |
| Pedro | Aplicar a migração, ajustar o limite de entrada anônima e ligar o CAPTCHA |
| Pedro e Isadora | Quais metas o professor pode escolher e os alvos sugeridos por tamanho de turma |
| Escola | Quem na escola pode criar turma, e por quanto tempo ela fica aberta |

## Avaliação

| Critério | Avaliação |
|---|---|
| Custo de manutenção | Médio. Uma migração, uma tela de aluno e uma de professor. O cálculo fica no banco, num lugar só |
| Performance | Baixo impacto. Uma consulta por abertura do painel, sem tempo real. O código só é baixado por quem usa |
| Compatibilidade | Funciona com rede ruim, porque depende do envio em lote que já existe. A conta anônima não acompanha o aluno entre aparelhos |
| Acessibilidade | Painel em HTML comum, com barras de progresso nomeadas e nenhuma informação só por cor |
| Impacto pedagógico | Alto, se o professor usar as metas. Troca a disputa por cooperação e dá ao professor uma visão da turma |
| Risco | Dados de menores. Por isso o desenho evita nome, e-mail e comparação, e por isso não foi ligado |
