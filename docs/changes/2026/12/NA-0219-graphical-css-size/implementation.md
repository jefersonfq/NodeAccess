# NA-0219 — Registro da implementação

## Pedido e objetivo

Homologação do NA-0218 (2026-12-03): o RDP preenche o quadro, mas o desktop "fica pequeno dentro da mesma tela". Corrigir de ponta a ponta (merge e deploy autorizados pelo responsável).

## Implementação

Base `70db5d2be6cdc4da4f27da2c12ed54fbf058f30a`. Diagnóstico: logs do guacd, do gateway e do xrdp em produção e o log `rdpDebug=1` do responsável (área 1414x556, pedido 2828x1112, escala 2x); o xrdp criou a sessão em 2828x1112. Causa: o tamanho remoto era multiplicado pelo `devicePixelRatio` e servidores que ignoram DPI (xrdp/Xorg, VNC) desenham a interface em tamanho normal numa área maior, que o navegador reduz.

- `graphical-guacd-client.ts`: `resolveGuacdDisplayMetrics(width, height)` em pixels CSS, DPI 96, sem o campo `scale`.
- `GraphicalSessionView.vue`: as duas chamadas deixam de passar `window.devicePixelRatio`.
- Testes: unitário atualizado; `graphical-session-display-size.test.ts` monta a tela com escala 2x.
- `docs/sonarqube/reviewed-false-positives.json`: SQ-0240 com faixa 2029–2046 e novo `sourceSha256` (trecho idêntico); `docs/sonarqube/validation-NA-0219.md`.

## Validação

Ran:

- Vitest `graphical-guacd-client.test.ts` + `graphical-paste-shortcut.test.ts`: 46/46 PASS; `graphical-session-display-size.test.ts`: 1/1 PASS (com o código antigo daria 2828x1112).
- Typecheck do frontend e `lint:changed` (com worktree) PASS.
- Laboratório Playwright (fora do Git, `.tmp/NA-0217/lab`; evidência manual): RDP xrdp/Xorg, guacd de produção, `resize-method=reconnect`, tela real; escalas 1, 1,1 e 2 → conexão 1359x764@96, servidor 1356x764 e 1626x900 em tela cheia nas três escalas; capturas com o conteúdo no mesmo tamanho relativo.
- Sonar local em `7c286cc94`: Quality Gate OK (cobertura nova 84,5%, 0 violações, duplicação 0,08%), análise e revisões verificadas (SQ-0240 conferido); cobertura do diff 0% (1 linha nova sem teste) → teste de montagem adicionado em `37cf25a75`.
- Validação independente do diff e do SQ-0240: PASS_WITH_WARNINGS (aviso: nitidez em telas HiDPI, aceita pelo responsável).

- Sonar local no SHA final `b24acf62e`: PASS (cobertura do diff 100%, 1/1; Quality Gate OK com cobertura nova 84,6%, 0 violações, duplicação 0,08%; revisões verificadas, 0 inesperados). Uma reexecução intermediária foi interrompida porque o HEAD mudou durante a análise.
- CI do PR #110 em `b24acf62e`: todos os checks PASS, inclusive `sonar-real` e `upgrade-restore`. Merge `50400799e9f54529c269373906de056064dc233e` (árvore idêntica à testada).
- Deploy em 2026-12-03 (operação `/opt/nodeaccess/maintenance/NA-0219-deploy-202612031530`): `nodeaccess-frontend:2.2.0-na0219.1` `sha256:8ba1646b0c73fa9053a30027567da5d9dcec627389b52639c07a9b0d3c1352cd`, construída do `git archive` do SHA testado (mesma árvore do merge); bundle da sessão gráfica sem `devicePixelRatio` (antes: 2 usos). Preflight, backup (dump 2,9 MB) e apply PASS; só o `frontend` trocado; api, ssh-gateway, mysql, redis e guacd não recriados. Site 200 servindo `2.2.0-na0219.1`; `/health/ready` 200.
- Homologação do responsável (2026-12-03): RDP acompanha o tamanho da janela e a tela cheia; colar da máquina local na sessão RDP (Ctrl+V) funciona. Laboratório com XFCE (fora do Git, `.tmp/NA-0219/lab`): Ctrl+V, botão "Enviar clipboard" e remoto → navegador colaram no Mousepad pelo RDP e pelo VNC.
- Desktop de teste em produção trocado por imagem com XFCE no RDP e no VNC (Xvfb 1600x900 + x11vnc); container isolado na rede interna, sem portas publicadas. A causa dos relatos de "colar não funciona" no teste anterior era o `xterm` da imagem antiga, que não cola da seleção CLIPBOARD.

Skipped: `test:terminal-experience:web` e `test:terminal-pty:real` (sem mudança no terminal de texto).

## Recuperação

Reverter o PR e recriar o `frontend` com a imagem anterior `sha256:57d32c6ba60e8eb2eacd623e628d5d325e6cf5f58e46810a4c14fe3fe39cbda2` (mantida na VPS).

## Pendências

- Botão "Enviar clipboard" ainda não opera na homologação do responsável (passa no laboratório); retomar em frente futura.
- VNC não ajusta a resolução remota: x11vnc recusa o resize ("resize prohibited") e o guacd 1.6 não envia SetDesktopSize ao TigerVNC ("Screen data has not been initialized"). Candidata a frente própria.
- Quadriculado inicial no RDP após reconexão de resize; avaliar `display-update` em frente futura.
- Remover, com autorização, o desktop de teste da VPS (`na0219-test-desktop`, pastas de manutenção NA-0217/NA-0219 e imagem antiga sem tag) e o laboratório local.
- Opção por host para nitidez HiDPI em Windows: fora do escopo.

## Diário de interações

### 2026-12-03T10:40:00-03:00 — Diagnóstico

Responsável relatou que a tela "tenta ajustar e volta" e, com o log `rdpDebug=1`, que o desktop fica pequeno na mesma tela. Logs de produção e laboratório isolaram a multiplicação pela escala do navegador. Pediu respostas em pt-BR.

### 2026-12-03T11:00:00-03:00 — Correção

Responsável aprovou abrir a NA-0219 e corrigir de ponta a ponta. Correção, testes, laboratório, revisão independente e Sonar executados.

### 2026-12-03T12:35:00-03:00 — Merge e deploy

Sonar local e CI PASS no SHA final; PR #110 mergeado e frontend publicado. Aguarda homologação do responsável.

### 2026-12-03T16:30:00-03:00 — Homologação e encerramento

Responsável homologou o RDP (tamanho e tela cheia) e o colar com Ctrl+V; "Enviar clipboard" e resize do VNC ficam para frente futura. Pediu para encerrar e commitar o pendente antes de iniciar nova frente. Registro, planilha de metas (META-055) e PR documental.
