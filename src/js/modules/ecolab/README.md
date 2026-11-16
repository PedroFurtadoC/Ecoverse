# EcoLab

Laboratório com nove experimentos sobre resíduos, aberto pelo menu (🧪 EcoLab). Cada experimento roda no mesmo shell dos minigames (carregamento, abertura, pausa e resultado), mas não gasta energia nem dá moedas: vale de 1 a 3 estrelas, guardadas só no save local. O primeiro vem aberto; cada um dos outros abre quando o anterior tem pelo menos uma estrela.

| Arquivo | O que faz |
|---|---|
| `catalogo.js` | Todo o conteúdo: textos, itens, alvos, passos, situações, aprendizado, ODS e as fontes. |
| `progresso.js` | Estrelas, desbloqueio e gravação no save. |
| `painel.js` | Registra os experimentos no orquestrador e desenha os cartões do painel. |
| `experimento.js` | A classe `Experimento`, que monta uma das três mecânicas. |
| `icones.js` | Ícones em SVG para destinos e itens sem sprite. |
| `../../../css/components/ecolab.css` | Estilo do painel e da bancada. |

## As três mecânicas

- **classificar**: um item por vez; o jogador escolhe o alvo (botão ou tecla de 1 a 9). Errar conta um erro, mostra o destino certo com a explicação e deixa tentar de novo. Com `umPorAlvo`, cada alvo recebe um item só.
- **ordenar**: os passos chegam embaralhados (nunca na ordem certa) e o jogador escolhe o próximo até montar a trilha. Tab e setas andam pelos cartões.
- **decidir**: uma situação por vez, com 2 ou 3 opções. Nenhuma é proibida: cada uma soma o `rastro` dela no medidor.

Estrelas: `estrelasPorErros` (classificar e ordenar) e `estrelasPorRastro` (decidir).

## Como acrescentar um experimento

1. Acrescente um objeto em `EXPERIMENTOS`, no `catalogo.js`, com `id`, `titulo`, `tema`, `mecanica`, `objetivo`, o conteúdo da mecânica (`alvos` e `itens`; `passos`; ou `medidor` e `situacoes`) e `aprendizado` (`problema`, `saida`, `ods`). Toda afirmação factual precisa de fonte anotada no topo do arquivo.
2. Sprite só dos que existem em `design/sprites-recortados/`; o manifesto do experimento os pega sozinho do catálogo. Alvo sem sprite ganha um ícone em `icones.js`, com o mesmo nome do `id`.
3. Rode `npm test` (o `tests/unit/ecolab.test.js` confere o catálogo) e `npx playwright test ecolab`: o teste "os nove experimentos" passa a jogar o novo também.

A ordem da lista é a ordem de desbloqueio. Não troque o `id` de um experimento que já está no ar: ele é a chave das estrelas no save.
