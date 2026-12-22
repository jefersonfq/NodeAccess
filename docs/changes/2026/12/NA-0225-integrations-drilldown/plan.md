---
change_id: NA-0225
title: Integrações recolhíveis e cartão RADIUS no padrão visual
type: feature
status: ready-for-tests
created_at: 2026-12-18T19:10:00-03:00
base_branch: master
base_sha: fc86acad2bd53b14e87c86d16e85394525693909
branch: feature/NA-0225-20261218-integrations-drilldown
owner: Jeferson Quintana
planner: Claude Code
risk: low
issue: null
---

# NA-0225 — Integrações recolhíveis e cartão RADIUS no padrão visual

## Contexto e situação anterior

Avaliação com Playwright (API simulada, 1280×900) em `/admin/integrations`:

- O cartão RADIUS (`RadiusIntegrationCard.vue`) não segue o padrão dos demais: sem ícone, título e etiqueta fora do padrão, liga/desliga no meio do formulário, lista de transporte nativa com borda clara e todo o formulário aberto (1458 px contra 330–390 px dos outros).
- TACACS, 1Password, OIDC, Google e LDAP já usam subseções recolhíveis (`CollapsibleSection`), mas cada cartão ainda ocupa ~300 px com cabeçalho e duas ou três barras "Expandir"; OpenAI (959 px) e assistente local (1242 px) são altos.

## Problema e objetivo

Página longa e visualmente inconsistente. Objetivo: cada integração fechada vira uma linha (ícone, nome, etiqueta de estado, descrição, liga/desliga e seta); o administrador abre só a que vai configurar. RADIUS passa a seguir o mesmo cabeçalho.

## Escopo

- Incluído: componente `IntegrationPanel` (recolhimento externo por integração), aplicado a TACACS, 1Password, Jira, OIDC, RADIUS, SCIM, Google Workspace, LDAP, OpenAI e assistente local; cabeçalho RADIUS no padrão; lista de transporte com estilo do tema; abertura automática por `?section=<id>` / `#<id>` e por estado de atenção (RADIUS com falha de carga, migração ou recuperação, ou alteração pendente); harnesses ajustados para abrir o cartão.
- Excluído: regras, validações, API e fluxo de salvar de qualquer integração; cartões "Em breve" (já compactos); conteúdo das subseções.

## Critérios de aceitação

- [x] Ao abrir `/admin/integrations`, todos os cartões do escopo aparecem fechados com cabeçalho visível (estado e liga/desliga incluídos).
- [x] Botão de seta com `aria-expanded`/`aria-controls` e nome acessível; clique no cabeçalho (fora de controles) também alterna.
- [x] Interagir com o liga/desliga de um cartão fechado abre o cartão (botão salvar fica visível).
- [x] `?section=<id>` e `#<id>` abrem o cartão correspondente; `?section=network-access` mantém o comportamento atual.
- [x] RADIUS: cabeçalho com ícone, título, etiqueta pequena, descrição e liga/desliga; abre sozinho em falha de carga, migração/recuperação ou alteração pendente.
- [x] Nenhuma mudança de payload, validação ou permissão (testes unitários RADIUS e harnesses verdes).

## Estratégia técnica

`apps/frontend/src/components/integrations/IntegrationPanel.vue` encapsula o `NCard` com cabeçalho (slot) + seta e corpo com `v-show` (mantém estado e carregamentos atuais). Lê `section`/hash de `window.location` para não depender do roteador (facilita teste unitário). Mudança somente de apresentação.

## Riscos e mitigações

| Risco | Impacto | Mitigação | Critério de parada |
|---|---|---|---|
| Harnesses preenchem campos que passam a ficar ocultos | Falsos negativos | Abrir pelo botão ou por `?section=` | Harness exigir mudança de asserção de regra |
| Alerta importante oculto com cartão fechado | Problema não percebido | Etiqueta de estado no cabeçalho; RADIUS abre sozinho em atenção | — |
| Liga/desliga alterado com cartão fechado sem salvar | Alteração esquecida | Interação com o liga/desliga abre o cartão | — |

## Matriz de testes e evidências

| Critério/risco | Teste | Ambiente | Evidência | Obrigatório |
|---|---|---|---|---|
| Painel (abre/fecha, aria, deep link) | Vitest `integration-panel.test.ts` | local | saída | sim |
| RADIUS sem regressão | Vitest `radius-integration-card.test.ts` | local | saída | sim |
| OIDC, Jira, TACACS, LDAP | `test:oidc-admin:web`, `test:jira-integration:web`, `hosts-feedback-ux-playwright`, `ldap-integrations-harness` | Vite isolado + API simulada | saída | sim |
| Visual | captura Playwright antes/depois | Vite isolado | `.tmp/integrations-ui/` | sim |
| Tipos/lint | `typecheck`, `lint:changed` | local | saída | sim |
| Laboratório RADIUS completo | `tools/radius/*` | docker + RADIUS | — | ajustado, execução opcional |
| Sonar | `validate:sonar` | fechamento da versão | — | adiado |

## Baseline

Ver `implementation.md`.

## Rollback ou recuperação

Reverter o commit/PR; sem efeito em banco, configuração ou API.

## Mudanças de escopo e decisões

- Lista de transporte do RADIUS permanece `<select>` nativo (testes unitários e laboratório usam `selectOption`), só com estilo do tema.
- RADIUS sem subseções recolhíveis internas: o laboratório RADIUS (docker, não executado aqui) preenche os campos diretamente; ele passa a abrir o cartão por `?section=radius`.
- Correções necessárias em harnesses defasados antes desta frente (sem afrouxar asserções): OIDC — mock sem `licensed: true` e campo de segredo hoje oculto quando já salvo; LDAP — localização do cartão por atributo estável e espera do novo documento após navegação CDP.
- Responsivo (≤640 px): cabeçalho com liga/desliga quebra linha para o nome não ser espremido pela seta.

## Aprovação

- Decisão: `GO`
- Aprovado por: usuário ("pode ajustar fim a fim")
- Aprovado em: 2026-12-18
