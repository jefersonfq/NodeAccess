# NA-0234 — Registro da implementação

## Resumo atual

Entregas A e B prontas. Commit e PR autorizados pelo usuário em 2026-12-27; SHA e checks ficam no PR. Visual da A aprovado em 2026-12-26; a B aguarda homologação. O PR parte da NA-0232 (PR #121), que entra antes.

## Recuperação

Worktree `.tmp/NA-0234`, branch `feature/NA-0234-20261226-visual-foundation`, base `0d247a20f`. Visualização: Vite na porta 5234.

## Diário de interações

### 2026-12-27 01:15 -03:00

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

### 2026-12-26 20:15 -03:00

- Pedido: visual da entrega A aprovado; seguir e, na entrega, revisar telas, recursos e interações com Playwright, navegador e CDP.
- Feito: entrega B do `plan.md`. Nenhum recurso removido; alguns mudaram de lugar: Novo grupo, Importar e Exportar (Snippets) em Mais; Nova pasta e Novo arquivo em Novo; Editar e Excluir (Túneis) e Definir padrão, Revogar e Excluir (Agentes) no menu ⋯. Confirmações do navegador nas exclusões de Snippets e Agentes viraram diálogo do produto.
- Achados corrigidos: a ajuda de Links ensinava variáveis inexistentes (`{ip}` em vez de `{{HOST.IP}}`); a de Túneis dizia que a porta abre no computador; falha ao carregar agentes aparecia como lista vazia; campos sem nome para leitor de tela no failover; cinco blocos desativados em Agentes removidos.
- Pendente: homologação da B; textos de diagnóstico de Agentes continuam só em português; capturas do manual; exceções do Sonar e capítulos do manual; Sonar local no fechamento; planilha de metas 2027; entregas C a E.

Validações executadas:

- Unidade do frontend: 1.608 passaram, 1 ignorado; ferramentas: 122 passaram.
- Navegador, com API simulada: revisão das cinco telas (escuro, claro, 390 px) sem exceção, erro de console, falha de rede ou controle sem nome; Túneis (ciclo e falhas), Agentes, Snippets (tela, macros e execução), manual, Arquivos (revisão, transferências, utilitários e gerenciador por CDP), padrão visual e experiência do terminal passaram.
- Lint e tipos: só os dois achados já conhecidos do ambiente (pacote compartilhado de outra frente).

Não executado: servidor, SFTP, túnel e agente reais; Sonar local; leitor de tela; `test:terminal-pty:real`.

### 2026-12-26 19:20 -03:00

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
