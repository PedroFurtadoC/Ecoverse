# Arquitetura

Aplicação single-page sem framework. Vite empacota em ESM. O código é dividido em três camadas:

1. **Estado global** (`src/js/store/`): `state.js` é a única fonte de verdade do progresso do jogador; `events.js` é um event bus simples para desacoplar módulos.
2. **Módulos de domínio** (`src/js/modules/`): Pomodoro, conquistas, quizzes ODS, orquestrador de minigames, biomas (`impacto/`), EcoLab (`ecolab/`) e o protótipo do EcoSquad (`squad/`). Cada um expõe um objeto público (ex.: `Pomodoro.init()`, `MiniGames.open(...)`).
3. **Apresentação** (`src/js/main.js` + `src/css/`): orquestra DOM, anima HUD, controla o globo, encadeia ações entre módulos via event bus.

Apoio: `src/js/services/` fala com o Supabase (auth, sync), `src/js/utils/` guarda helpers puros usados por mais de um módulo e `src/js/config/data.js` guarda o conteúdo do jogo: missões, conquistas, quizzes, dicas e equipe.

## Fluxo principal

```
[abrir]  → ao mesmo tempo: imagens, código do globo, save local e conferência da conta
   ↓
[initGlobe]  → monta o globo ainda atrás da tela de carregamento
   ↓
[globo]  → a tela de carregamento sai; marcadores HTML por missão; clicar abre modal
   ↓
[modal-mission]  → abre já baixando o jogo; "Iniciar" gasta energia
   ↓
[MiniGames.open(gameType, callback)]  → baixa o código e os recursos do jogo
   ↓
[shell]  → carregando → pronto ("Jogar") → jogando ⇄ pausado
   ↓
[ModuloN]  → montar(), start(), e no fim onGameEnd({success, perfect})
   ↓
[completeMission]  → credita moedas e impacto, salva, planta árvores, atualiza globo
   ↓
[checkAchievements]  → desbloqueia conquistas se aplicável
   ↓
[cartão de recompensa]  → o que foi ganho, o bioma mudando de etapa e o próximo passo
```

A abertura (`abrir()` em `main.js`) foi pensada para rede lenta:

- O `index.html` já pede a textura e o código do globo (`preload` e `modulepreload` com prioridade baixa), para o download começar junto com a página e não depois de o JavaScript rodar.
- Tela de até 820 px recebe a textura de 2048 px (182 kB); as maiores, a de 4096 px (778 kB). A regra de largura está em `config/data.js` e nos dois `preload` do `index.html`, e precisa ser a mesma nos dois.
- A conferência da conta tem prazo de 4 s. Se a rede não responder, o jogo abre com o save local e a nuvem é conferida depois.
- A tela de carregamento só sai com o globo desenhado. Se o globo não abrir (aparelho sem WebGL, código barrado pela rede), o jogo abre do mesmo jeito e avisa que as missões estão no menu.
- O globo balança 12° para cada lado em torno da missão da vez, em vez de girar sem parar, para o marcador dela não sair da tela. Quem arrasta o globo fica com ele onde deixou, e quem pediu movimento reduzido o recebe parado.

Em paralelo, o Pomodoro emite `EVENTS.REWARD` e `EVENTS.POMODORO_COMPLETE`: `main.js` escuta para atualizar HUD e plantar uma árvore aleatória.

## Minigames

Os oito minigames e a triagem escondida não entram no pacote inicial. `modules/minigames.js` é o orquestrador: baixa o arquivo do jogo com `import()` quando a missão abre, carrega o que o jogo declara no `MANIFESTO` e só então libera o botão "Jogar". Cada partida percorre o mesmo ciclo de vida (`minigames/shell/ciclo.js`), e passagem fora dele é recusada.

A pasta `minigames/shell/` guarda o que é comum: `ciclo.js` (estados), `carregador.js` (recursos, progresso, falha e nova tentativa), `relogio.js` (o tempo da partida, que para na pausa), `registro.js` (uma entrada por jogo), `palco.js` (a interface: carregando, pronto, pausa e erro) e `sprites.js` (endereço dos sprites). O contrato completo está em [`src/js/modules/minigames/README.md`](../src/js/modules/minigames/README.md).

Com um minigame na tela, o globo para de desenhar: ele fica escondido atrás do jogo, e a CPU e a placa de vídeo vão para a partida.

O globo também se ajusta ao aparelho (`modules/globo-qualidade.js`). Em máquina sem placa de vídeo o navegador desenha o WebGL pela CPU, e em resolução cheia o globo fica entre 10 e 25 quadros por segundo, o que deixa a página inteira lenta. O módulo mede a fluidez nos primeiros segundos e, abaixo de 28 quadros por segundo, baixa a resolução de desenho um degrau por vez (100%, 75%, 55% e 40%, este último sem a atmosfera). Quando reconhece o desenho pela CPU, já começa em 55%. Marcadores e HUD são HTML e continuam nítidos. A escolha fica guardada no aparelho por uma semana (`ecoverse_globo_qualidade`) e nunca sobe sozinha, para não oscilar.

No globo, só a missão que dá para jogar fica com o nome à vista. As bloqueadas e as concluídas mostram o número, e o nome aparece com o mouse ou com o foco do teclado.

O orquestrador também aceita jogos que não são de missão: `MiniGames.registrar(tipo, definicao)` apresenta um jogo em tempo de execução, com o mesmo formato das entradas do registro. É assim que o EcoLab entra, sem pesar no pacote inicial. A definição pode levar `opcoes`, que o jogo recebe no construtor, e quem abriu a partida recebe de volta `(success, perfect, { pontos })`.

## Biomas (Ecoverse Impact)

`modules/impacto/etapas.js` calcula a etapa de cada bioma, de 0 a 3, só com o que o save já guarda e sincroniza: missão concluída, quiz do ODS ligado à missão com 3 acertos ou mais, e as oito missões concluídas. Não há campo novo no save. `cenas.js` desenha as oito ilustrações em SVG, com as quatro etapas em camadas, e o atributo `data-nivel` decide o que aparece; a transição é do CSS. `painel.js` monta o painel e o cartão de recompensa. As cenas e o painel são baixados só quando alguém abre o painel ou começa uma missão.

O painel avisa que é um retrato do progresso no jogo, não uma medição do lugar de verdade.

## Minha jornada

`modules/jornada/retrato.js` lê o progresso (missões, quizzes, estrelas do EcoLab, sessões de foco e conquistas) e devolve o título do jogador, seis trilhas com o que conta em cada uma e as lições das missões e dos experimentos já feitos, que são os mesmos textos da tela de resultado. Não há campo novo no save nem nada enviado: é só outra leitura do que já existe. Um passo é uma missão concluída, um quiz aprovado ou um experimento feito, e os títulos mudam em 1, 6, 14 e 24 passos, de um total de 34. `painel.js` desenha a janela, baixada só quando alguém a abre.

## EcoLab

`modules/ecolab/catalogo.js` guarda os nove experimentos e todo o conteúdo deles, com as fontes anotadas no cabeçalho. `experimento.js` é uma classe só, que segue o contrato dos minigames e sabe três mecânicas: classificar, ordenar e decidir. `progresso.js` cuida das estrelas e da ordem em que os experimentos abrem. As estrelas ficam no save local, no campo `ecolab`, e não vão para a nuvem: a tabela de progresso não tem essa coluna, e o EcoLab não mexe em moedas, energia nem ranking.

## EcoSquad (protótipo desligado)

`modules/squad/` é o protótipo de uma proposta de cooperação por turma, descrita em [`ecosquad-proposta.md`](./ecosquad-proposta.md). Ele roda com uma turma de demonstração, não fala com a rede e só aparece para quem abre o site com `?squad=1`. Sem a chave, o item do menu fica escondido, o pacote não é baixado e ele também fica fora da lista que o service worker guarda. A migração do banco está em `supabase/migracoes/ecosquad/`, escrita e não aplicada.

## Convenções

- **ESM** em todo lugar, paths relativos com extensão `.js`.
- **Nomes**: funções e variáveis em inglês na maior parte do código (`plantTree`, `completeMission`); trechos mais novos usam português (`devolverFoco`). Interface e comentários sempre em português.
- **Event bus** para acoplamento de "notificação" (módulo A avisa, módulo B reage). Imports diretos só para contratos síncronos (`MiniGames.open()` chamado direto).
- **localStorage** é a fonte primária (chave `ecoverse_save_v6`). O progresso dos quizzes ODS vive dentro desse mesmo save, e não em chave separada, pra subir junto na sincronização. Quando o Supabase está configurado, `services/sync.js` faz upsert com debounce de 2s sem alterar o localStorage. O upsert só acontece depois de uma leitura bem-sucedida da linha daquela conta: com rede ruim, gravar sem ter lido substituiria progresso que só existe na nuvem.
- **Dono do save**: `ecoverse_save_v6_conta` guarda o id da conta que sincronizou com o save. Se outra conta entra no mesmo navegador, o jogo volta ao começo antes de ler a nuvem, e os recordes que cada minigame guarda à parte (chaves `m1_`, `m2_`, `m6v2_` e parecidas) saem junto. Save sem dono é de quem jogou sem conta: se tiver progresso que a conta ainda não tem, o jogo pergunta antes de juntar. Ao sair da conta com a última gravação confirmada, o navegador volta ao começo e fica sem dono, para a próxima pessoa. Tudo isso fica em `reconcileFromCloud()` (`main.js`) e em `signOut()` (`modules/auth-ui.js`).
- **Janelas**: abra e feche sempre por `openModal()` e `closeModal()` em `main.js`. Elas cuidam do foco: ele entra na janela ao abrir, o Tab circula só dentro dela e, ao fechar, volta para o botão de origem.
- **`persist()`** em `main.js` é o caminho para gravar depois de uma jogada: salva local e agenda o sync. Não chame `Sync.scheduleSync()` de novo depois dele. Quando o estado muda por fora do jogo, pela nuvem ou pela troca de conta, `refreshProgressView()` e o tempo real gravam só no navegador, com `saveState()`.
- **Formato na nuvem**: `toCloudSnapshot()` em `store/state.js` é a única definição do progresso em snake_case. O sync e a exportação LGPD usam a mesma função.

## Build

`vite.config.js` separa `globe.gl` em chunk próprio (lazy-load via `import('globe.gl')` em `main.js`), e cada minigame vira um chunk por causa do `import()` do registro. Números do build, comprimidos:

| Arquivo | gzip | Quando carrega |
| --- | --- | --- |
| `index.html` | ~10 KB | sempre |
| `index.css` | ~13 KB | sempre |
| chunk do app | ~40 KB | sempre |
| chunk do Supabase | ~56 KB | durante a tela de carregamento, se o login estiver configurado, para conferir se há sessão |
| chunk do globo | ~274 KB | durante a tela de carregamento, pedido desde o HTML |
| `gamekit` | ~6 KB | com o primeiro minigame feito em cima dele |
| chunk de um minigame | 4 a 10 KB, mais o CSS dele | quando o card da missão abre |
| biomas (cenas e painel) | ~6 KB, mais o CSS | ao abrir o painel ou começar uma missão |
| EcoLab (catálogo, painel e experimento) | ~13 KB, mais o CSS | ao abrir o laboratório |
| fonte Outfit | 32 KB (WOFF2, sem gzip) | sempre, do próprio site |
| sprites de um minigame | 4 a 65 KB cada (WebP) | quando o card da missão abre |
| foto de uma missão | 75 a 155 KB (JPEG de 840 × 480, sem gzip) | ao abrir o card daquela missão |

O globo carrega Three.js junto e por isso pesa. Fica fora do caminho crítico de propósito: a tela de carregamento aparece antes, e o download acontece enquanto ela está visível.

Esses valores mudam a cada alteração de conteúdo ou dependência. Se precisar do número atual, rode `npm run build` e leia a saída, que é a fonte de verdade.

Target ES2020. Cobre 95%+ dos navegadores atuais.

## Offline

`public/sw.js` só é registrado no build de produção. Na instalação, ele guarda a página e todo o JavaScript e CSS do build (cache `ecoverse-v3`). A lista vem de `offline.json`, que o `vite.config.js` gera a cada build, e inclui o globo e o código de todos os minigames. Logo, ícones e a textura do globo carregam antes de o service worker assumir a página na primeira visita; por isso, com o globo na tela, a página manda para ele a lista do que baixou, e ele guarda o que for imagem, fonte ou manifesto do site. Alguns segundos depois de o globo aparecer, a página baixa em segundo plano os sprites dos jogos, um jogo por vez, e eles também ficam guardados; quem ligou a economia de dados fica de fora. Assim, depois da primeira visita completa, o site abre e as missões rodam sem internet.

Com rede, a página vem sempre do servidor; JS e CSS com hash saem do cache; imagens saem do cache e se atualizam em segundo plano. Login, ranking e sincronização dependem de conexão.

Ao mudar a estratégia de cache, troque o nome do cache em `sw.js` para o navegador descartar o antigo.

## Rotina de manutenção

Fora das três camadas da aplicação existe uma função serverless em `api/keep-alive.js`, publicada junto com o site. Ela não faz parte do produto: só executa uma consulta de leitura diária no banco para evitar que o plano gratuito pause o projeto por inatividade. O agendamento fica no bloco `crons` do `vercel.json`, e o detalhe de por que isso é necessário está em [`supabase/README.md`](../supabase/README.md).
