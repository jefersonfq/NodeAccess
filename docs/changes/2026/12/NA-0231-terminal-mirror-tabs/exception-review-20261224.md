# NA-0231 — Revisão das exceções afetadas

Data: 2026-12-24. Base: `f550eb92f10708e4a26c895f8629c432e338f058`.
O usuário autorizou renovar estas exceções, com revisão independente.

## Sonar

Arquivo `apps/frontend/src/views/TerminalView.vue`. Regra, hash do trecho e justificativa não mudaram.

| Achado | Linhas antes | Linhas agora | Justificativa individual |
|---|---|---|---|
| SQ-0258 | 1931 | 1957 | Identificador de correlação de snippet; não é credencial nem decide acesso |
| SQ-0259 | 4541–4555 | 4575–4589 | Separador vertical com papel, valores e teclado; é interativo |
| SQ-0260 | 4558–4572 | 4592–4606 | Separador horizontal com papel, valores e teclado; é interativo |
| SQ-0262 | 6160–6166 | 6194–6200 | Seletor de arquivo com `display:none`, aberto por botão visível |

## Busca por segredos

| Arquivo | Linha | Justificativa individual |
|---|---|---|
| `apps/frontend/src/locales/en.json` | 1055 | Exemplo de formato com reticências, sem corpo de chave; texto idêntico à base |
| `apps/frontend/src/locales/pt-BR.json` | 1058 | Exemplo de formato com reticências, sem corpo de chave; texto idêntico à base |

Nenhuma regra, limite ou escopo de análise foi alterado.

## Revisão independente

PASS nas seis exceções, por um subagente separado do autor, em modo somente leitura. Conferiu hash em disco, trecho idêntico à base, contexto dos controles, uso do identificador no backend, ausência de chave real e que nenhum outro achado, regra ou limite mudou. Não executou Sonar nem Gitleaks.

Observação: seis entradas antigas de `security/gitleaks-fixtures.json`, de arquivos que esta frente não altera, já estavam com hash desatualizado na base. Ficam para uma limpeza separada.
