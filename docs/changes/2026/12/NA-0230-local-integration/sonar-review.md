# NA-0230 — Conferência das ocorrências existentes em 22/12/2026

Revisão independente favorável aos 14 realinhamentos. Cada trecho foi comparado integralmente com a base 55b831859, inclusive as linhas internas de intervalos. O conteúdo de cada ocorrência é idêntico. Atualizados apenas o SHA-256 do arquivo, as posições e a referência a esta evidência. Preservados identificador, regra, hash da ocorrência, offsets, justificativa e decisão. Nenhuma alteração na baseline ou no estado dos achados no servidor.

| ID | Regra | Arquivo | Linha inicial anterior e atual |
|---|---|---|---|
| SQ-0165 | Web:InputWithoutLabelCheck | IntegrationsView.vue | 3583 → 3591 |
| SQ-0258 | typescript:S2245 | TerminalView.vue | 1893 → 1931 |
| SQ-0259 | Web:S6845 | TerminalView.vue | 4391 → 4507 |
| SQ-0260 | Web:S6845 | TerminalView.vue | 4408 → 4524 |
| SQ-0262 | Web:InputWithoutLabelCheck | TerminalView.vue | 6010 → 6126 |
| SQ-0328 | javascript:S1313 | forwardings-resilience-playwright.cjs | 14 → 14 |
| SQ-0329 | javascript:S1313 | forwardings-resilience-playwright.cjs | 34 → 40 |
| SQ-0364 | javascript:S3403 | hosts-feedback-ux-playwright.cjs | 34 → 34 |
| SQ-0375 | javascript:S1313 | jira-integration-playwright.cjs | 23 → 23 |
| SQ-0376 | javascript:S1313 | jira-integration-playwright.cjs | 83 → 87 |
| SQ-0437 | javascript:S1313 | terminal-experience-playwright.cjs | 23 → 24 |
| SQ-0438 | javascript:S1313 | terminal-experience-playwright.cjs | 40 → 41 |
| SQ-0439 | javascript:S1313 | terminal-experience-playwright.cjs | 41 → 42 |
| SQ-0127 | Web:S6845 | TerminalPane.vue | 1777 → 1902 |

## PR #119 — Formatação do aviso de presença

Nova revisão independente sobre 36d67af07. O conteúdo integral dos quatro intervalos e os offsets nas linhas permanecem idênticos. A formatação acrescentou 34 linhas antes dos três últimos trechos. Renovado somente o hash de TerminalView.vue e as posições, mantendo motivos, regras e identificadores.

| ID | Anterior | Atual | Evidência |
|---|---|---|---|
| SQ-0258 | 1931 | 1931 | Correlação de snippet sem mudança |
| SQ-0259 | 4507–4521 | 4541–4555 | Mesmo elemento e atributos |
| SQ-0260 | 4524–4538 | 4558–4572 | Mesmo elemento e atributos |
| SQ-0262 | 6126–6132 | 6160–6166 | Mesmo controle e rotulagem |

### 2026-12-22T19:35:27-03:00 — SQ-0437, SQ-0438 e SQ-0439

Revisão independente confirmou que a espera da paginação em tools/frontend/terminal-experience-playwright.cjs preserva os trechos das linhas 24, 41 e 42. Atualizado somente o SHA-256 do arquivo para 210076871de9563d075ff7549cb714b00e2d5a17fb737632b4834bb634c4018e nos três registros existentes. Sem novas exceções.

### 2026-12-23T00:26:19-03:00 — SQ-0339, SQ-0340, SQ-0341 e SQ-0342

Em tools/frontend/ha-playwright-smoke.cjs a alteração começa após a linha 330. Os quatro endereços simulados e os trechos das regras javascript:S1313 permanecem idênticos. Conferência independente dos quatro registros existentes. Apenas sourceSha256 atualizado para 5849d3708f64a34c327b60134137db5237d2a7ca58518b3d1d30c823d98e81f3.

### 2026-12-23T01:09:59-03:00 — NA0157-DOCUMENTATION-IP

Revisão independente da mudança de linha 173 para 174 em tools/frontend/audit-input-safety-playwright.cjs. Mesma entrada sintética e regra, sem exceção adicional. SHA-256 27f1e0dc4b905409823942eeece60f20eca84fdad62cb03da0662f7a3a07c293.
