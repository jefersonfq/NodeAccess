---
change_id: NA-0224
title: Ações claras quando a sessão SSH cai ou falha, e descrição do host na aba
type: feature
status: ready-for-tests
created_at: 2026-12-18T15:45:00-03:00
base_branch: master
base_sha: fc86acad2
branch: feature/NA-0224-20261218-terminal-session-actions
owner: jeferson
planner: claude-code
risk: low
issue: null
---

# NA-0224 — Ações de sessão encerrada no terminal e descrição do host na aba

## Contexto e situação anterior

- A dica da aba (`TerminalView.vue`) já mostra nome, protocolo, IP:porta, autenticação, tempo, latência e rota, mas não a descrição do host (`HostPublic.description`).
- Com a barra do terminal oculta, o Reconectar vira um ícone `↺` de 20 px no canto (`TerminalPane.vue`), fácil de não ver.
- `endedActions` só reage com status `closed`: falhas de conexão/autenticação (status `error`) não oferecem ação. Com `closed`, **qualquer letra fecha a aba** e o fechamento sempre leva ao dashboard, mesmo havendo outras abas.

## Problema e objetivo

Dar ao usuário ações explícitas e sempre visíveis quando a sessão termina ou falha (reiniciar, fechar, salvar saída, corrigir credenciais) e exibir a descrição do host na aba.

## Escopo

- Included:
  - Teclas após término/falha: **R** reiniciar, **X** fechar aba, **S** salvar saída em `.txt`, **E** corrigir credenciais (só em `AUTH_FAILED` com permissão/fluxo disponível); demais teclas ignoradas.
  - Linha de ajuda no terminal abaixo do erro, também em status `error` (uma vez por tentativa).
  - Faixa flutuante com os mesmos botões, independente da barra estar visível; dispensável.
  - Salvar saída somente no navegador (`showSaveFilePicker` quando existir; senão download), sem envio ao backend.
  - Descrição do host na dica da aba e em `aria-description`.
  - Fechar (X) não força ida ao dashboard quando restam outras abas (correção necessária).
- Excluded: backend, autenticação, WebSocket/transporte SSH, auditoria de exportação, mudança na barra superior.

## Critérios de aceitação

- [x] Em `error` e `closed`, o terminal exibe `[R] … [X] … [S] …` (e `[E]` quando aplicável) uma única vez. Evidência: unitário + harness.
- [x] R reconecta, X fecha, S salva, E abre a correção; outras letras não fecham a aba. Evidência: unitário/harness.
- [x] Faixa de ações visível com barra oculta ou visível; some ao reconectar; botão dispensar. Evidência: harness.
- [x] Arquivo `.txt` contém o histórico do terminal e nome `nodeaccess-<host>-<data>.txt`. Evidência: harness (download).
- [x] Descrição do host aparece na dica da aba quando existir. Evidência: unitário da store + inspeção.
- [x] `test:terminal-experience:web` PASS no candidato.

## Estratégia técnica

- `useTerminal.ts`: provedor de texto de ajuda (`endedActionsHint`), escrita única por tentativa, nos ramos de encerramento e erro; `getOutputText()` lê o buffer.
- `TerminalPane.vue`: atalhos R/X/S/E, faixa, `saveOutput()`, prop `credentialAction` e evento `editCredentials`.
- `TerminalView.vue`: liga E ao modal PEM (auth PEM) ou à edição do host (senha, com permissão); descrição na dica.
- `stores/terminals.ts` e `terminal-launch.service.ts`: campo `hostDescription`.
- i18n pt-BR/en.

## Riscos e mitigações

- Saída pode conter segredos digitados → arquivo gerado localmente, sem rede; usuário escolhe o destino.
- Faixa cobrir texto → compacta, no canto inferior direito, dispensável, só após término.
- Atalhos capturarem teclas em sessão ativa → só com status `error`/`closed` e sem modificadores.

## Matriz de testes e evidências

| Área | Comando | Status |
| --- | --- | --- |
| Unitário | `vitest` (useTerminal, export, store) | Ran: 25/25 PASS |
| Tipos/lint | `npm run typecheck -w apps/frontend`, `lint:changed` | Ran: PASS |
| Área útil do terminal | `npm run test:terminal-experience:web` | Ran: PASS (cenário novo incluído) |
| Manual | `manual:capture`, `test:manual`, `manual:check-reviewed` | Ran: PASS |
| PTY real | `test:terminal-pty:real` | Skipped: sem mudança em resize/WebSocket/transporte |
| Sonar | `validate:sonar` | Adiado para fechamento de versão (cadência 2026-12-14) |

## Baseline

- Base SHA: `fc86acad2`
- Commands/results: `test:terminal-experience:web` PASS (frontend Vite isolado em 127.0.0.1:5174).
- Known failures: nenhuma.

## Rollback ou recuperação

Reverter o PR; sem banco, configuração ou migração.

## Mudanças de escopo e decisões

- 2026-12-18: X passa a chamar só `closeTab` (correção necessária; não leva ao dashboard com outras abas abertas).
- 2026-12-18: E para senha depende de `canManageHosts`/permissão do host, não da aba ativa (achado da validação independente).
- 2026-12-18: usuário autorizou implementar fim a fim todas as sugestões (incluindo tecla E e cartão de dica). O cartão já existia; acrescenta-se a descrição.

## Aprovação

- Decisão: `GO`
- Aprovado por: usuário (pedido "implementar fim a fim tudo o que sugeriu")
- Aprovado em: 2026-12-18
