---
change_id: NA-0219
title: Sessão gráfica — tamanho remoto em pixels CSS (desktop não encolhe com zoom/HiDPI)
type: fix
status: closed
created_at: 2026-12-03T11:00:00-03:00
base_branch: master
base_sha: 70db5d2be6cdc4da4f27da2c12ed54fbf058f30a
branch: docs/NA-0219-20261203-homologation-close
owner: Jeferson Quintana
planner: claude-code
risk: low
issue: null
---

# NA-0219 — Tamanho remoto em pixels CSS

## Contexto e situação anterior

Depois do NA-0218 (RDP preenche o quadro inteiro), o responsável relatou em produção (2026-12-03) que a sessão abre ocupando a tela e, quando o desktop chega, ele "fica pequeno dentro da mesma tela".

## Diagnóstico

- Log de depuração do navegador (`rdpDebug=1`): área visível 1414x556, tamanho pedido 2828x1112 (escala do navegador 2x).
- `resolveGuacdDisplayMetrics` multiplicava largura/altura pelo `devicePixelRatio` (limitado a 2) e mandava DPI 96×escala.
- xrdp (log do desktop de teste): sessão criada em 2828x1112. xrdp/Xorg e VNC ignoram o DPI; o desktop sai com o dobro de pixels e o navegador o reduz para caber. Com escala 1,1 o efeito era menor (~90%).
- O guacd obedece corretamente (só redimensiona quando o navegador pede).

## Problema e objetivo

Pedir o tamanho remoto em pixels CSS da área visível, com DPI fixo em 96, em VNC e RDP, para o desktop aparecer no tamanho normal com qualquer zoom ou escala de tela.

## Escopo

- `apps/frontend/src/services/graphical-guacd-client.ts`, `apps/frontend/src/views/GraphicalSessionView.vue` e testes.
- `docs/sonarqube/reviewed-false-positives.json` (SQ-0240 deslocado) e `docs/sonarqube/validation-NA-0219.md`.
- Fora do escopo: opção por host para nitidez HiDPI em Windows; troca de `resize-method`; redimensionamento remoto de VNC.

## Critérios de aceitação

- [x] Com escala 1, 1,1 e 2, o tamanho pedido ao guacd é igual à área visível em pixels CSS e o DPI é 96.
- [x] Tela cheia continua redimensionando o remoto (RDP `reconnect`).
- [x] Testes unitários, typecheck e lint passam.
- [x] Sonar local e CI do PR (inclusive `sonar-real`) passam.
- [ ] Homologação do responsável em produção.

## Estratégia técnica

`resolveGuacdDisplayMetrics(width, height)` devolve a área em pixels CSS (mínimo 320x240) e DPI 96; as duas chamadas da tela deixam de passar `window.devicePixelRatio`. Teste unitário atualizado e teste de montagem da tela com escala 2x.

## Riscos e mitigações

| Risk | Impact | Mitigation | Stop criterion |
|---|---|---|---|
| Telas HiDPI | Texto remoto um pouco menos nítido (navegador amplia) | Aceito pelo responsável; opção por host em frente futura | Reclamação de legibilidade |
| Servidores Windows | Recebem DPI 96 (interface em 100%) | Navegador amplia; tamanho correto | — |
| Deploy do frontend | Recarrega a página das sessões abertas | Troca só o `frontend`; rollback para a imagem anterior | Frontend não saudável |

## Matriz de testes e evidências

| Criterion/risk | Test/harness | Environment | Evidence | Required |
|---|---|---|---|---|
| Métrica em pixels CSS | `graphical-guacd-client.test.ts`, `graphical-session-display-size.test.ts` | WSL | Ran: PASS | yes |
| Tamanho real e tela cheia | `.tmp/NA-0217/lab/fslab.cjs` (escalas 1/1,1/2) | WSL | Ran: PASS | yes |
| Qualidade | `validate:sonar`, CI `sonar-real` | WSL/CI | Ran localmente; CI no PR | yes |
| Terminal de texto | `test:terminal-experience:web` | — | Skipped (sem mudança no terminal) | no |

## Baseline

`master` `70db5d2b`: frontend `2.2.0-na0217.1` (`57d32c6b…`) pede 2828x1112@192 para uma área de 1414x556 com escala 2x.

## Rollback ou recuperação

Reverter o PR e recriar o `frontend` com a imagem anterior (`57d32c6b…`, mantida na VPS).

## Mudanças de escopo e decisões

- A implementação entrou pelo PR #110 (branch `fix/NA-0219-20261203-graphical-css-size`, merge `50400799`); o campo `branch` aponta para a branch do registro porque a governança exige a branch atual.
- 2026-12-03: teste de montagem da tela incluído porque a cobertura do diff local ficou em 0% (1 linha nova na tela).

## Aprovação

- Decisão: `GO`.
- O responsável aprovou abrir a NA-0219 e corrigir de ponta a ponta, com merge e deploy (2026-12-03).
