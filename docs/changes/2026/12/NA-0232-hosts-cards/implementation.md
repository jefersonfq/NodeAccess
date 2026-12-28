# NA-0232 — Registro da implementação

## Pedido e objetivo

Guardar um backup da estrutura de Hosts e aplicar as sugestões de Lucien (`docs/analise_lucien`).

## Implementação

Base 6c748b14560cbd37ba6ab53e8fa17cac1a02272c (NA-0231). Estado: em revisão, worktree `.tmp/NA-0232`. Somente frontend.

- Backup em `ai/backup/hosts-ui-2026-12-24/`, com instruções de restauração.
- `views/HostsView.vue`: Conectar discreto; sem realce do cartão inteiro; nome completo; IP copiável; tags com ponto de cor; barra única; Mais com ações em lote, histórico e detalhes do cartão; aviso fixo de agente offline. A consulta ao servidor espera 300 ms de pausa na digitação.
- `theme/brand-accent.ts`: azul de ação, aplicado só em Hosts. Protocolos e rotas deixaram de usar verde; Telnet segue em amarelo.
- `components/HostAccessIndicator.vue` e `HostPresencePill.vue`: ícones de autenticação e conectados em texto leve.
- `services/host-view-preferences.service.ts`: detalhes ocultos guardados no navegador.
- `views/TerminalView.vue`: conectados no menu de compartilhar; contador só das outras pessoas. Sem esse menu, o botão de pessoas permanece. Permissões iguais.
- Traduções, manual e testes ajustados.

## Validação

- Ran: `test:hosts-cards:web` (novo, dois temas), presença e pastas corporativas em Hosts, revisão de presença no terminal, `test:terminal-experience:web`, formulário de host, 1.458 testes unitários, typecheck, lint, `manual:capture` e `test:manual`: PASS.
- Ran: `hosts-feedback-ux`: uma falha com a máquina ocupada; depois 3 de 3 PASS. O teste passou a esperar a lista antes de digitar.
- Ran: `hosts-personal-folders`: FAIL também na base, à espera do painel `legacy`.
- Skipped: PTY real, sem mudança em resize, WebSocket ou transporte SSH.
- Planned: `validate:sonar` no fechamento da versão.
- Manual: homologação e revisão independente pendentes. API e conexões simuladas.

## Recuperação

Seguir `ai/backup/hosts-ui-2026-12-24/ROLLBACK.md` ou reverter o PR. Sem migração.

## Pendências

- Na Lista em 1440 px, a coluna Host fica quase sem largura. Já ocorria antes e não foi alterado.
- O menu lateral e as demais telas continuam em verde.
- A escolha dos detalhes vale por navegador, não acompanha o usuário.

## Diário de interações

### 2026-12-24T11:52:47-03:00 — Backup e aplicação das sugestões

Usuário pediu o backup e a aplicação. Implementado e validado localmente, sem commit. Próximo passo: homologação.

### 2026-12-26T11:24:49-03:00 — Commit e PR

Usuário abriu a tela nova no dev e autorizou o commit e o PR. A frente foi aplicada sobre a versão atual da NA-0231, da qual depende. Homologação ainda não registrada. As exceções do Sonar e do Gitleaks presas aos arquivos alterados precisam de nova revisão.

### 2026-12-26T13:38:10-03:00 — Exceções e cobertura

Com autorização do usuário, renovadas seis exceções do Sonar e duas do Gitleaks, com revisão independente PASS. `test:hosts-cards:web` entrou na coleta de cobertura e ganhou o caso das ações em massa. Estimativa local do código novo do produto: 89%. Ran: cartões nos dois temas, presença no terminal, 345 testes das ferramentas, lint e busca por segredos: PASS. O percentual oficial sai no GitHub.

### 2026-12-26T14:44:46-03:00 — Cobertura oficial e achado de acessibilidade

No commit 60f9e4514 o Sonar mediu 68,6%, não os 89% estimados: o cálculo oficial não credita partes visuais executadas só no navegador. Também apontou S6845 no selo de pessoas conectadas.

Correção: extraídos `HostsViewOptions.vue`, `HostAgentOffline.vue` e `TerminalPresenceCount.vue`, com testes de componente. O selo virou controle acessível: abre com o mouse ou com Enter, e a lista continua aberta com o mouse sobre ela. Cinco exceções renovadas de novo, com segunda revisão independente PASS. Medição local pelo mesmo cálculo do CI: acima de 80%.

Ran: cartões nos dois temas, presença, filtros, terminal, testes unitários do frontend, 345 testes das ferramentas, typecheck, lint e manual: PASS. O tema claro, os filtros e a experiência do terminal rodaram antes do último ajuste no selo.
