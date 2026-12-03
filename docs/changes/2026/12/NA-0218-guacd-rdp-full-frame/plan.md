---
change_id: NA-0218
title: guacd — RDP com áreas sem pintar (último quadro com FreeRDP 3) e BusyBox CVE-2026-140044
type: fix
status: merged
created_at: 2026-12-03T07:00:00-03:00
base_branch: master
base_sha: 478361d82c841777833792c321b4360c121d701a
branch: docs/NA-0218-20261203-deploy-record
owner: Jeferson Quintana
planner: claude-code
risk: medium
issue: null
---

# NA-0218 — RDP com áreas sem pintar

## Contexto e situação anterior

Na homologação do NA-0217 (2026-12-02), a sessão RDP de teste em produção mostrou só partes da janela remota (cantos e linhas digitadas); o resto ficava preto (captura do responsável em `imgs_debug/`). Reproduzido no laboratório do NA-0217.

## Diagnóstico

- O guacd não envia as áreas: o frontend recebe só os quatro blocos 64x64 dos cantos e faixas pretas.
- O servidor remoto tem a tela correta (captura direta do X) e o próprio guacd também (um segundo usuário recebe o quadro completo).
- Imagem oficial Apache 1.6.0 e `latest` (FreeRDP 2.11) pintam tudo; a nossa 1.6.0 e o `main` (1.6.1) com FreeRDP 3.33 não. Parâmetros de cache, GFX, cor e resize não mudam nada.
- Causa: em `display-flush.c`, quando o buffer da camada é trocado (o FreeRDP 3 entrega/realoca o buffer GDI), o guacd copia o buffer pendente inteiro para o "último quadro", mas só a área suja é enviada. Regiões uniformes iguais ao conteúdo inicial do buffer (janelas brancas) nunca são transmitidas.

## Problema e objetivo

Sessões RDP devem mostrar a tela completa desde a conexão e após redimensionar, sem regressão em VNC/SSH.

## Escopo

- `docker/guacd/na0218-last-frame.patch` (novo), aplicado com SHA256 e sem fuzz no `docker/guacd.Dockerfile`.
- BusyBox 1.37.0-r32 no runtime (CVE-2026-140044 High, publicada após o NA-0209; bloqueava o scan da imagem).
- README do guacd e teste de política que confere os patches.
- OpenSSL 3.5.10-r0 no build/runtime do guacd (revisão anterior retirada do Alpine).
- Excluído: troca de versão do guacd/FreeRDP, frontend, backend.

## Critérios de aceitação

- [x] RDP Xorg: quadro inicial e após tela cheia completos no navegador (harness de laboratório).
- [x] Smoke real RDP TLS/VNC/SSH do NA-0209 PASS, sem asserção do guacd.
- [x] `security:images` do guacd PASS.
- [x] CI do PR (todos os checks, inclusive `upgrade-restore`).
- [ ] Homologação do responsável em produção.

## Estratégia técnica

No ramo de realocação do último quadro, não copiar o buffer pendente: começar vazio e marcar a camada inteira como suja para o próximo quadro, que só envia o que difere. O patch não força um quadro novo: em tela totalmente parada o reenvio espera a próxima atividade (ponteiro, cursor ou atualização remota); o frontend já envia movimentos de despertar ao conectar RDP.

## Riscos e mitigações

| Risk | Impact | Mitigation | Stop criterion |
|---|---|---|---|
| Reenvio do quadro após troca de buffer | Um quadro completo a mais por troca (conexão/resize) | Só ocorre na troca; envia apenas diferenças | Latência perceptível no laboratório |
| Patch local em código Apache | Manutenção | SHA256, sem fuzz, README, reavaliar a cada atualização | Upstream publicar correção |
| Deploy do guacd | Derruba sessões gráficas abertas | Janela combinada com o responsável; rollback para a imagem anterior | — |

## Matriz de testes e evidências

| Criterion/risk | Test/harness | Environment | Evidence | Required |
|---|---|---|---|---|
| Quadro completo RDP | `.tmp/NA-0217/lab/rec.cjs`, `browser-lab.cjs` | WSL | Ran: 6 preenchimentos brancos; capturas completas | yes |
| Regressão protocolos | `.tmp/NA-0209/guacd-protocol-smoke.cjs` | WSL | Ran: PASS | yes |
| Imagem | `security:images`, `guacd-image-policy.test.mjs` | WSL | Ran: PASS | yes |
| Sonar | — | — | Skipped (sem código de aplicação; patch C no build da imagem) | no |

## Baseline

`master` `478361d8`: imagem `nodeaccess-guacd:1.6.0-1` local `6d543e76…` (produção `cc59cc0d…`) com áreas RDP sem pintar.

## Rollback ou recuperação

Recriar o `guacd` com a imagem anterior (`cc59cc0d…`, mantida na VPS) e reverter o PR.

## Mudanças de escopo e decisões

- 2026-12-03: BusyBox incluído porque o scan da imagem (gate de release) falhava por CVE nova; sem ele a imagem não seria publicável.
- A implementação entrou pelo PR #108 (branch `fix/NA-0218-20261203-guacd-rdp-full-frame`, merge `859855fd`); o campo `branch` aponta para a branch do registro porque a governança exige a branch atual.
- 2026-12-03: o responsável aprovou merge e deploy imediato.
- 2026-12-03: OpenSSL 3.5.9-r1 → 3.5.10-r0 (build e runtime) porque o Alpine retirou a revisão fixada e o build limpo falhava (`upgrade-restore`); correção necessária para publicar a imagem.

## Aprovação

- Decisão: `GO`.
- O responsável pediu para avaliar a captura e autorizou simulação e logs (2026-12-03); deploy só após confirmação.
