# NA-0231 — Registro da implementação

## Resumo (2026-12-24, America/Sao_Paulo)

Estado: commit e PR autorizados pelo usuário em 2026-12-24; SHA e checks no PR. Base `f550eb92f`, worktree `.tmp/NA-0231`.

- `composables/useTerminalBroadcast.ts`: `setBroadcastTargets()`; sem destinos nada é enviado, e aba fora da divisão não recebe nem origina espelhamento.
- `views/TerminalView.vue`: destinos acompanham a divisão; confirmação ao fechar várias abas; `beforeunload` com sessão conectada ou conectando; nome acessível no botão de espelhar.
- Traduções pt-BR e en; capítulo `docs/manual/terminal.md`; harness `terminal-split-layout-playwright.cjs`.

## Validação

- Antes: na revisão do terminal, com três painéis visíveis, quatro sessões receberam o texto.
- PASS: 64 testes de `composables` (4 novos), typecheck do frontend, lint das alterações, build.
- PASS: `test:terminal-split-layout:web` com espelhamento, recarga e "Fechar outras"; 2 execuções. Uma execução anterior falhou só no limite de desempenho (2782 ms > 2000 ms). Comparação alternada com a base: 1341/1226 ms na base, 1617/1254 ms na alteração.
- PASS: `test:terminal-experience:web` (escuro e claro) e `test:manual`.
- Não executado: PTY real (sem mudança em resize, WebSocket ou transporte SSH); validação independente.
- Pendente: `validate:sonar`, adiado para o fechamento da versão; homologação humana.

## Limitações e próximo passo

Conexões simuladas no navegador. Janela separada não ganhou o aviso de recarga. Próximo: checks do PR, revisão independente e homologação humana antes do merge.
