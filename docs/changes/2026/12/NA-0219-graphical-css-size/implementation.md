# NA-0219 — Diário de implementação

## Resumo

- 2026-12-03 ~10:40 -03:00: o responsável relatou que o RDP preenche o quadro (NA-0218), mas a tela "tenta ajustar e volta"; depois esclareceu que o desktop fica pequeno dentro da mesma tela. Pediu para responder em pt-BR.
- Investigação: logs do guacd/gateway/xrdp em produção, laboratório (resize por `reconnect` funciona direto no guacd e no navegador). Log `rdpDebug=1` do responsável mostrou área 1414x556 e pedido 2828x1112 (escala 2x); xrdp criou a sessão em 2828x1112. Causa: multiplicação pelo `devicePixelRatio` com servidores que ignoram DPI.
- Decisão (responsável, 2026-12-03): abrir NA-0219 e corrigir de ponta a ponta (merge e deploy).
- Feito: `resolveGuacdDisplayMetrics` em pixels CSS e DPI 96; chamadas ajustadas; teste atualizado; SQ-0240 com faixa/hash revalidados.

## Validações executadas

- Vitest `graphical-guacd-client.test.ts` + `graphical-paste-shortcut.test.ts`: 46/46 PASS; typecheck do frontend PASS; `lint:changed` (com worktree) PASS.
- Laboratório Playwright (RDP xrdp/Xorg, `reconnect`, tela real): escalas 1, 1,1 e 2 → conexão 1359x764@96; servidor 1356x764 e, em tela cheia, 1626x900 nas três escalas; capturas mostram o conteúdo no mesmo tamanho relativo.

- Sonar local em `7c286cc94`: Quality Gate OK (cobertura nova 84,5%, 0 violações, duplicação 0,08%), análise e revisões verificadas (SQ-0240 conferido). Falhou a cobertura local do diff: 0% (1/1 linha nova sem teste, a chamada em `updateDisplaySize` na tela). Correção: teste de montagem da tela (`graphical-session-display-size.test.ts`) com escala 2x, que falharia com o código antigo (2828x1112).
- Revisão independente do diff e do SQ-0240: PASS_WITH_WARNINGS (aviso: nitidez em HiDPI, já aceita).

## Limitações

- Sem teste em Windows real; HiDPI fica levemente menos nítido.

## Próximo passo

Sonar local, revisão independente, PR, merge e deploy do frontend.
