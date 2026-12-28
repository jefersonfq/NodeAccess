---
change_id: NA-0232
title: Aplicar as sugestões de Lucien aos cartões de Hosts e ao menu de pessoas do terminal
type: feature
status: in-review
created_at: 2026-12-24T11:41:48-03:00
base_branch: fix/NA-0231-20261224-terminal-mirror-tabs
base_sha: 6c748b14560cbd37ba6ab53e8fa17cac1a02272c
branch: feature/NA-0232-20261224-hosts-cards
owner: jeferson
planner: Claude Code
risk: medium
issue: null
---

# NA-0232 — Cartões de Hosts

## Contexto e situação anterior

Lucien avaliou a prévia da nova tela de Hosts (`docs/analise_lucien`). Aprovou parte das ideias e apontou ressalvas sobre ícones, tamanho do cartão, aviso de agente offline e destaque ao passar o mouse.

## Problema e objetivo

Deixar o cartão mais limpo sem esconder o que impede a conexão e sem parecer que o cartão inteiro é clicável.

## Escopo

- Incluído: cartões e barra de Hosts, tags e conectados na lista, azul de ação só em Hosts, contagem e menu de pessoas no terminal, backup da estrutura anterior.
- Excluído: azul nas demais telas, ícone grande do sistema, brilho no ponteiro, redesenho geral.

## Critérios de aceitação

- [x] Conectar discreto, com cor no cartão em uso; Excluir só no menu.
- [x] Tags e conectados como ponto de cor e texto; pessoas ao passar o mouse.
- [x] Uma barra com busca ao digitar, Cards ou Lista e Mais.
- [x] Nome completo e IP copiado com um clique, sem iniciar conexão.
- [x] Ícones de linha com explicação no lugar de emojis.
- [x] Pessoa escolhe os detalhes do cartão; agente offline aparece sempre.
- [x] Terminal conta só as outras pessoas, no mesmo menu de compartilhar.
- [ ] Homologação humana.

## Estratégia técnica

Tema azul aplicado por um provedor local da tela. Preferências do cartão guardadas no navegador, registrando o que foi ocultado. Presença continua dependendo da permissão atual; sem o menu de compartilhar, o botão de pessoas permanece.

## Riscos e mitigações

| Risco | Impacto | Mitigação | Critério de parada |
|---|---|---|---|
| Ocultar detalhe importante | Conectar sem perceber bloqueio | Aviso de agente offline fora das opções | Aviso oculto |
| Copiar IP iniciar conexão | Acesso indevido | Evento isolado, testado com mouse e teclado | Navegar ao copiar |

## Matriz de testes e evidências

| Critério | Teste | Ambiente | Evidência | Obrigatório |
|---|---|---|---|---|
| Cartões, barra e opções | `test:hosts-cards:web`, dois temas | API simulada | implementation.md | sim |
| Filtros e presença em Hosts | harnesses de Hosts | API simulada | implementation.md | sim |
| Pessoas no terminal | revisão de presença e `test:terminal-experience:web` | Conexões simuladas | implementation.md | sim |

## Baseline

Base 6c748b14560cbd37ba6ab53e8fa17cac1a02272c. `hosts-personal-folders-playwright.cjs` já falha na base, à espera do painel `legacy`.

## Rollback ou recuperação

`ai/backup/hosts-ui-2026-12-24/ROLLBACK.md` ou reversão do PR. Sem migração.

## Aprovação

- Decisão: `GO`
- Aprovado por: usuário, que pediu o backup e a aplicação das sugestões
- Aprovado em: 2026-12-24
