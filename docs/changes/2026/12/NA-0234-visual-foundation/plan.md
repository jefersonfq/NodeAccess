# NA-0234 — Padrão visual único, Central de Segurança contextual e telas-piloto

- Data: 2026-12-26 · Base: `0d247a20f349bbfc61ad45f517f81fe31bfa8010` (NA-0232, PR #121)
- Branch: `feature/NA-0234-20261226-visual-foundation`

## Contexto e situação anterior

A revisão visual apontou cores soltas em cada tela, títulos e ações diferentes, avisos permanentes e tema claro com texto ilegível. A Central de Segurança ocupava lugar fixo no menu principal. O azul da NA-0232 valia só em Hosts.

## Problema e objetivo

Dar ao produto um padrão único, com um lugar certo para cada mudança de aparência, e telas que mostrem o próximo passo com pouca informação visual.

## Escopo

Entrega A (esta frente):
- `design-tokens.ts` como origem única; tema global; guia `docs/design/padrao-visual.md`; verificação de cor fixa nova.
- Peças comuns em `components/ui/`.
- Central de Segurança no menu da pessoa; avisos únicos em Segredos e Auditoria, com "Entendi" salvo na conta.
- Início com próximos passos, sessões abertas e uso resumido.
- Piloto em Grupos, Bastions e Usuários; tema claro de Login, Links e Alta disponibilidade.

Entrega B (mesma frente, após aprovação visual da A em 2026-12-26; a A ainda não tem commit que sirva de base para outra):
- Arquivos, Túneis, Links, Snippets e Agentes no padrão: ajuda no "?", ações secundárias no menu ⋯, situação em palavra e cor, telas vazias com próximo passo.
- Peça `SegmentedControl` e revisão de tela com observação por CDP.

Próximas, cada uma com Change ID próprio: (C) Cofre, Auditoria, Painel e relatórios; (D) Integrações, Configurações, Perfil e Plataforma; (E) Terminal.

Fora: tela de Hosts (aprovada na NA-0232), terminal, permissões e autenticação.

## Critérios de aceitação

- Mudar uma cor em `design-tokens.ts` altera telas e componentes nos dois temas.
- Texto com contraste mínimo de 4,5:1 nos três fundos.
- Aviso aparece uma vez por pessoa e assunto, não bloqueia e acompanha a conta.
- Nenhuma ação existente deixa de estar disponível.
- Sem rolagem lateral da página em 390 px.

## Estratégia técnica

Variáveis `--na-*` aplicadas no `body` a partir do mesmo arquivo que alimenta a Naive UI. Nomes antigos continuam, apontando para os três fundos. `ui.seenNotices` é campo opcional nas preferências já existentes: sem migração de banco nem rota nova. O serviço também passa a preservar `snippets` ao salvar outra preferência; antes voltava ao valor inicial.

## Riscos e mitigações

- Mudança de tom em todas as telas: nomes antigos mantidos, captura nos dois temas, telas não revisadas ficam para as próximas entregas.
- Servidor antigo ignora `seenNotices`: o aviso reaparece ao recarregar, sem erro.
- Exceções do Sonar e capítulos do manual vencem pela mudança de arquivos: renovar com revisão independente antes do PR.

## Matriz de testes e evidências

| Item | Verificação |
| --- | --- |
| Cores e contraste | `theme/design-tokens.test.ts`, `npm run test:design` |
| Peças e telas | `views/standard-screens.test.ts`, `services/home-story.test.ts` |
| Aviso por conta | `services/user-preferences.service.test.ts`, testes de `user.service` e do esquema |
| Navegador, escuro, claro e 390 px | `npm run test:visual-standard:web` |
| Cinco telas da entrega B, com CDP | `npm run test:workspace-screens:web`, `views/workspace-screens.test.ts` |
| Erros e instabilidade nas cinco telas | `npm run test:workspace-resilience:web`, `services/action-error.test.ts` |
| Central | `npm run test:security-center:web` |
| Terminal e Hosts sem regressão | `test:terminal-experience:web`, `test:hosts-cards:web` |

## Baseline

`0d247a20f` com 1.216 cores fixas ainda nas telas após esta entrega (`tools/design/colors-baseline.json`).

## Rollback ou recuperação

Reverter o commit. O campo extra nas preferências é ignorado pela versão anterior.

## Aprovação

Decisão: GO_WITH_RISKS para desenvolvimento, pelo pedido do usuário em 2026-12-26. Homologação visual pendente.
