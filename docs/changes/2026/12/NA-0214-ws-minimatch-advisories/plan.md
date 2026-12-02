---
change_id: NA-0214
title: Correção dos alertas npm de ws (alto, DoS) e minimatch (alto)
type: fix
status: merged
created_at: 2026-12-01T15:00:00-03:00
base_branch: master
base_sha: 25fe4258593b5140e2916e95be716dff0a5b30e4
branch: fix/NA-0214-20261201-ws-minimatch-advisories
owner: Jeferson Quintana
planner: claude-code
risk: medium
issue: null
---

# NA-0214 — Alertas npm de ws e minimatch

## Contexto e situação anterior

Logo depois do merge do NA-0213 (`25fe4258`), novos alertas fizeram o check `dependencies` falhar de novo e bloquearam o PR #100:
- GHSA-37g9-w4hg-h9qr: ws 8.0.0–8.22.x, alto. Esgotamento de memória por respostas pong automáticas sem limite. O ws é dependência direta do agente e é usado em runtime pelo backend.
- GHSA-cf2h-pxjq-68xw e GHSA-c859-jr93-m5j4: minimatch até 11.0.7, alto. O pacote está fixado por override em 11.0.1.

## Problema e objetivo

Atualizar só ws (8.22.0 → 8.23.1, dentro de `^8.21.0`) e o override do minimatch (11.0.1 → 11.0.10).

## Escopo

- `package.json`: override `minimatch` 11.0.10.
- `package-lock.json`: ws 8.23.1 e minimatch 11.0.10.

Fora do escopo: outras atualizações e mudanças de código. Regenerar os agentes e republicar fica para uma decisão separada: a mudança do lock altera o `sourceDigest` dos agentes.

## Critérios de aceitação

- [x] `npm audit` e `security:check` (com SBOM) sem vulnerabilidades.
- [x] Patch de compatibilidade do TypeDoc continua aplicável.
- [x] Testes (Vitest e agente) sem regressão; CI verde.

## Estratégia técnica

Mesma do NA-0213: o lock é re-resolvido com o npm portátil 11.21.3.

## Riscos e mitigações

- O ws 8.23 muda o tratamento de ping/pong. Mitigação: testes de WebSocket do backend e do agente.
- O minimatch 11.0.10 está na mesma linha major do override atual. Mitigação: o patch do TypeDoc valida o digest do próprio TypeDoc, não o do minimatch.

## Matriz de testes e evidências

| Verificação | Estado |
| --- | --- |
| `npm audit` (11.21.3) | Ran: 0 |
| `npm ci` (patch TypeDoc `applied`), `security:check` 0/0 com SBOM, Vitest 5067 PASS, agente `test:security` 19/19 | Ran |
| CI do PR | Ran: obrigatórios PASS (`sonar-real` só na 2ª execução: `vault-sites` intermitente) |
| Sonar local | Skipped (sem código de aplicação; `sonar-real` roda no CI) |

## Baseline

`master` `25fe4258`: `security:check` FAIL (runtime 3 altos, total 14 altos).

## Rollback ou recuperação

Reverter o PR.

## Mudanças de escopo e decisões

Mesma decisão do usuário no NA-0213: corrigir os alertas em frente separada para destravar o #100.

## Aprovação

- Decisão: `GO`.
- O usuário autorizou essa abordagem para alertas de dependência em 2026-12-01 ("Abrir NA-0213 e corrigir").
