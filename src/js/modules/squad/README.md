# EcoSquad (protótipo)

Painel da turma com uma turma de demonstração. A proposta inteira está em
`docs/ecosquad-proposta.md`. Só aparece com `?squad=1` no endereço; sem isso,
nenhum arquivo desta pasta (fora `chave.js`) é baixado.

| Arquivo | O que faz |
|---|---|
| `chave.js` | Liga e desliga o protótipo pela aba (`?squad=1` e `?squad=0`) |
| `metas.js` | Contas do painel, sem DOM, no formato de `painel_da_turma()` |
| `demo.js` | A turma de demonstração: `painel(estado)` e `relatorio(estado)` |
| `aula.js` | O roteiro da aula de 50 minutos e as contas do relógio |
| `painel.js` | A janela, com as abas Turma, Professor e Aula de 50 minutos |

Nada aqui usa a rede. Para ligar o EcoSquad de verdade, `demo.js` dá lugar a
uma fonte que chama `painel_da_turma()` e `relatorio_da_turma()` no Supabase e
devolve os mesmos formatos; `painel.js` não muda. Num produto de verdade, a aba
Professor só existe para a conta que criou a turma.

O relógio e as etapas marcadas ficam em `sessionStorage`
(`ecoverse_squad_aula`) e somem quando a aba do navegador fecha.

Testes: `tests/unit/squad.test.js` e `tests/e2e/squad.spec.js`.
