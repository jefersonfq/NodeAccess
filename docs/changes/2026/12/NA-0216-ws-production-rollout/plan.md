---
change_id: NA-0216
title: Levar a correção do ws (NA-0214) à produção — agente 2.1.1 e nova imagem do backend
type: chore
status: merged
created_at: 2026-12-02T16:47:00-03:00
base_branch: master
base_sha: 341dc147e2e0495b70fe0587321e90b9996876f4
branch: docs/NA-0216-20261202-deploy-record
owner: Jeferson Quintana
planner: claude-code
risk: medium
issue: null
---

# NA-0216 — Correção do ws em produção

## Contexto e situação anterior

O NA-0214 atualizou o ws para 8.23.1 (GHSA-37g9-w4hg-h9qr, esgotamento de memória) no repositório, mas a produção (NA-0210, imagem `2.2.0-na0210.1`) ainda roda o backend e os agentes 2.1.0 com o ws 8.22.0. O ws é dependência direta do agente; os agentes instalados só recebem a correção pela atualização automática se a versão subir.

## Problema e objetivo

Publicar em produção o backend e os agentes (Windows, Linux e macOS) gerados com o lock corrigido, sem mexer em banco, Redis ou guacd.

## Escopo

- `apps/agent/package.json` e a entrada do workspace no lock: versão 2.1.0 → 2.1.1.
- Rebuild assinado dos agentes Windows (editor R2 `96F033F1…`) e Linux/macOS (chave de release do NA-0212).
- Nova imagem do backend `2.2.0-na0216.1`, com os agentes embutidos; frontend mantém a imagem atual (sem mudança de runtime).
- Deploy na VPS com o mesmo procedimento do NA-0210: preflight, backup, apply e rollback.

Fora do escopo: mudanças de código, migração de banco, troca de frontend, mysql/redis/guacd.

## Critérios de aceitação

- [x] Testes do agente e Vitest sem regressão; `npm audit` 0.
- [x] Authenticode `Valid` no EXE, bandeja e MSI 2.1.1 com o editor R2; `validate-agents` PASS com a chave de release atual.
- [x] Imagem do backend construída a partir do `master` após o merge, com ws 8.23.1.
- [x] Na VPS: preflight, backup e apply PASS; health `ready` com a versão `2.2.0-na0216.1`; mysql, redis e guacd não recriados.
- [x] Manifesto do agente servido pela produção com a versão 2.1.1.

## Estratégia técnica

Mesmo fluxo do NA-0210/NA-0212: cópia do código-fonte no Windows a partir do SHA da branch, build assinado isolado, importação com `prepare-agents`, validação com `validate-agents`; depois do merge, imagem do backend a partir do `master`, envio por `docker save` e troca só dos serviços `api` e `ssh-gateway`.

## Riscos e mitigações

- Atualização automática dos agentes 2.1.0 para 2.1.1: os agentes de teste instalados com o pacote do NA-0212 confiam no editor R2 e na chave atual. Os instalados antes do NA-0212 recusam (esperado e documentado no NA-0212).
- Falha no deploy: rollback para o Compose ativo do NA-0210, com backup do banco feito antes.
- Comportamento do ws 8.23 em ping/pong: coberto pelos testes de WebSocket do backend e do agente.

## Matriz de testes e evidências

| Verificação | Estado |
| --- | --- |
| Agente `test:security`, Vitest, `npm audit` | Ran: 19/19; 5067 PASS (34 arquivos MySQL pulados); audit 0 |
| Authenticode e `validate-agents` | Ran: EXE, bandeja e MSI `Valid` (editor `96F033F1…`, com carimbo); `validate-agents` PASS |
| CI do PR #104 | Ran: obrigatórios PASS (`sonar-real` na 1ª execução); `upgrade-restore` e `native-agent` macOS falharam pelos motivos conhecidos (não obrigatórios) |
| Deploy na VPS (preflight/backup/apply/health) | Ran: PASS |
| Sonar local | Skipped (sem código de aplicação; só a versão do agente) |

## Baseline

`master` `341dc147`: `npm audit` 0; produção com `2.2.0-na0210.1` e agentes 2.1.0 (ws 8.22.0).

## Rollback ou recuperação

Rodar o estágio `rollback` do script de deploy (volta para o Compose do NA-0210) e restaurar o descritor ativo do backup. No repositório, reverter o PR.

## Mudanças de escopo e decisões

- 2026-12-02: a versão do agente sobe para 2.1.1 porque o próprio agente usa o ws; sem isso os agentes instalados não receberiam a correção.
- Frontend não é reconstruído: as dependências corrigidas não fazem parte do runtime estático.
- A imagem foi construída da árvore da HEAD testada (`439fb3463`) enquanto o CI rodava; após o merge, `git diff 439fb3463 e92068a04` ficou vazio, então o conteúdo é o mesmo do `master`.
- A implementação entrou pelo PR #104 (branch `chore/NA-0216-20261202-ws-production-rollout`); o campo `branch` aponta para a branch do registro porque a governança exige a branch atual. O registro do deploy vai num PR só de documentação, que também corrige o status do plano do NA-0212 (ficou `in-development` no merge do #100).

## Aprovação

- Decisão: `GO`.
- O usuário pediu em 2026-12-02 "Pode corrigir e atualizar a VPS".
