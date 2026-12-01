---
change_id: NA-0213
title: Correção dos alertas npm de cross-spawn (crítico) e glob (moderado)
type: fix
status: in-development
created_at: 2026-12-01T13:30:00-03:00
base_branch: master
base_sha: 80c5fd17d31dad51ce36c5e7ec56eb838bc543f3
branch: fix/NA-0213-20261201-dependency-advisories
owner: Jeferson Quintana
planner: claude-code
risk: low
issue: null
---

# NA-0213 — Alertas npm de cross-spawn e glob

## Contexto e situação anterior

O master `80c5fd17` passou no CI às 00:50 UTC de 2026-12-01. Depois disso foram publicados os alertas
GHSA-ghv9-86vm-4v8m (cross-spawn 7.0.0–7.0.x, crítico, injeção de comando no Windows com arquivos
batch) e GHSA-qxr8-q827-836c (glob 13.0.5–14.0.5, moderado, falta de limite de expansão de chaves
nos padrões `ignore`). O check `dependencies` (`security:check`) passou a falhar em qualquer PR,
bloqueando o merge do PR #100 (NA-0212).

## Problema e objetivo

Atualizar somente os dois pacotes afetados para versões corrigidas, sem outras mudanças de dependência.

## Escopo

- `package.json`: override de `@fastify/static` → `glob` de 14.0.2 para 14.0.7.
- `package-lock.json`: `cross-spawn` 7.0.6 → 7.1.2 (dependência do eslint, faixa `^7.0.6`) e `glob` 14.0.7.

Fora do escopo: outras atualizações, mudança de código.

## Critérios de aceitação

- [x] `npm audit` e `security:check` (com SBOM) sem vulnerabilidades.
- [x] Diff de dependências restrito aos dois pacotes.
- [ ] Testes e lint sem regressão; CI verde.

## Estratégia técnica

Lock re-resolvido com o npm portátil 11.21.3 já verificado no NA-0206, porque o npm 11.11 local não
propaga o override no workspace (mesma limitação registrada no NA-0206).

## Riscos e mitigações

- glob é usado só pelo `@fastify/static` (swagger-ui); cross-spawn só pelo eslint (desenvolvimento).
  Mudança de patch/minor; validação por testes completos e lint.

## Matriz de testes e evidências

| Verificação | Estado |
| --- | --- |
| `npm audit` (npm 11.21.3) | Ran: 0 vulnerabilidades |
| `security:check` runtime/all + SBOM | Ran: PASS, 0/0 |
| `npm ci` | Ran: PASS |
| Vitest completo e `lint:changed` | Ran: 397 arquivos / 5067 testes PASS (34 arquivos que dependem de MySQL pulados localmente); lint sem arquivos TS/Vue alterados |
| Sonar local | Skipped (sem código de aplicação; `sonar-real` no CI) |

## Baseline

`master` `80c5fd17`: `security:check` FAIL (1 crítico, 2 moderados) após a publicação dos alertas.

## Rollback ou recuperação

Reverter o PR restaura as versões anteriores.

## Mudanças de escopo e decisões

Frente aberta a pedido do usuário para destravar o PR #100.

## Aprovação

- Decisão: `GO`.
- Usuário escolheu "Abrir NA-0213 e corrigir" em 2026-12-01.
