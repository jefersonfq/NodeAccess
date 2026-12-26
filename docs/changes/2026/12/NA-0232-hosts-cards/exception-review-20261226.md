# NA-0232 — Revisão das exceções afetadas

Data: 2026-12-26. Base: `6c748b14560cbd37ba6ab53e8fa17cac1a02272c`.
O usuário autorizou renovar estas exceções, com revisão independente.

## Sonar

Regra, hash do trecho e justificativa não mudaram.

| Achado | Arquivo | Linhas antes | Linhas agora | Justificativa individual |
|---|---|---|---|---|
| SQ-0246 | `HostsView.vue` | 7510–7516 | 7601–7607 | Seletor de chave com `display:none`, aberto por botão visível |
| SQ-0258 | `TerminalView.vue` | 1957 | 1957 | Identificador de correlação de snippet; não decide acesso |
| SQ-0259 | `TerminalView.vue` | 4575–4589 | 4598–4612 | Separador vertical com papel, valores e teclado |
| SQ-0260 | `TerminalView.vue` | 4592–4606 | 4615–4629 | Separador horizontal com papel, valores e teclado |
| SQ-0262 | `TerminalView.vue` | 6194–6200 | 6217–6223 | Seletor de arquivo com `display:none`, aberto por botão visível |
| SQ-0364 | `hosts-feedback-ux-playwright.cjs` | 34 | 34 | A variável recebe números e o texto `network`; a comparação pode ser verdadeira |

## Busca por segredos

| Arquivo | Linha antes | Linha agora | Justificativa individual |
|---|---|---|---|
| `apps/frontend/src/locales/en.json` | 1055 | 1076 | Exemplo de formato com reticências, sem corpo de chave |
| `apps/frontend/src/locales/pt-BR.json` | 1058 | 1079 | Exemplo de formato com reticências, sem corpo de chave |

Nenhuma regra, limite ou escopo de análise foi alterado.

## Revisão independente

PASS nas oito exceções, por um subagente separado do autor, em modo somente leitura. Conferiu hashes, trechos idênticos à base, botões que abrem os seletores, valores possíveis de `sftpFailure`, ausência de chave real e que nenhum outro achado, regra ou limite mudou. Conferiu também que a coleta de cobertura só ganhou um teste. Não executou Sonar nem Gitleaks; o autor executou `scan-local` depois das mudanças: PASS.
