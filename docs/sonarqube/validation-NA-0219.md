# NA-0219 — Validação Sonar do tamanho remoto em pixels CSS

Base `70db5d2be6cdc4da4f27da2c12ed54fbf058f30a`. Execução local em `7c286cc94`: Quality Gate OK (cobertura nova 84,5%, duplicação 0,08%, 0 violações), análise e revisões verificadas, 0 achados inesperados; cobertura do diff 0% (1 linha nova na tela sem teste) → teste de montagem adicionado. Baseline, exclusões e thresholds preservados.

## Revalidação individual de falso positivo

| Ocorrência | Regra | Arquivo | Faixa anterior → nova | Revalidação |
|---|---|---|---|---|
| SQ-0240 | Web:S6843 | `apps/frontend/src/views/GraphicalSessionView.vue` | 2030–2047 → 2029–2046 | Texto do trecho idêntico (diff vazio entre as faixas); −1 linha acima por remover o argumento `window.devicePixelRatio` de `currentInitialDisplayParams`. Canvas mantém `role="application"`, foco, ponteiro, teclado e colagem; justificativa original válida. Revisão independente: PASS_WITH_WARNINGS (aviso só de UX/nitidez, sem regressão de acessibilidade). |

Atualizados somente `range.startLine/endLine` e `sourceSha256` (arquivo inteiro) desse registro. Resultado formal no SHA final `b24acf62e`: PASS local (cobertura do diff 100%, Quality Gate OK, cobertura nova 84,6%, 0 violações, revisões verificadas) e `sonar-real` PASS no PR #110.
