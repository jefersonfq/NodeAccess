# NA-0234 — Registro da implementação

## Resumo atual

Entregas A e B prontas. Commit e PR autorizados pelo usuário em 2026-12-27; SHA e checks ficam no PR. Visual da A aprovado em 2026-12-26; a B aguarda homologação, que o usuário decidiu fazer na VPS. O PR #124 aponta para a master e reúne NA-0232 e NA-0235.

## Pedido e objetivo

Aplicar um padrão visual único às telas, tirar a Central de Segurança do topo do menu e deixar claro o próximo passo e o que fazer em caso de falha, com pouca informação visual.

## Implementação

- Cores em `theme/design-tokens.ts`; guia em `docs/design/padrao-visual.md`; `test:design` barra cor fixa nova.
- Peças compartilhadas em `components/ui/`; Início, Links, Túneis, Snippets, Arquivos e Agentes no padrão.
- `useLoadState`, `LoadProblem` e `actionErrorKey` para falhas; avisos contextuais guardados na conta em `ui.seenNotices`.
- Base `0d247a20f` (NA-0232).

## Validação

- Ran: unidade do frontend, serviço de usuários, schema de preferências, ferramentas, cores, manual e roteiros de navegador com API simulada. Resultados no diário e no PR.
- Skipped: servidor, SFTP, túnel e agente reais, leitor de tela e `test:terminal-pty:real`.
- Planned: Sonar local no fechamento da versão.
- Manual: homologação do usuário e de Lucien.

## Recuperação

Worktree `.tmp/NA-0234`, branch `feature/NA-0234-20261226-visual-foundation`, base `0d247a20f`. Visualização: Vite na porta 5234.

## Pendências

- Homologação funcional e entrada do PR #121 antes deste.
- Próximas etapas: Cofre, Auditoria e relatórios; Integrações, Configurações e Plataforma; Terminal.
- Seis exceções do gitleaks vencidas antes desta frente.

## Diário de interações

### 2026-12-28T10:10:03-03:00 — Largura e posição, e integração para a publicação

- Pedido: merge das frentes, release e VPS; antes, enriquecer os testes de tela com largura das páginas e posição dos elementos.
- Achado no teste antigo: media só o documento, mas a tela rola em um painel interno. O corte lateral podia passar despercebido.
- Novo: `layout-checks.cjs` e dois roteiros. `page-layout`: 11 telas em 10 larguras, com nomes longos, menu aberto no computador e inglês em quatro larguras. `page-layout-other`: 17 telas em 3 larguras. Recusam rolagem lateral, item cortado ou sobreposto, título que muda de lugar e margens diferentes; o próprio detector é testado. Entraram na cobertura do CI.
- Corrigido: três larguras máximas e duas margens de celular diferentes viraram a classe `na-page` (1600 px; 24 ou 16 px); Perfil estourava 151 px no celular; datas da Auditoria SFTP se sobrepunham em 1024 px; topo de Hosts espremido no celular.
- Exceções SQ-0246 e SQ-0248: só o hash do arquivo mudou (uma linha de classes em cada). Revisão independente PASS nas duas.
- Integração: master com NA-0233, e NA-0235. Conflito só no índice de mudanças.
- Ran, Node 24: os dois roteiros novos, padrão visual, cartões de Hosts, telas, listas e ações; 240 testes de telas e tema; 85 do coletor de cobertura; lint, cores e manual.
- Falhas de ambiente: `ERR_NETWORK_CHANGED` por mudança de rede do Docker de outro projeto; repetido em rede isolada, passou.
- Fora dos roteiros: telas de Plataforma, observabilidade e Painel administrativo, que exigem outro perfil ou dados próprios.
- Não executado: Sonar local (fechamento da versão), backend real e leitor de tela.

### 2026-12-27T21:00:35-03:00 — Segunda correção do Sonar do CI

- Sonar do CI reprovou em `8a5803606` por um teste unitário e pela cobertura do código novo (76,03%, mínimo 80%). Nenhum achado novo.
- Teste: `vault.administration.frontend.test.ts`. O roteiro procurava o botão "Ações"; o menu da linha agora se chama "Ações de (nome)". Corrigido o seletor.
- Cobertura: o apoio de testes das telas não executava parte dos modelos. Corrigido em `mount-screen.ts`, com `control()` para apertar e preencher como a pessoa faria.
- Testes novos: Bastions, Auditoria de sessão, código por e-mail, autenticador, listas relidas após mudança recusada, ações de Links, Snippets, Agentes, Túneis, Grupos e Início, e o comando que barra cor fixa.
- Ran: frontend e compartilhado com cobertura (1.743 passaram, 2 ignorados), ferramentas (498), cores e manual. Lint e tipos só acusam o pacote compartilhado do ambiente.
- Medição local, somando unidade e oito roteiros: o que estava descoberto nas telas caiu de 500 para 219 pontos; faltavam cerca de 101. O percentual oficial é o do CI.
- Próximo passo: conferir a nova rodada do CI.

### 2026-12-27T17:45:41-03:00 — Correções após o CI

- Sonar do CI reprovou em `3b98f7cf3`: um achado novo, um teste unitário, o roteiro `workspace-resilience` e, por consequência, a cobertura (75,97%).
- Achado procedente: o texto ao lado do interruptor de Túneis parecia clicável e não era. Virou elemento neutro.
- Roteiro dependia de atrasos fixos. Agora segura e solta a resposta, e foi dividido em listas (`workspace-resilience`) e ações (`workspace-actions`), sem retirar conferências.
- Teste unitário: não identificado naquele momento (depois: administração do Cofre), o resumo do CI não traz o nome. A suíte inteira com cobertura passou localmente (5.790).
- Ran: três roteiros das telas no modo de cobertura do CI, Túneis (ciclo e falhas), ferramentas (498), lint, cores e manual.
- `upgrade-restore` segue reprovando por `tls-agent` e `guacd` (PR #122).
- Próximo passo: conferir a nova rodada do CI.

### 2026-12-27T09:55:00-03:00 — Commit e PR

- Pedido: usuário autorizou commit e PR das frentes NA-0234 e NA-0235.
- Feito: commits e PR #124 abertos. A checagem de governança pediu cabeçalho no plano e seções neste registro; ambos completados.
- Próximo passo: acompanhar os checks e homologar.

### 2026-12-27T01:15:00-03:00 — Interação

- Pedido: repassar sucesso, erro e instabilidade nas cinco telas, enriquecer os testes visuais e melhorar o que for possível; traduzir o diagnóstico de Agentes; renovar exceções e manual; atualizar a planilha de metas. O problema da janela do agente no Windows virou a NA-0235.
- Defeitos corrigidos: falha ao atualizar apagava a lista em Links e Snippets; Agentes não avisava quando a consulta de recursos falhava e sumia com a lista quando só os instaladores falhavam; nenhuma das cinco telas se recuperava sozinha; **Atualizar** em Links podia responder pela cópia em memória; após ação recusada, a cópia em memória mantinha item inexistente (Snippets, Agentes, Túneis); pasta da árvore com falha parecia sem subpastas; dois interruptores de Túneis sem nome para leitor de tela.
- Melhorias: `LoadProblem`, `useLoadState` e `actionErrorKey`; diagnóstico de Agentes nos dois idiomas, com teste que compara o português com o catálogo compartilhado; rotação de credencial com diálogo do produto; textos de Túneis sem "forwarding".
- Roteiro novo `workspace-resilience`, registrado na cobertura do CI: lentidão, 401 com renovação, 403, 404, 409, 500, 503, conexão cortada, clique duplo, resposta atrasada e tela em inglês.
- Exceções: seis do Sonar e três do gitleaks renovadas uma a uma, com o conteúdo de cada achado inalterado e revisão independente. O revisor apontou a terceira do gitleaks (`quality-gate.yml`), que faltava. Seis do gitleaks já estavam vencidas antes desta frente e não foram tocadas.
- Planilha: META-062 criada, META-019 revisada e revisão registrada na planilha canônica.

Validações executadas:

- Unidade do frontend: 1.622 passaram, 1 ignorado; ferramentas: 123 passaram; cores: 1.216 antigas, nenhuma nova.
- Navegador, com API simulada: revisão das cinco telas, erros e instabilidade, Agentes, Túneis (ciclo e falhas), Snippets (tela, macros), Arquivos (revisão, transferências, utilitários e gerenciador), padrão visual e capturas do manual passaram.

Não executado: servidor, SFTP, túnel e agente reais; Sonar local; leitor de tela; `test:terminal-pty:real`.

### 2026-12-26T20:15:00-03:00 — Interação

- Pedido: visual da entrega A aprovado; seguir e, na entrega, revisar telas, recursos e interações com Playwright, navegador e CDP.
- Feito: entrega B do `plan.md`. Nenhum recurso removido; alguns mudaram de lugar: Novo grupo, Importar e Exportar (Snippets) em Mais; Nova pasta e Novo arquivo em Novo; Editar e Excluir (Túneis) e Definir padrão, Revogar e Excluir (Agentes) no menu ⋯. Confirmações do navegador nas exclusões de Snippets e Agentes viraram diálogo do produto.
- Achados corrigidos: a ajuda de Links ensinava variáveis inexistentes (`{ip}` em vez de `HOST.IP` entre chaves duplas); a de Túneis dizia que a porta abre no computador; falha ao carregar agentes aparecia como lista vazia; campos sem nome para leitor de tela no failover; cinco blocos desativados em Agentes removidos.
- Pendente: homologação da B; textos de diagnóstico de Agentes continuam só em português; capturas do manual; exceções do Sonar e capítulos do manual; Sonar local no fechamento; planilha de metas 2027; entregas C a E.

Validações executadas:

- Unidade do frontend: 1.608 passaram, 1 ignorado; ferramentas: 122 passaram.
- Navegador, com API simulada: revisão das cinco telas (escuro, claro, 390 px) sem exceção, erro de console, falha de rede ou controle sem nome; Túneis (ciclo e falhas), Agentes, Snippets (tela, macros e execução), manual, Arquivos (revisão, transferências, utilitários e gerenciador por CDP), padrão visual e experiência do terminal passaram.
- Lint e tipos: só os dois achados já conhecidos do ambiente (pacote compartilhado de outra frente).

Não executado: servidor, SFTP, túnel e agente reais; Sonar local; leitor de tela; `test:terminal-pty:real`.

### 2026-12-26T19:20:00-03:00 — Interação

- Pedido: seguir com a Central contextual e as sugestões da revisão visual (exceto Hosts); durante o trabalho, definir cores e estilos em lugar conhecido para futuras mudanças.
- Feito: escopo da entrega A do `plan.md`.
- Achado: salvar qualquer preferência apagava a visualização de snippets; corrigido em `user.service.ts` com teste.
- Pendente: homologação; renovação das exceções do Sonar e do manual; Sonar local no fechamento da versão; planilha de metas 2027; entregas B a E.

Validações executadas:

- Unidade (frontend, compartilhado e módulo de usuários do backend): 1.658 passaram, 2 ignorados por exigirem banco ou SSH reais.
- Navegador, com API simulada: padrão visual (escuro, claro, 390 px), Central de Segurança, Hosts nos dois temas, dispositivos, Alta disponibilidade e experiência do terminal passaram.
- Tipos do frontend: sem erro novo. O pacote compartilhado do ambiente é de outra frente, por isso a conferência usou a fonte local.
- O teste de tela pegou uma regra solta que pintava o fundo com a cor de cartão; corrigida.

Não executado: Sonar local, servidor real com `seenNotices`, leitor de tela, `test:terminal-pty:real` (sem mudança de transporte ou resize).
