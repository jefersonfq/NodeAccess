---
change_id: NA-0233
title: Remover a SQLite das imagens do guacd e do agente TLS
type: security
status: in-review
created_at: 2026-12-26T16:58:09-03:00
base_branch: master
base_sha: 3d7bd8d6f3e152b02a5b3040589412b9f02554dd
branch: fix/NA-0233-20261226-remove-sqlite-images
owner: jeferson
planner: Claude Code
risk: medium
issue: null
---

# NA-0233 — Remover a SQLite das imagens

## Contexto e situação anterior

O `upgrade-restore` reprova todos os PRs por CVE-2026-154739 e CVE-2026-154740 na `sqlite-libs 3.55.0`, presente nas duas imagens. A versão mais nova da SQLite é a 3.55.0, também afetada.

## Problema e objetivo

Eliminar a biblioteca vulnerável sem aceitar risco e sem alterar os patches do guacd.

## Escopo

- Incluído: retirar `util-linux-login` do guacd (único que trazia a SQLite, via `liblastlog2`) e a SQLite com o módulo `_sqlite3` do Python do agente TLS; teste que impede a volta.
- Excluído: patches do guacd, versões do Guacamole, FreeRDP, libvncserver e Certbot; publicação em produção.

## Critérios de aceitação

- [x] As duas imagens não contêm a biblioteca SQLite, e a construção falha se ela voltar.
- [x] `guacamole-2328.patch` e `na0218-last-frame.patch` inalterados e aplicados.
- [x] RDP e VNC equivalentes à imagem anterior, inclusive a janela completa ao conectar.
- [x] Integração do agente TLS aprovada.
- [ ] Homologação humana de RDP e VNC.

## Estratégia técnica

O guacd não autentica usuários no sistema, então dispensa `login`, `su` e `lastlog2`. O Certbot e o gerenciador TLS não importam `sqlite3`.

## Riscos e mitigações

| Risco | Impacto | Mitigação | Critério de parada |
|---|---|---|---|
| Regressão gráfica | RDP ou VNC incompletos | Comparar as duas imagens no mesmo laboratório | Qualquer diferença funcional |
| Dependência oculta da SQLite | Falha do agente TLS | Teste de integração com emissão e renovação | Falha na integração |

## Baseline

Base `3d7bd8d6f`. `upgrade-restore` reprovado: 4 achados altos no guacd (2 já revisados) e 2 no agente TLS. Imagens de comparação: `nodeaccess-guacd:na0230` e `nodeaccess-tls-agent:na0230`.

## Matriz de testes e evidências

| Verificação | Resultado | Evidência |
|---|---|---|
| Política das imagens | PASS, 356 testes | `scripts/security/*.test.mjs` |
| Integração do agente TLS | PASS | `tools/tls/integration.cjs` |
| Protocolos RDP TLS, VNC e SSH | PASS | `implementation.md` |
| RDP e VNC no navegador, antes e depois | PASS | `implementation.md` |
| Grype nas duas imagens | PASS com dois falsos positivos revisados | `image-review.md` |
| Windows real e NLA | Não executado | Homologação do usuário |

## Rollback ou recuperação

Reverter o PR, marcar a imagem anterior com a tag em uso (localmente, `nodeaccess-guacd:na0230` como `1.6.0-1`) e recriar os contêineres. Não há mudança de dados.

## Aprovação

Decisão: GO_WITH_RISKS. O usuário autorizou em 2026-12-26 o commit, o PR, a renovação dos falsos positivos e a troca do guacd de desenvolvimento. Risco aberto: RDP em Windows real ainda não testado. Merge e publicação dependem de nova autorização.
