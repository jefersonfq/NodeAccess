# NA-0210 — Validação Sonar da sessão gráfica estável

Base `903beac0200ba36606aeea8ba5300128c0cc3555`. Execuções locais anteriores: cobertura nova 37,5% (views sem teste) → lógica extraída para unidades testadas; depois gate OK (cobertura nova 84,5%, duplicação 0,08%, 0 violações) com falha formal `REVIEWED_FINDINGS_NOT_VERIFIED`/`REVIEW_SOURCE_CHANGED`, porque dois falsos positivos revisados estão presos ao hash de arquivos alterados pela frente. Baseline, exclusões e thresholds preservados.

## Revalidação individual de falsos positivos

| Ocorrência | Regra | Arquivo | Faixa anterior → nova | Revalidação independente |
|---|---|---|---|---|
| SQ-0246 | Web:InputWithoutLabelCheck | `apps/frontend/src/views/HostsView.vue` | 7502–7508 → 7510–7516 | Mesmo hash Sonar `cdc25cdd…`; texto do trecho idêntico; +8 linhas por imports (+2), `submitHost` (+1) e `HostRdpUserField` (+5). Input de arquivo PEM continua oculto e acionado por botão visível nomeado. PASS_WITH_WARNINGS (sem aviso sobre o trecho). |
| SQ-0240 | Web:S6843 | `apps/frontend/src/views/GraphicalSessionView.vue` | 2005–2022 → 2010–2027 | Mesmo hash Sonar `8d8e7888…`; texto idêntico; +5 linhas por imports, estado e `handleGuacdError`. Canvas mantém `role="application"`, foco, ponteiro, teclado e colagem. Aviso: a dica de teclado logo após o trecho passa a ficar `sr-only` após 6 s, continuando referenciada por `aria-describedby`; justificativa inalterada. |

Atualizados somente `range.startLine/endLine` e `sourceSha256` (arquivo inteiro) desses dois registros. Resultado formal no SHA final registrado no PR #98.
