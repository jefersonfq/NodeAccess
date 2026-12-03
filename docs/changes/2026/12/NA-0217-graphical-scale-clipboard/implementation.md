# NA-0217 — Registro da implementação

## Pedido e objetivo

O responsável testou VNC e RDP em produção (2026-12-02). A sessão fica em pé, mas a tela fica pequena, não acompanha janela nem tela cheia, e o envio do clipboard não funciona. Pedido: resolver para VNC e RDP, ativar logs e estudar o guacd para validar.

## Implementação

Base `794eae939b94a99d9041c971f4b9511d4d19420f`.

- Laboratório (`.tmp/NA-0217/lab`, fora do Git): imagem `nodeaccess-graphical-lab:na0217` derivada da fixture do NA-0069 com TigerVNC, xrdp + Xorg (xorgxrdp), xclip e xev; guacd igual ao de produção (1.6.0) com `LOG_LEVEL=debug`. Scripts: `probe.cjs` (protocolo guacd direto), `keyprobe.cjs` (teclas vistas pelo X remoto) e `browser-lab.cjs` (tela real no Chromium, REST simulado e WebSocket ligado ao guacd do laboratório). Logs de produção consultados só por eventos e tamanhos, sem conteúdo de sessão.
- `graphical-guacd-client.ts`: com Ctrl/Cmd, letras saem em minúscula (maiúscula só com Shift).
- `graphical-paste-shortcut.ts` (novo): Ctrl+V, Shift+Insert e Cmd+V deixam o navegador disparar `paste`, enviam o texto local ao guacd e só então repetem o atalho (120 ms depois no RDP). Sem `paste` em 300 ms, tenta `navigator.clipboard.readText()`; se negado, avisa e repete só o atalho. A tecla solta do atalho é engolida para não duplicar.
- `GraphicalSessionView.vue`: usa a classe acima no `keydown`/`keyup`/`paste`; zera no blur e ao sair.

## Validação

Ran:

- Laboratório antes: Ctrl+V não entrega nos quatro servidores (só teclas, `V` maiúsculo); botão e remoto → navegador entregam.
- Depois: Ctrl+V entrega o texto no x11vnc e no RDP Xorg, inclusive sem permissão de leitura do clipboard (via evento `paste`); sequência Ctrl, clipboard, `v`.
- `xev`: Ctrl + `V` chega como Ctrl+Shift+V em x11vnc, RDP Xorg e RDP→VNC; Ctrl + `v` chega como Ctrl+V.
- Tamanho: RDP Xorg 1492x840 → 1112x620 (janela) → 1790x990 (tela cheia), imagem ocupando todo o espaço; VNC fixo 1024x768 ajustado à altura sem distorção.
- Vitest completo: 398 arquivos e 5077 testes PASS (34 arquivos MySQL pulados localmente); typecheck do frontend e `lint:changed` PASS.
- Validação independente em `ae8fdc2e4`: PASS_WITH_WARNINGS. Corrigidos: tecla engolida que podia ficar pendente (macOS sem keyup do V com Cmd; CapsLock) e modificador solto antes da repetição (Ctrl é pressionado de novo só para o atalho).

- Sonar local em `11ac62c77` (relatório privado `.sonar-reports/validation-1796253055409-…`): Quality Gate OK (cobertura nova no servidor 84,4%, 0 violações novas, duplicação 0,08%), análise verificada, 0 achados inesperados. Falhou a cobertura local do diff: 77,8% (64/83 linhas; a ligação na tela não é carregada por teste). Também `REVIEW_SOURCE_CHANGED`, já visto no NA-0178 como limitação do ambiente local (sem divergência nas 235 fontes revisadas). Correção: a ligação foi movida para `createSessionPasteShortcut` com testes (46/46) e o laboratório repetido (x11vnc e RDP Xorg PASS).

- Sonar local em `94bf27e2f`: cobertura do diff 84,9% (71/86) PASS; Quality Gate OK (cobertura nova 84,5%, 0 violações novas, duplicação 0,08%); análise verificada. Única falha: `REVIEWED_FINDINGS_NOT_VERIFIED` / `REVIEW_SOURCE_CHANGED` (limitação do ambiente local, como no NA-0178): registrada como bloqueio local, não como aprovação; o `sonar-real` do CI é a verificação remota.

- CI do PR #106 em `0a1692d75`: obrigatórios PASS exceto `sonar-real` com `REVIEW_SOURCE_CHANGED` (não era só ambiente local): o falso positivo revisado SQ-0240 (Web:S6843, canvas `role="application"`) está preso ao hash de `GraphicalSessionView.vue`. Trecho idêntico, deslocado 2010–2027 → 2030–2047; atualizados só faixa e `sourceSha256`, com `docs/sonarqube/validation-NA-0217.md` e revisão independente PASS_WITH_WARNINGS (avisos de redação, corrigidos).

- CI do PR #106 em `4ef5ef8ce`: obrigatórios PASS, inclusive `sonar-real`. Merge `cd7754b65c93e8bd5b874b1a9dd504153617e058`.
- Deploy em 2026-12-02 (operação `/opt/nodeaccess/maintenance/NA-0217-deploy-202612022223`): imagem `nodeaccess-frontend:2.2.0-na0217.1` `sha256:57d32c6ba60e8eb2eacd623e628d5d325e6cf5f58e46810a4c14fe3fe39cbda2`, construída do `master` `cd7754b6`. Preflight, backup (dump 2,9 MB) e apply PASS; só o `frontend` trocado; api, ssh-gateway, mysql, redis e guacd não recriados. Site 200 servindo `2.2.0-na0217.1`; `/health/ready` ok.
- Fixture de teste da VPS trocada (aprovado pelo responsável): `na0209-test-desktop` removido e a imagem antiga apagada; `na0217-test-desktop` (imagem do laboratório) na mesma rede interna, mesmo IP `172.18.0.8` e alias `na-test-desktop`, sem portas publicadas, `--restart no`, 1 GB/1 CPU. VNC x11vnc 5900 (fixo), TigerVNC 5901, RDP 3389 com Xorg (usuário `lab`, senha nova aleatória fora do Git). O x11vnc não subiu na primeira partida (corrida com o Xvfb na VPS); iniciado à mão e o entrypoint do laboratório corrigido para esperar o display.

## Recuperação

Reverter o PR; só frontend.

## Pendências

- Homologação do responsável em produção: Ctrl+V em VNC e RDP, Ctrl+C/Ctrl+A no remoto, redimensionamento RDP com a fixture nova.
- Remover a fixture `na0217-test-desktop` e `/opt/nodeaccess/maintenance/NA-0217-test-desktop` após a homologação; a pasta `NA-0209-rdp-vnc-test` (com `prod-guacd.tar.gz`) continua na VPS aguardando decisão.
- Frente futura: redimensionamento VNC (guacd/libvncclient) e Cmd+V no macOS.

## Diário de interações

### 2026-12-02T18:30:00-03:00 — Abertura e diagnóstico

Pedido do responsável após o teste em produção. Laboratório montado, causa do clipboard isolada no frontend (atalho bloqueado e letra maiúscula) e tamanho medido por servidor.

### 2026-12-02T22:30:00-03:00 — Merge, deploy e fixture

Responsável aprovou merge e deploy e a troca da fixture. PR #106 mergeado, frontend publicado e fixture trocada; laboratório local e ACL temporária do Docker removidos.
