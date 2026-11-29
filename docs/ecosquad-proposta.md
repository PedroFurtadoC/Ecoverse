# EcoSquad: proposta de cooperação por turma

Este documento é uma proposta. Nada do que está aqui roda em produção: as tabelas não existem no banco, e o que há no site é um protótipo com uma turma de demonstração, desligado por padrão. Ligar o EcoSquad de verdade envolve contas de professor, turmas e dados de menores, e essas decisões são do Pedro, da escola e da UNAERP. A última seção lista o que precisa ser decidido.

## O que o EcoSquad é

Hoje cada aluno joga sozinho e o único retrato do grupo é o ranking, que põe um contra o outro. O EcoSquad troca a pergunta "quem está na frente?" por "quanto a turma já fez junta?".

- **Metas coletivas.** O professor escolhe metas para a turma inteira, por exemplo 40 missões concluídas, 30 quizzes aprovados ou 50 sessões de foco. Cada aluno soma para a meta jogando do jeito de sempre.
- **Painel da turma.** Mostra o total da turma, quanto falta para cada meta e a parte de quem está olhando.
- **Conquistas colaborativas.** Meta batida vira conquista da turma, de todos ao mesmo tempo.
- **Reconhecimento sem constrangimento.** O painel do aluno lista quem participou na semana em ordem alfabética, sem número ao lado. Ninguém aparece em último. O aluno vê o total da turma e a própria parte, nunca o número de um colega.
- **Ranking da turma, se o professor quiser.** Vem desligado. Ligado, mostra os cinco primeiros e a posição de quem olha, só com apelidos.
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

Decidido pelo Pedro em 16/11/2026: **professor entra com e-mail, aluno entra com o código da turma.** Não se usa e-mail de aluno. Os motivos:

- Conta do Google exige 13 anos no Brasil; abaixo disso, só com um responsável pelo Family Link ([suporte do Google](https://support.google.com/families/answer/7103338?hl=pt-br)).
- Conta escolar do Google bloqueia o login em site de terceiros para menor de 18 anos até o administrador da rede liberar ([ajuda do Google Workspace](https://support.google.com/a/answer/13288950)). O professor sozinho não consegue.
- E-mail é dado pessoal, e para criança a LGPD (art. 14, §1º) pede consentimento específico de um responsável.
- O login do site manda um link para o e-mail. Uma sala inteira abrindo a caixa de entrada gasta a aula.

| O quê | Como fica | Por quê |
|---|---|---|
| Identidade do aluno | Conta anônima do Supabase, sem e-mail | O aluno não informa nenhum dado pessoal para entrar na turma |
| Nome na turma | Apelido sorteado pelo banco numa lista de bichos ("Capivara 07") | Não entra nome de gente, nem apelido ofensivo |
| Entrada na turma | Código de seis caracteres que o professor escreve na lousa | Sem convite por e-mail, sem lista de chamada no sistema |
| Voltar em outro aparelho | Cartão do aluno: um código pessoal de oito caracteres | Joga na escola e em casa sem e-mail |
| Professor | Conta com e-mail (o link mágico que já existe) | É um adulto e responde pela turma |
| Nome da turma | Texto curto do professor ("6º B") | O professor é orientado a não pôr nome de aluno |
| Prazo | Toda turma tem data para acabar (200 dias) e some com os vínculos | Nada fica guardado depois do ano letivo |
| O que o aluno vê dos colegas | Apelidos de quem participou na semana, sem números | Reconhecer sem comparar |
| O que o professor vê | Apelido, missões, quizzes, sessões de foco, o último dia de atividade e em quantos aparelhos o aluno está | O necessário para acompanhar, sem horário exato |

### O cartão do aluno

Ao entrar na turma, o aluno vê o apelido e o cartão, por exemplo `K7P2-M9QD`. Ele anota ou fotografa. Em outro aparelho, digita o código da turma e o cartão, e volta a ser a Capivara 07, com o progresso do aparelho em que jogou por último.

A preocupação do Pedro foi o cartão vazar e alguém apagar a conta do colega. O desenho responde assim:

| Quem tem o cartão de outro aluno consegue | Resposta |
|---|---|
| Apagar o aluno ou tirá-lo da turma | **Não.** Nenhuma função ao alcance do aluno apaga alguém. "Sair da turma" só desliga o aparelho de quem apertou. Só o professor remove um aluno |
| Apagar o progresso do colega | **Não.** Cada aparelho tem a sua conta. Apagar a conta de um aparelho apaga só o que é daquele aparelho |
| Diminuir os números do colega | **Não.** O relatório junta os aparelhos por união e maior valor: nada que um aparelho mande reduz o que outro já fez |
| Trocar o apelido do colega | **Não.** O apelido é sorteado e ninguém edita |
| Ver os números do colega | Sim: missões, quizzes e sessões de foco daquele apelido. Não há nome, e-mail nem horário |
| Jogar "no lugar" do colega e somar para ele | Sim. O professor percebe pela coluna de aparelhos e troca o cartão |

Outras proteções:

- **O banco não guarda o cartão**, só o resumo dele (SHA-256). Nem quem tem acesso ao banco consegue ler os cartões.
- **Os códigos saem do gerador forte do Postgres**, e não de `random()`.
- **Errar código tem limite:** oito erros em uma hora travam aquele aparelho por uma hora, na entrada pela turma e pelo cartão. Com oito caracteres de 32 símbolos, adivinhar por tentativa não é viável.
- **Código errado não diz o que estava errado** (a turma ou o cartão).
- **Um cartão vale em até cinco aparelhos.** No sexto, o aluno precisa pedir um novo.
- **Cartão perdido ou que vazou:** o professor gera outro. O antigo deixa de valer na hora e todos os aparelhos ligados caem. O aluno volta com o novo e reencontra o progresso.
- **Turma fechada:** com a sala completa, o professor fecha a entrada. O código da lousa deixa de aceitar aluno novo, e quem já está continua voltando com o cartão.
- **Código da turma que saiu da sala:** o professor troca. Os alunos e os cartões continuam.

### Nomes dos alunos

Professor vai querer saber quem é a Capivara 07, e a tendência é pedir que o aluno ponha o nome completo. O sistema não tem campo para isso, de propósito. A saída:

- O professor imprime (ou copia da tela) a lista de apelidos e anota os nomes à mão, na chamada dele.
- Opcional, na tela do professor: uma coluna "Quem é", guardada **só no navegador do professor**. Nunca é enviada. Se ele trocar de computador, a lista não vai junto, e é esse o ponto.

Assim o professor tem os nomes e a plataforma não guarda nome de criança.

### Ranking

O ranking geral do Ecoverse deixou de mostrar todo mundo: só aparece quem declara ter 18 anos ou mais e pede (migração 04). Conta de aluno de turma é recusada nele.

Dentro da turma, o padrão continua sendo cooperação: o aluno vê o total da turma e a própria parte. O ranking da turma existe, mas:

- vem **desligado**, e quem liga é o professor;
- mostra só apelidos;
- mostra **os cinco primeiros e a posição de quem está olhando**. Quem está em 20º vê "você está em 20º" e os cinco da frente, nunca a lista com os últimos;
- conta "passos": missões concluídas mais quizzes aprovados;
- empate divide a posição.

**Limite do Supabase a ajustar:** a entrada anônima vem limitada a 30 por hora por endereço IP, e uma sala inteira costuma sair pela mesma rede. O limite muda no painel do Supabase (Authentication, Rate Limits). A documentação também recomenda ligar um CAPTCHA invisível na entrada anônima.

## Banco

A migração está escrita em [`supabase/migracoes/ecosquad/01-turmas.sql`](../supabase/migracoes/ecosquad/01-turmas.sql) e **não foi aplicada**. Foi testada num Postgres em memória, com 49 conferências: quem cria, quem entra, o cartão em outro aparelho, o que um cartão vazado consegue, limite de tentativas, troca de cartão e de código, ranking ligado e desligado, turma fechada, turma cheia, turma vencida e limpeza.

- Cinco tabelas: `turmas`, `turma_membros` (o aluno na turma, com o resumo do cartão), `turma_aparelhos` (qual conta anônima está ligada a qual aluno), `turma_metas` e `turma_tentativas`. Todas têm RLS ligada e nenhuma policy, então ninguém as lê pela API.
- O aluno na turma não aponta para conta nenhuma. Quem liga os dois é `turma_aparelhos`. É por isso que apagar a conta de um aparelho não apaga o aluno.
- Todo acesso passa por funções que devolvem só apelido e números:

| Função | Quem chama | O que faz |
|---|---|---|
| `criar_turma(nome)` | Conta com e-mail | Cria a turma e devolve o código. Até 10 turmas por conta |
| `minhas_turmas()` | Professor | Lista as turmas dele, com alunos, ranking e entrada |
| `definir_meta(turma, tipo, alvo)` | Professor | Meta de missões, quizzes ou sessões de foco |
| `relatorio_da_turma(turma)` | Professor | Progresso por apelido e número de aparelhos |
| `trocar_cartao(turma, apelido)` | Professor | Gera cartão novo para um aluno e derruba os aparelhos dele |
| `ligar_ranking(turma, ligado)` | Professor | Liga ou desliga o ranking da turma |
| `fechar_entrada(turma, fechada)` | Professor | Para de aceitar aluno novo |
| `trocar_codigo_da_turma(turma)` | Professor | Código novo para a lousa |
| `remover_da_turma(turma, apelido)` | Professor | Tira um aluno. É a única forma de tirar alguém |
| `encerrar_turma(turma)` | Professor | Apaga a turma, os alunos dela, os vínculos e as metas |
| `entrar_na_turma(codigo)` | Aluno | Entra, recebe o apelido e o cartão. Até 60 por turma |
| `voltar_com_cartao(codigo, cartao)` | Aluno | Liga outro aparelho ao mesmo aluno |
| `progresso_do_cartao()` | Aluno | O progresso mais recente entre os aparelhos dele |
| `sair_da_turma()` | Aluno | Desliga só o aparelho de quem chama |
| `painel_da_turma()` | Aluno | Totais, metas, a própria parte, quem participou na semana e, se ligado, o ranking |
| `limpar_turmas_vencidas()` | Só o banco (agendada) | Apaga o que passou do prazo |

O progresso de cada aparelho continua sendo dele: encerrar a turma apaga o vínculo, não o jogo.

## O que mudaria no site

1. Entrada anônima quando o aluno digita um código de turma (`supabase.auth.signInAnonymously()`), em vez de pedir e-mail.
2. Tela "Turma" no menu, com o painel do aluno, o cartão e a volta por cartão.
3. Tela do professor, com criar turma, metas, relatório, troca de cartão, ranking e entrada.
4. Texto novo na política de privacidade e um aviso para os responsáveis.

O protótipo mostra o painel do aluno e o relatório do professor com dados de demonstração. Ele é anterior ao cartão e ao ranking da turma: essas duas partes existem no banco proposto e ainda não têm tela.

**Antes de escrever as telas de verdade, falta um banco de teste.** As funções foram testadas em Postgres, mas a entrada anônima, os limites e o envio do progresso passam pelo Supabase, e isso só se prova contra um projeto Supabase. O de produção não serve para teste. A proposta é criar um segundo projeto gratuito só para homologação. Para ver: abra o site com `?squad=1` no endereço. Sem isso, o menu não mostra nada e o código do protótipo nem é baixado.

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
| Pedro | Criar um projeto Supabase de homologação, para testar a entrada anônima e o cartão antes de escrever as telas |
| Escola e UNAERP | Como os responsáveis são avisados e, para menores de 12 anos, como consentem (LGPD, art. 14) |
| UNAERP (jurídico) | Enquadramento no ECA Digital (Lei 15.211/2025), em vigor desde março de 2026: aferição de idade e supervisão dos responsáveis num serviço voltado a crianças |
| Pedro | Aplicar a migração, ajustar o limite de entrada anônima e ligar o CAPTCHA |
| Pedro e Isadora | Quais metas o professor pode escolher e os alvos sugeridos por tamanho de turma |
| Escola | Quem na escola pode criar turma, e por quanto tempo ela fica aberta |

## Avaliação

| Critério | Avaliação |
|---|---|
| Custo de manutenção | Médio para alto. Uma migração com cinco tabelas e dezesseis funções, uma tela de aluno e uma de professor. O cálculo fica no banco, num lugar só |
| Performance | Baixo impacto. Uma consulta por abertura do painel, sem tempo real. O código só é baixado por quem usa |
| Compatibilidade | Funciona com rede ruim, porque depende do envio em lote que já existe. O cartão leva o aluno de um aparelho para outro sem e-mail |
| Acessibilidade | Painel em HTML comum, com barras de progresso nomeadas e nenhuma informação só por cor |
| Impacto pedagógico | Alto, se o professor usar as metas. Troca a disputa por cooperação e dá ao professor uma visão da turma |
| Risco | Dados de menores. Por isso o desenho evita nome e e-mail, deixa a comparação desligada por padrão e não dá a nenhum código de aluno o poder de apagar algo. E por isso não foi ligado |
