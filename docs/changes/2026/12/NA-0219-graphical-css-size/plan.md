---
change_id: NA-0219
title: Sessão gráfica — tamanho remoto em pixels CSS (desktop não encolhe com zoom/HiDPI)
type: fix
status: in-development
created_at: 2026-12-03T11:00:00-03:00
base_branch: master
base_sha: 70db5d2be6cdc4da4f27da2c12ed54fbf058f30a
branch: fix/NA-0219-20261203-graphical-css-size
owner: Jeferson Quintana
planner: claude-code
risk: low
issue: null
---

# NA-0219 — Tamanho remoto em pixels CSS

## Contexto

Depois do NA-0218 (RDP preenche o quadro inteiro), o responsável relatou em produção (2026-12-03) que a sessão abre ocupando a tela e, quando o desktop chega, ele "fica pequeno dentro da mesma tela".

## Diagnóstico

- Log de depuração do navegador (`rdpDebug=1`): área visível 1414x556, tamanho pedido 2828x1112 (escala do navegador 2x).
- `resolveGuacdDisplayMetrics` multiplicava largura/altura pelo `devicePixelRatio` (limitado a 2) e mandava DPI 96×escala.
- xrdp (log do desktop de teste): sessão criada em 2828x1112. xrdp/Xorg e VNC ignoram o DPI; o desktop sai com o dobro de pixels e o navegador o reduz para caber, então ícones e textos aparecem pela metade. Com escala 1,1 (zoom de 110%) o efeito era menor (~90%).
- O guacd obedece corretamente (só redimensiona quando o navegador pede).

## Objetivo e escopo

- Pedir o tamanho remoto em pixels CSS da área visível, com DPI fixo em 96, em VNC e RDP.
- Fora do escopo: opção por host para nitidez HiDPI em Windows; troca de `resize-method`; redimensionamento remoto de VNC.

## Critérios de aceite

1. Com escala 1, 1,1 e 2, o tamanho pedido ao guacd é igual à área visível em pixels CSS e o DPI é 96.
2. Tela cheia continua redimensionando o remoto (RDP `reconnect`).
3. Testes unitários, typecheck, lint e Sonar (incluindo `sonar-real` do CI) passam.

## Abordagem

- `apps/frontend/src/services/graphical-guacd-client.ts`: `resolveGuacdDisplayMetrics(width, height)` sem `devicePixelRatio`; remove o campo `scale`.
- `GraphicalSessionView.vue`: as duas chamadas deixam de passar `window.devicePixelRatio`.
- Teste unitário atualizado e teste de montagem da tela com escala 2x.
- `docs/sonarqube/reviewed-false-positives.json`: SQ-0240 com faixa deslocada (2030–2047 → 2029–2046) e novo `sourceSha256`, trecho idêntico.

## Riscos

- Em telas HiDPI o navegador amplia a imagem do desktop: texto um pouco menos nítido. Aceito pelo responsável em 2026-12-03.
- Servidores Windows recebem DPI 96 em vez do DPI da tela: interface em 100%, ampliada pelo navegador.

## Testes

- Vitest dos dois arquivos da sessão gráfica; typecheck do frontend; `lint:changed`.
- Laboratório (`.tmp/NA-0217/lab`, guacd de produção, xrdp/Xorg, `resize-method=reconnect`) no Playwright com a tela real, escalas 1, 1,1 e 2, antes e depois da tela cheia.
- `npm run validate:sonar`.

## Reversão

Reverter o commit e redeployar a imagem anterior do frontend (`57d32c6b`, mantida na VPS).
