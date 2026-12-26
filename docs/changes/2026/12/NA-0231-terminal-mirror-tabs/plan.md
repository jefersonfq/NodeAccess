---
change_id: NA-0231
title: Limitar o espelhamento aos painéis visíveis e evitar perda de abas do terminal
type: fix
status: in-review
created_at: 2026-12-24T09:04:00-03:00
base_branch: master
base_sha: f550eb92f10708e4a26c895f8629c432e338f058
branch: fix/NA-0231-20261224-terminal-mirror-tabs
owner: jeferson
planner: Claude Code
risk: high
issue: null
---

# NA-0231 — Espelhamento e perda de abas

## Contexto e situação anterior

"Espelhar Entrada" enviava o texto a todas as sessões registradas, inclusive abas fora da divisão. Recarregar a página e fechar várias abas encerravam sessões sem perguntar.

## Problema e objetivo

Um comando podia rodar em servidor que não estava na tela, e sessões ativas se perdiam por engano. O espelhamento deve alcançar só o que está visível, e encerrar várias sessões deve pedir confirmação.

## Escopo

- Incluído: destinos do espelhamento, confirmação ao fechar várias abas, aviso ao recarregar ou sair, textos, testes e manual.
- Excluído: restaurar abas após recarga, janela separada, atalhos Ctrl+B e Ctrl+F, redesenho visual.

## Critérios de aceitação

- [x] Entrada espelhada chega somente aos painéis visíveis da divisão.
- [x] Recarregar com sessão ativa pede confirmação; cancelar preserva as abas.
- [x] Fechar várias abas com sessão ativa pede confirmação e informa a quantidade e os hosts.
- [x] Homologação humana, confirmada pelo usuário em 2026-12-24.

## Estratégia técnica

Lista de destinos vazia por padrão e atualizada de forma síncrona com a divisão. Somente frontend; WebSocket, SSH e autenticação intocados.

## Riscos e mitigações

| Risco | Impacto | Mitigação | Critério de parada |
|---|---|---|---|
| Quem usava o envio a abas ocultas deixa de tê-lo | Mudança de hábito | Texto do botão e manual explicam o novo alcance | Texto chegar a aba não visível |
| Aviso ao sair aparece em navegação externa do próprio NodeAccess | Um clique a mais | Só com sessão ativa | Aviso sem sessão ativa |

## Matriz de testes e evidências

| Critério | Teste | Ambiente | Evidência | Obrigatório |
|---|---|---|---|---|
| Espelhamento | Unitário e `test:terminal-split-layout:web` | Conexões simuladas | implementation.md | sim |
| Recarregar e fechar | `test:terminal-split-layout:web` | Conexões simuladas | implementation.md | sim |
| Área do terminal | `test:terminal-experience:web` | Conexões simuladas | implementation.md | sim |

## Baseline

Base f550eb92f10708e4a26c895f8629c432e338f058. Antes da mudança, com três painéis visíveis, quatro sessões receberam o texto.

## Rollback ou recuperação

Reverter o PR. Sem migração, dados ou configuração.

## Aprovação

- Decisão: `GO`
- Aprovado por: usuário, que pediu a correção destes dois itens
- Aprovado em: 2026-12-24
