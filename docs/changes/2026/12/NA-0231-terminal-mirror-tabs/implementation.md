# NA-0231 — Registro da implementação

## Pedido e objetivo

Corrigir o espelhamento que alcançava abas fora da tela e a perda de sessões ao recarregar ou fechar várias abas.

## Implementação

Base f550eb92f10708e4a26c895f8629c432e338f058. Somente frontend.

- `composables/useTerminalBroadcast.ts`: `setBroadcastTargets()`; sem destinos nada é enviado, e aba fora da divisão não recebe nem origina espelhamento.
- `views/TerminalView.vue`: destinos acompanham a divisão; confirmação ao fechar várias abas; `beforeunload` com sessão conectada ou conectando; nome acessível no botão de espelhar.
- Traduções pt-BR e en; capítulo `docs/manual/terminal.md`; harness `terminal-split-layout-playwright.cjs`.

## Validação

- Ran: 64 testes de `composables` (4 novos), typecheck do frontend, lint das alterações e build: PASS.
- Ran: `test:terminal-split-layout:web`, com espelhamento, recarga e "Fechar outras": PASS. Uma execução anterior excedeu só o limite de desempenho (2782 ms contra 2000 ms) com a máquina ocupada. Comparação alternada: base 1341/1226 ms, alteração 1617/1254 ms.
- Ran: `test:terminal-experience:web` nos dois temas, `manual:capture`, `test:manual` e `manual:check-reviewed`: PASS.
- Skipped: PTY real, sem mudança em resize, WebSocket ou transporte SSH.
- Planned: `validate:sonar` no fechamento da versão.
- Manual: homologação confirmada pelo usuário em 2026-12-24. Revisão independente pendente.

## Recuperação

Reverter o PR #120. Sem migração nem mudança de configuração.

## Pendências

- `upgrade-restore`, no PR #120, reprovou vulnerabilidades de `nodeaccess-tls-agent` e `nodeaccess-guacd`, que esta frente não altera.
- A janela separada do terminal não tem o aviso de recarga.

## Diário de interações

### 2026-12-24T10:20:00-03:00 — Commit e PR

Commit 5b63df2b6 e PR #120 abertos com autorização do usuário.

### 2026-12-24T11:41:48-03:00 — Homologação e verificações

Usuário homologou. Quatro verificações do PR falharam. Plano e registro ajustados ao formato exigido pela governança; as revisões de segurança aguardam autorização.

### 2026-12-24T12:19:02-03:00 — Exceções renovadas

Com autorização do usuário, renovadas quatro exceções do Sonar e duas do Gitleaks. Revisão independente PASS, em `exception-review-20261224.md`. Próximo passo: verificações do PR.

### 2026-12-24T18:04:28-03:00 — Sonar do PR: cobertura e um achado

No commit b02ce6920, governança e busca por segredos passaram. `sonar-real` falhou por cobertura do código novo (16%, mínimo 80%) e por S2871 no teste de divisão. Causa: esse teste não fazia parte da coleta de cobertura.

Correção: teste incluído na coleta (`tools/coverage/browser.mjs` e lista do diagnóstico), ordenação com comparador, e novos casos "Fechar à direita" e "Fechar todas". Os limites de desempenho do teste não são julgados durante a coleta, que deixa a página mais lenta; continuam valendo na execução normal. Nenhum limite ou regra do Sonar mudou.

Ran: divisão com e sem coleta, 344 testes das ferramentas e lint: PASS. Medição local aproximada: 37 das 45 linhas novas do produto executadas por completo. O percentual oficial só sai no GitHub.

### 2026-12-26T13:13:47-03:00 — Cobertura oficial em 78,3%

No commit 6c748b145 o Sonar não teve achados novos, mas mediu 78,3% (mínimo 80%). Acrescentado ao teste de divisão o caso sem sessão ativa: recarregar e "Fechar todas" não pedem confirmação. Ran: divisão com e sem coleta, 344 testes das ferramentas e lint: PASS. O `upgrade-restore` segue reprovando `nodeaccess-tls-agent` (2 altas) e `nodeaccess-guacd` (4 altas), fora desta frente.
