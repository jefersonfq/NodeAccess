---
change_id: NA-0231
title: Limitar o espelhamento aos painéis visíveis e evitar perda de abas do terminal
type: fix
status: in-development
created_at: 2026-12-24T09:04:00-03:00
base_branch: master
base_sha: f550eb92f
branch: fix/NA-0231-20261224-terminal-mirror-tabs
owner: unassigned
planner: Claude Code
risk: high
issue: null
---

# NA-0231 — Espelhamento e perda de abas

## Contexto e problema

- "Espelhar Entrada" enviava o texto a todas as sessões registradas, inclusive abas fora da divisão: um comando podia rodar em servidor que não estava na tela.
- Recarregar a página encerrava todas as sessões sem aviso. "Fechar outras", "à direita" e "todas" encerravam sem confirmação.

## Escopo

- Incluído: destinos do espelhamento, confirmação ao fechar várias abas, aviso ao recarregar ou sair, textos, testes e manual.
- Excluído: restaurar abas após recarga, janela separada, atalhos Ctrl+B e Ctrl+F, redesenho visual e sugestões de `docs/analise_lucien`.

## Critérios de aceitação

- [x] Entrada espelhada chega somente aos painéis visíveis da divisão.
- [x] Recarregar com sessão ativa pede confirmação; cancelar preserva as abas.
- [x] Fechar várias abas com sessão ativa pede confirmação e informa a quantidade e os hosts.
- [ ] Homologação humana.

## Estratégia, riscos e reversão

Lista de destinos vazia por padrão e atualizada de forma síncrona com a divisão. Somente frontend; WebSocket, SSH e autenticação intocados. Risco: quem dependia do envio a abas ocultas deixa de tê-lo (intencional). Reversão: desfazer o diff da branch; sem dados ou migrações.

## Aprovação

- Decisão: GO, pedido do usuário em 2026-12-24 para corrigir estes dois itens; redesenho visual adiado.
