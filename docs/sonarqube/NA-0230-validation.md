# NA-0230 — Validação local de 22/12/2026

A análise inicial a21daaf9-4762-4c16-97be-3668c2063182 teve quatro ocorrências novas. A análise final 06399e62-03de-4daf-a754-254fa1b1bea5 foi verificada pelo servidor local. O Quality Gate passou com 85,2% de cobertura nova, 0,08928% de duplicação nova, zero violações novas e zero hotspots pendentes. A medição local do diff foi 81,84%.

| Ocorrência original | Correção | Verificação |
|---|---|---|
| typescript:S8786, terminal-output-export.service.ts L19 | Corte linear das pontas após normalização | Quatro testes de exportação, incluindo sufixo de 100 mil caracteres. Ausente na análise final |
| javascript:S1313, forwardings-lifecycle-playwright.cjs L13 | DNS reservado para a simulação | Ciclo de vida do túnel passou. Ausente na análise final |
| javascript:S2189, terminal-presence-review.cjs L41, requests | Espera pela resposta HTTP da consulta de presença | Asserção de crescimento do contador preservada. Ausente na análise final |
| javascript:S2189, mesma linha, before | Removido o laço que comparava a referência inicial | Presença e foco passaram com prazo de 12 segundos. Ausente na análise final |

Foram 5.732 testes Vitest aprovados e 212 omitidos, 1.243 Node aprovados e 12 omitidos, 266 testes da ferramenta aprovados e um omitido. Os 25 roteiros de navegador passaram. Os registros da [revisão independente](../changes/2026/12/NA-0230-local-integration/sonar-review.md) preservam as decisões históricas.

**Fechamento pendente.** npm run validate:sonar retornou 1 exclusivamente por REVIEWED_FINDINGS_NOT_VERIFIED com REVIEW_CHECKOUT_CHANGED. A cópia de trabalho sobre 55b831859bc1f7bda57e8dca6550b41388c96873 contém alterações sem commit. A reconciliação verifica os arquivos do commit em checkout limpo. Não atribuir esta análise a um futuro SHA. Nenhuma regra, exclusão ou baseline foi alterada.

## PR #119 — Nova validação necessária

O SHA 36d67af07 passou na reconciliação e nas análises local e remota. A correção posterior do lint muda o hash de TerminalView.vue. A [revisão por ocorrência](../changes/2026/12/NA-0230-local-integration/sonar-review.md) registra a comparação das quatro regiões. A validação anterior não se transfere para este commit.
