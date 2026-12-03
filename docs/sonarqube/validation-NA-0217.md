# NA-0217 — Validação Sonar do colar e dos atalhos na sessão gráfica

Base `794eae939b94a99d9041c971f4b9511d4d19420f`. Execuções locais: cobertura do diff 77,8% (ligação na tela sem teste) → ligação movida para `createSessionPasteShortcut` com testes → 84,9% PASS; Quality Gate OK (cobertura nova 84,5%, duplicação 0,08%, 0 violações). Falha formal `REVIEWED_FINDINGS_NOT_VERIFIED`/`REVIEW_SOURCE_CHANGED` (local e `sonar-real` do PR #106), porque um falso positivo revisado está preso ao hash de um arquivo alterado pela frente. Baseline, exclusões e thresholds preservados.

## Revalidação individual de falso positivo

| Ocorrência | Regra | Arquivo | Faixa anterior → nova | Revalidação |
|---|---|---|---|---|
| SQ-0240 | Web:S6843 | `apps/frontend/src/views/GraphicalSessionView.vue` | 2010–2027 → 2030–2047 | Mesmo hash Sonar `8d8e7888…`; texto do trecho idêntico (diff vazio entre as faixas); +20 linhas (hunks +1, +12, +6, −1, +1, +1): import e ligação do atalho de colar em `keydown`, `paste`, blur e desmontagem. Canvas mantém `role="application"`, foco, ponteiro, teclado e colagem; a justificativa original continua válida e fica reforçada (colar por Ctrl+V agora entrega o clipboard local). Revisão independente: PASS_WITH_WARNINGS (avisos só de redação; justificativa válida, sem regressão de acessibilidade), registrada no PR #106. |

Atualizados somente `range.startLine/endLine` e `sourceSha256` (arquivo inteiro) desse registro. Resultado formal no SHA final registrado no PR #106.
