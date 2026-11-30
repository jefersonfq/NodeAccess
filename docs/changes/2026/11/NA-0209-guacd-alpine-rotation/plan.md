---
change_id: NA-0209
title: Reconstruir o guacd após rotação de pacotes do Alpine (GLib edge e FreeRDP 3.33.1)
type: fix
status: ready-for-tests
created_at: 2026-11-30T10:20:00-03:00
base_branch: master
base_sha: 4babfbf702e17bb10e647726baf10143d3fa0c6b
branch: fix/NA-0209-20261130-guacd-alpine-rotation
owner: Jeferson Quintana
planner: claude-code
risk: medium
issue: null
---

# NA-0209 — Reconstruir o guacd após rotação de pacotes do Alpine

## Contexto e situação anterior

`docker/guacd.Dockerfile` fixa pacotes por versão exata. Em 2026-11-29/30 o Alpine retirou `glib-2.90.1-r0` do edge (404; edge publica `2.90.2-r0`) e `freerdp-dev`/`freerdp-libs` `3.32.2-r0` do 3.24 (agora `3.33.1-r0`). Nenhum build novo do guacd conclui, inclusive a partir do `master` (check `upgrade-restore` do #95). A imagem em produção não é afetada.

## Problema e objetivo

Restaurar o build reprodutível do guacd com pacotes oficiais atuais, preservando o backport GUACAMOLE-2328 e o comportamento de RDP/VNC/SSH.

## Escopo

- GLib edge `2.90.2-r0` (SHA256 `5a41e523…27e5`, idêntico em três espelhos oficiais; instalação sem `--allow-untrusted`).
- FreeRDP `3.33.1-r0` em build e runtime (mesma revisão, como exige o README).
- `docker/guacd/README.md` com proveniência atualizada.
- Tag `nodeaccess-guacd:1.6.0-1` mantida (precedente NA-0181/NA-0185).

Fora do escopo: atualizar Guacamole, remover o backport, mudar adapter/decoder, publicar na VPS.

## Critérios de aceitação

- [x] Imagem constrói do zero com os pins novos; patch do backport aplica sem fuzz.
- [x] Prova real RDP (TLS via FreeRDP), VNC e SSH com pintura PNG e guacd sem asserção/queda.
- [x] Políticas de imagem e scanner oficial sem achado novo não revisado.
- [ ] CI do PR com `upgrade-restore` e checks obrigatórios PASS.

## Estratégia técnica

Atualizar os três pins, construir localmente, rodar `.tmp/NA-0209/guacd-protocol-smoke.cjs` contra a fixture `nodeaccess-graphical-fixture:na0069` (xrdp TLS + x11vnc) e um OpenSSH descartável fixado por digest, em rede Docker isolada, com as mesmas restrições de runtime de produção.

## Riscos e mitigações

FreeRDP 3.33 pode mudar inicialização; o backport cobre FreeRDP >= 3.31 e a prova RDP real detecta a asserção conhecida. GLib nova afeta renderização do terminal (pango/cairo); coberto pelo caso SSH. Não equivale a homologação Windows/NLA, áudio ou impressão.

## Matriz de testes e evidências

Build local; prova de protocolos; `scripts/security/*image-policy.test.mjs`; CI (`upgrade-restore` constrói e escaneia). Evidências em `.tmp/NA-0209/`.

## Baseline

`master` `29b930462`: build do guacd falha (`freerdp-dev=3.32.2-r0` indisponível; GLib 2.90.1 404). Sem imagem baseline construível; controle histórico em `docs/changes/2026/10/NA-0069-release-integration/guacd-runtime-evidence.md`.

## Rollback ou recuperação

Reverter o commit; a imagem em produção continua a anterior. Novos builds voltariam a falhar até nova fixação.

## Mudanças de escopo e decisões

Nenhuma.

## Aprovação

- Decisão: `GO`
- Usuário aprovou abrir a frente do guacd em 2026-11-30 ("pode ser sim").
