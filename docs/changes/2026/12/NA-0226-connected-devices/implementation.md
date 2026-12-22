# NA-0226 — Registro da implementação assistida

- Change ID: NA-0226 · Branch: `feature/NA-0226-20261220-connected-devices` · Base: `master` @ `fc86acad2`
- Estado: `tests-passed` (local) · Entrega: commit da frente autorizado no pedido "rodar o plano fim a fim"; SHA e checks no PR

## Pedido e objetivo

Dispositivos conectados no perfil (sessões por navegador, desconectar, renomear, esquecer), dispositivo reconhecido por cookie `HttpOnly`, histórico em `user_devices` com retenção por tenant (padrão 90 dias, 7–730), relatório do admin com CSV, visão agregada do superadmin, aviso de login em dispositivo novo (portal + e-mail) e encerramento dos terminais e acessos gráficos da sessão desconectada. Detalhes e critérios em `plan.md`.

## Implementação

- Banco: migração `20261220120000_user_devices` (tabelas `user_devices` e `tenant_device_policies`, coluna `sessions.login_session_ref`, evento `NEW_DEVICE_LOGIN`). Decisão: a política ficou em uma tabela própria (`tenant_device_policies`), e não em duas colunas de `tenant_auth_policies` como o plano previa, para não misturar com a política de autenticação.
- Backend: módulo `apps/backend/src/modules/user-devices/` (cookie, resumo de navegador, repositório, serviço, rotas e job de retenção); login local/LDAP/OIDC/Google/RADIUS registram o dispositivo sem bloquear o login; `user-session-revocation.service.closeLoginSessions` fecha os terminais da sessão; `ssh.gateway`/`graphical.gateway` gravam a referência da sessão de login.
- Frontend: `ConnectedDevices.vue` e extensões no Perfil, `NewDeviceAlert.vue` (flutuante, oculto nas rotas de terminal/gráfico), `DeviceReportView.vue`, `DevicePolicyCard.vue`, `PlatformDevicesView.vue`, textos pt-BR/en.
- Ajustes desta interação: lint dos testes novos; filtro de método do relatório passou a usar o placeholder "Todos os métodos" (o `NSelect` não mostra opção com valor `null`); coluna de ações fixa à direita e `scroll-x` 1300 (os botões ficavam cortados); `tools/frontend/connected-devices-playwright.cjs` + script `test:connected-devices:web`; SQL de reversão `rollback-user-devices.sql`.
- Limitações A–C (PR #117): túneis guardam a referência da sessão de login e fecham com ela via evento interno `login_sessions_revoked` (`app-event.bus`, `user-session-revocation.service`, `tunnel.service`/`tunnel.controller`); `lastSeenAt`/`lastIp` atualizados no refresh no máximo uma vez por hora (`user-device.service.seen`, `repository.markSeen`, `auth.service.refresh`); `tools/vault-extension/site-terminal-real.mjs` ganhou a revogação da extensão pelo Perfil, a migração da NA-0226 na lista de migrações executadas e `STACK_BACKEND_IMAGE` opcional.
- Após a revisão de segurança: cookie apresentado e desconhecido para o usuário passa a ser trocado por um valor novo no login (`user-device.service.recognize` + `newDeviceHash` no `touch`), com teste unitário e verificação real.

## Validação

- Ran — `vitest` focal dos 12 arquivos de teste da frente: 96/96. `vitest related` dos fontes alterados: 2325 passaram; a única falha (`graphical-session-display-size`, `navigator` ausente) é do Node 20 do root e passa no Node 24.
- Ran — `LINT_INCLUDE_WORKTREE=true npm run lint:changed` e `npm run typecheck` (Node 24): PASS.
- Ran — `RUN_DEVICE_MYSQL=true` `user-device.mysql.test.ts` em MySQL 8.4 descartável com toda a cadeia de migrações: 5/5. Migração revertida com dados (`rollback-user-devices.sql`, evento preservado como `LOGIN`) e reaplicada; nenhuma diferença do schema envolve objetos da NA-0226 (a diferença restante, de nomes de FKs, é anterior).
- Ran — `test:connected-devices:web` (API simulada, Vite local): perfil (aviso "Fui eu", desconectar, renomear, esquecer, desconectar os outros, 390 px sem estouro), "Não fui eu", relatório (cartões, CSV sem hash e com fórmula neutralizada, filtro "só novos", desconectar), operador redirecionado, superadmin sem IP/navegador/usuário. 3 execuções seguidas PASS.
- Ran — `test:terminal-experience:web`: PASS (Vite local e, de novo, no ambiente real descartável).
- Ran — `test:terminal-pty:real` (top e htop) em ambiente descartável (`.tmp/na0226-pty/run.py`: MySQL, Redis e OpenSSH em containers, API e gateway do worktree, segredos gerados): PASS; containers e processos removidos.
- Ran — verificação real NA-0226 no mesmo ambiente (`.tmp/na0226-pty/revoke.cjs`): login por senha + TOTP em dois navegadores; cookie `na_device` `HttpOnly` + `SameSite=Strict` e distinto por navegador, valor nunca em resposta; 2 dispositivos; aviso no primeiro; `revoke-others` fechou só o terminal da outra sessão (`SESSION_REVOKED`) e manteve o atual; sessão revogada recebe 401 na API e no refresh.
- Ran — revisão independente de segurança (subagente, leitura do diff): PASS, sem achado crítico/alto/médio. Baixos: cookie desconhecido adotado (corrigido), hash sem segredo do servidor (decisão registrada no plano), túneis não fechados ao desconectar uma sessão e janela de corrida na abertura do WebSocket (limitações registradas no plano). Informativos registrados no plano.
- Ran — após as correções: `vitest` de `user-devices` e `auth` 514 PASS; lint e typecheck PASS; MySQL 5/5 em base nova; `test:connected-devices:web` PASS (com o cartão de aplicativos conectados); ensaio real repetido (PTY, revogação, cookie forjado trocado, `terminal-experience`) PASS, containers removidos.
- Ran — manual: capítulo Hosts revalidado sem mudança de procedimento (`reviewedAt`/`reviewedSourceHash` atualizados, registro em `docs/OPERATIONS-manual-pilot.md`); `test:manual` 18/18 e `manual:check-reviewed` PASS.
- Ran — limitações A–C: `vitest` de `user-devices`, `auth`, `tunnels`, `app-events` e frontend 2051 PASS (12 ignorados); `lint:changed` e `typecheck` PASS; MySQL 6/6 (inclui `markSeen`: só o dono, no máximo uma vez por hora); `test:forwardings:core` 67 PASS; `build.test.cjs` da Central 9/9 (controle `identity` revisado de novo).
- Ran — ensaio real repetido com túneis: um túnel por sessão de login; desconectar a outra sessão fechou o túnel dela e manteve o da sessão atual; PTY top/htop, revogação, cookie forjado e `terminal-experience` PASS; containers removidos.
- Ran — `RUN_SITE_TERMINAL_REAL=true` `site-terminal-real.mjs` com imagem do backend construída deste worktree (`--target runtime`, sem artefatos assinados): 16 verificações PASS, incluindo a extensão real oferecendo o host, revogação pelo Perfil e a extensão pedindo nova conexão sem oferecer hosts; limpeza OK.
- Ran — CSP da CI (`editor-load`) reproduzido localmente com Nginx de produção e o build atual: PASS; a falha da CI é tratada como instabilidade e o job será repetido.
- Planned — `npm run validate:sonar` no fechamento da versão (cadência de 2026-12-14). Pendente, não aprovado.
- Skipped — baseline antes da primeira alteração de código: não foi registrada antes da implementação; os testes anteriores de `auth/` e `users/` rodaram junto com os relacionados.
- Manual — homologação funcional humana pendente.

## Recuperação

Reverter o commit da frente. Banco: `docs/changes/2026/12/NA-0226-connected-devices/rollback-user-devices.sql` (testado com dados). Cookies existentes passam a ser ignorados; tokens sem `deviceId` continuam válidos.

## Pendências

- Sonar no fechamento da versão; homologação humana; CI do PR #117 verde.
- `docs/changes/README.md` e a planilha têm alterações não commitadas de outras frentes: a linha da NA-0226 não entra no commit da frente sem separar essas alterações.

## Diário de interações

### 2026-12-20T10:15:00-03:00 — Avaliação e abertura

Usuário pediu dispositivos conectados no perfil e como relatório para admin e superadmin. Levantada a base da NA-0187 (sessões de login no Redis, visão só do admin), proposta em três partes, aprovada com decisões: superadmin só agregado (detalhe por impersonação), retenção de 90 dias parametrizada por tenant, aviso de dispositivo novo nesta frente. NA-0225 commitada localmente antes (`dd5033804`). Branch criada a partir de `master` local (`fc86acad2`, igual a `origin/master` na última sincronização; sem `fetch` nesta sessão).

### 2026-12-20T11:50:00-03:00 — Implementação

Implementadas as fases A e B, o aviso, os relatórios e os extras aprovados (aplicativos conectados e encerramento dos terminais do dispositivo). Este registro não foi atualizado na ocasião; consolidado na entrada seguinte.

### 2026-12-20T17:54:00-03:00 — Validação fim a fim

Usuário pediu para rodar o plano fim a fim. Executadas as validações acima, corrigidos o lint, o filtro e a coluna de ações do relatório, criado o teste de navegador e montado o ambiente real descartável (sem ler o `.env` do projeto). Revisão de segurança PASS; achado de cookie desconhecido corrigido e validado de novo; manual revalidado; planilha com META-060 (escrita única; a planilha e o índice `docs/changes/README.md` também têm alterações de outras frentes e ficam fora do commit da NA-0226). Próximo passo: commit, push e PR; depois homologação humana e Sonar no fechamento da versão.

### 2026-12-20T20:35:00-03:00 — CI do PR #117 e plano das limitações

Usuário pediu acompanhar a CI e planejar as limitações; decidiu tratar as limitações nesta frente e corrigir o Vite neste PR. Causas da CI:
- revisões desatualizadas da Central de Segurança (`identity` e `permissions`) e da varredura de segredos (linhas dos exemplos PEM nos locales);
- governança (decisão GO, títulos do diário sem segundos, SHA completo no PR);
- alerta crítico novo do Vite;
- falhas de download do Docker Hub em dois jobs.

Correções:
- revisão editorial dos dois controles com novo hash e `sourceRevision` da base;
- exceções Gitleaks renovadas com linha e hash integral;
- Vite 7.3.8 no frontend e Vite transitivo do Vitest atualizado para 8.4.4.

Validações:
- `build.test.cjs` 9/9 e catálogo carregado;
- Gitleaks local sem pendências da frente (a única é de um documento não commitado da NA-0223, fora do PR);
- `npm audit` sem vulnerabilidades;
- build do frontend PASS;
- Vitest focal 1517 PASS.

Limitações:
- `npm sbom` local falha pelo override intencional de `glob` (a CI passou desse passo antes);
- o resultado da CI fica para o próximo push.

Próximo passo: commit `fix(ci)`, push e limitações A, B e C.

### 2026-12-20T21:20:00-03:00 — Limitações A, B e C

Com autorização do usuário, foram implementadas e validadas as três limitações no PR #117 (detalhes em Implementação e Validação). CI do commit anterior: governança passou na reexecução após editar o PR; `upgrade-restore` falhou por erro de digest no download do Docker Hub (rede) e `csp-browser` falhou no `editor-load`, mas passou localmente com o mesmo Nginx e o mesmo build. Próximo passo: commit, push, atualizar o Tested SHA, acompanhar a CI e repetir os jobs com falha de rede.

### 2026-12-20T21:45:00-03:00 — Revisão de segurança das limitações

Revisão independente (subagente, leitura do diff `ec28becfe..8421a5799`): PASS. Achado baixo tratado: falha ao publicar o evento agora fecha localmente os túneis da réplica (teste atualizado; `vitest` auth/túneis/app-events 574 PASS, eslint e typecheck do backend PASS). Achado baixo preexistente (access token revogado abre túnel até expirar) registrado no plano como risco residual. Próximo passo: commit, push, Tested SHA e CI.

### 2026-12-20T22:05:00-03:00 — Exceção do Gitleaks do harness da extensão

CI do `8421a5799`: `static-and-secrets` falhou porque a exceção revisada de `site-terminal-real.mjs:241` (lista de nomes de migrações, sem segredo) é presa ao hash do arquivo, que mudou com a migração da NA-0226. Hash atualizado em `security/gitleaks-fixtures.json` após conferir a linha; scan local sem pendência da frente (resta só `NA-0223-radius-login/test-results.md:120`, não commitado e fora do PR).

### 2026-12-21T00:05:00-03:00 — Governança e CI final do PR #117

Os commits `8421a5799`, `697ba04f9` e `3cad80744` não tinham os trailers exigidos (Plan, Change-Date, Tests/Evidence). Com autorização do usuário, foram unidos em `69fbd6fcc` (conteúdo idêntico, diff vazio; backup local `backup/na0226-before-trailers`) e enviados com `--force-with-lease` só na branch da frente. CI em `69fbd6fcc`: todos os checks passam, exceto `upgrade-restore`, que falha antes do NA-0226 (desde 2026-12-17 na NA-0222) porque `docker/guacd.Dockerfile:31` fixa o checksum de `sqlite-libs-3.54.1-r0.apk` do Alpine edge, que foi republicado. Correção fora do escopo (revisão de dependência da cadeia de build); `sonar-real` ainda pendente na CI. Este registro fica local até o próximo commit da frente.

### 2026-12-21T09:30:00-03:00 — Revisões Sonar com fonte alterada

CI `sonar-real` do PR #117 falhou com `REVIEW_SOURCE_CHANGED`: os falsos positivos revisados SQ-0007 (`auth.routes.ts`, exemplo OpenAPI) e SQ-0248 (`ProfileView.vue`, input oculto do avatar) estão presos à linha e ao hash do arquivo, que a NA-0226 alterou. Com autorização do usuário, atualizadas só a linha e o `sourceSha256` (trecho, colunas, regra, hash da ocorrência e justificativa iguais), com revisão individual em `sonar-source-review-20261221.md`. Revisão independente (subagente, só leitura): PASS nos 5 itens (hash atual, mesmo trecho da base, campos imutáveis, justificativa válida, nenhuma outra entrada alterada). Nenhuma outra revisão de `accepted-findings.json`/`reviewed-false-positives.json` ficou com hash desatualizado. `upgrade-restore` segue falhando por causa anterior à frente (checksum do Alpine edge no `guacd.Dockerfile`).

### 2026-12-21T10:30:00-03:00 — Cobertura nova e achado do Sonar na CI

Com as revisões corrigidas, o `sonar-real` analisou o PR e reprovou por: cobertura do código novo 58,6% (mínimo 80%; 757 linhas, todos os testes passando) e um achado novo `javascript:S7737` (objeto literal como padrão de parâmetro) em `tools/frontend/connected-devices-playwright.cjs:61`. Medição local por arquivo: `connected-devices-playwright.cjs` 0/146 (não rodava na coleta), `user-device.repository.ts` 7/57 (só coberto pelo teste MySQL opcional), telas Vue entre 49% e 71%. Correções: o teste de navegador da frente entrou na coleta de cobertura (`tools/coverage/browser.mjs`, `ci-coverage-diagnostics.mjs`, testes atualizados, mesmo padrão da NA-0172) e anexa a cobertura V8 do Chromium (`attachBrowserCoverage`; captura validada localmente com ConnectedDevices, NewDeviceAlert, ProfileView, PlatformDevicesView e DeviceReportView); novo `user-device.repository.test.ts` (13 testes, Prisma simulado); S7737 corrigido com `DESKTOP_VIEWPORT` congelado. Validações: `node --test` coverage/diagnostics 104 PASS, `test:connected-devices:web` PASS, vitest `user-devices` PASS, `lint:changed` e typecheck PASS. Nenhum threshold, regra ou exclusão alterados. Confirmação da cobertura fica com a CI.

Ambiente local do usuário: aplicada a migração `20261220120000_user_devices` no MySQL local (`prisma migrate deploy`), a pedido, para a homologação.



## 2026-12-21T15:51:41-03:00 · Conferência do PR 117

Pedido de retomada. PR aberto em eec651de26a21d950b08a4146b1d82fc336f367a, integração bloqueada. [Sonar remoto](https://github.com/jefersonfq/NodeAccess/actions/runs/50798880488/job/156767594947) com cobertura nova de 74,7% (mínimo 80%), zero violações novas e coleta incompleta. Artefato sonar-real-result 17439016863 indica connected-devices com saída 1 sem expiração global. Em cópia isolada do HEAD com dependências locais, executei apenas connected-devices pelo coletor de navegador. Após incluir apps/extension, page.goto em /profile ainda excedeu 20 s em tools/frontend/connected-devices-playwright.cjs:83. O artefato não confirma a causa remota. [Upgrade e restauração](https://github.com/jefersonfq/NodeAccess/actions/runs/50798880430/job/156767594391) falhou ao montar a imagem MySQL por digest divergente na etapa 4/4, após verificação RPM bem-sucedida. Investigar a carga inicial do perfil e a imagem antes de repetir CI. Sem alteração de aplicação, reexecução do Sonar ou publicação.

## 2026-12-21T16:02:27-03:00 · Correção local da coleta e investigação da imagem

Autorizada a continuidade após revisão. PR #117 em eec651de26a21d950b08a4146b1d82fc336f367a. Ajuste LOCAL_WIP em tools/frontend/connected-devices-playwright.cjs (SHA-256 `16aa2ca13cc85023087d996860a96424163579f37d859225b492e42d3a8a8d7b`). A rota / do servidor isolado retornou a página estática de teste em vez da aplicação. A ação de desconhecer o acesso agora começa em /dashboard. A navegação inicial aguarda load com limite de 45 s. A entrada do operador no relatório exige redirecionamento a /hosts sem consultar o relatório, reutiliza dados simulados da navegação e inclui erros da página na asserção. Sem alteração de autenticação ou interface.

- Falhas intermediárias em cópia parcial e na espera de navegação. No checkout com o ajuste final, npm run test:connected-devices:web passou com API simulada e sem gateway real (avisos de proxy WebSocket). Coleta focal de connected-devices com Vite e Chromium passou em 32 s, cinco capturas V8 com o ID da execução e componentes de perfil, alerta, dispositivos e relatórios. Apenas o diretório de saída do coletor foi redirecionado para .tmp na cópia do script, com limite padrão de 120 s. ESLint, git diff --check e 74 testes Node do coletor passaram.
- test:stack:guards (6) e test:stack:prisma (1) passaram. Build local sem cache do alvo mysql em docker/state.Dockerfile passou com verificação de checksum e assinatura. test:stack:upgrade:real passou com a imagem padrão e novamente em laboratório isolado apontando para a reconstrução nodeaccess-mysql:na0226-review (e5129ffd6ba5), incluindo restauração e rollback. Grupo docker restrito aos processos de teste. Sem alteração do Dockerfile, pins ou CI.
- A causa da divergência de digest remota permanece indeterminada. As falhas do PR e os 74,7% seguem como último resultado remoto. Revalidar o candidato na CI após publicação autorizada. Sonar local pendente para o fechamento da versão. Sem commit, push ou homologação.
