# NA-0225 — Registro da implementação assistida

- Change ID: NA-0225 · Branch: `feature/NA-0225-20261218-integrations-drilldown` · Base: `master` @ `fc86acad2`
- Estado: `ready-for-tests` · Entrega: `COMMITTED` (local; sem push/PR)

## Resumo

Cada integração em `/admin/integrations` vira um cartão recolhível (`IntegrationPanel`): fechado mostra ícone, nome, etiqueta de estado, descrição, liga/desliga e seta; aberto mostra o conteúdo atual sem mudança. RADIUS passa a seguir o cabeçalho padrão (ícone "RAD", etiqueta pequena, descrição, liga/desliga no cabeçalho) e a lista de transporte usa o preenchimento dos demais campos.

Comportamentos:
- Todos iniciam fechados; `?section=<id>` ou `#<id>` abre o cartão (ids: `network-access`, `onepassword`, `jira`, `oidc`, `radius`, `scim`, `google`, `ldap`, `openai`, `local-ai`).
- Seta com `aria-expanded`/`aria-controls` e rótulo "Mostrar/Ocultar configuração de <nome>"; clique no cabeçalho fora de controles também alterna.
- Usar o liga/desliga de um cartão fechado abre o cartão (botão salvar visível).
- RADIUS abre sozinho em falha de carga, migração, recuperação ou liga/desliga alterado sem salvar.
- Corpo com `v-show`: estado, carregamento sob demanda do TACACS e formulários preservados.

## Arquivos

- Novo: `apps/frontend/src/components/integrations/IntegrationPanel.vue`, `integration-panel.test.ts`.
- `apps/frontend/src/views/admin/IntegrationsView.vue` (7 cartões envolvidos; conteúdo apenas reindentado).
- `OidcIntegrationCard.vue`, `ScimIntegrationCard.vue` (envoltório; SCIM ganhou o ícone padrão "SCIM"; SCIM recebeu correções automáticas de lint e tipos de retorno exigidos por `lint:changed`).
- `RadiusIntegrationCard.vue` (cabeçalho, liga/desliga no cabeçalho, estilos de seção e da lista) e `radius-integration-card.test.ts` (mock de `NDivider`/`NText`).
- Locales `pt-BR.json`/`en.json`: `admin.integrations.panel.expand|collapse`.
- Harnesses: `oidc-admin-playwright.cjs`, `jira-integration-playwright.cjs`, `hosts-feedback-ux-playwright.cjs`, `ldap-integrations-harness.cjs`, `tools/radius/{admin-,resilience-,}browser-cases.mjs`.

## Validações

- Ran: Vitest `components/integrations/` + `radius-integration.service.test.ts` — 67/67 PASS.
- Ran: `typecheck -w apps/frontend` — PASS; `LINT_INCLUDE_WORKTREE=true lint:changed` — PASS.
- Ran: Playwright de verificação (`.tmp/integrations-ui/verify.cjs`, API simulada, Vite isolado 5174): todos fechados (88–107 px cada; RADIUS antes 1458 px), seta/clique/Enter alternam, liga/desliga abre, links `?section=radius`, `#onepassword`, `?section=network-access` abrem só o cartão certo, sem erros de página; capturas desktop e 390 px.
- Ran: `jira-integration-playwright` — PASS (baseline PASS).
- Ran: `hosts-feedback-ux-playwright` (TACACS: inicia fechado, abre, carga sob demanda, link legado) — PASS 8/8 (baseline PASS). Uma execução falhou por dono da pasta temporária (ambiente); repetida com pasta nova: PASS.
- Ran: `oidc-admin-playwright` — FAIL pré-existente (baseline falhava na linha 102). Após correção do harness defasado passa abertura do cartão, validações de emissor Entra/Okta e preenchimento; para na linha 130 porque o produto hoje exige "testar descoberta" antes de ativar (regra posterior ao harness, fora do escopo).
- Ran: `ldap-integrations-harness` — FAIL pré-existente (baseline: seção não encontrada). Causa observada: com os mocks do harness, a área de conteúdo da página some logo após carregar (mesmo padrão na baseline). Fora do escopo.
- Skipped: laboratório RADIUS completo (`tools/radius/*`, docker + servidor RADIUS) — apenas URL ajustada para `?section=radius`.
- Skipped: `test:terminal-experience:web`/PTY — terminal não alterado.
- Planned: `validate:sonar` adiado para o fechamento da versão (pendente, não aprovado).
- Planned: validação independente e homologação humana.

## Pendências

- Homologação: abrir/fechar cada integração, liga/desliga com cartão fechado, RADIUS em migração/recuperação, tema claro, celular.
- Harnesses OIDC (descoberta obrigatória) e LDAP (conteúdo some com os mocks) seguem defasados — sugerido Change ID próprio.
- `docs/changes/README.md` e planilha de metas 2027 não atualizados (alterações não commitadas de outras frentes).
- Commit local autorizado em 2026-12-20; push e PR aguardam autorização.

## Diário de interações

### 2026-12-18T19:10-03:00 — Abertura e implementação

Usuário aprovou "ajustar fim a fim" a proposta (RADIUS no padrão e recolhimento por integração). NA-0224 commitada localmente antes (`19ba710df`); branch NA-0225 criada a partir de `master` sincronizado. Implementação e validações acima; capturas em `.tmp/integrations-ui/`.

### 2026-12-19T09:00-03:00 — Ícone do SCIM

Usuário notou o SCIM 2.0 sem ícone padrão. Confirmado com Playwright (captura antes/depois em `.tmp/integrations-ui/scim-{before,after}.png`); adicionado quadrado 48 px com a sigla "SCIM", no padrão do OIDC/RADIUS. Verificação Playwright agora afirma que todos os 10 cartões têm o ícone padrão: PASS. `lint:changed` e `typecheck`: PASS.

### 2026-12-20T10:00-03:00 — Commit local

Usuário autorizou o commit local. Commit só com os arquivos desta frente (código, testes, locales, harnesses e documentos da NA-0225); documentos de outras frentes ficaram fora. Push, PR, validação independente, homologação e Sonar seguem pendentes.
