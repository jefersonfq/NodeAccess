# NA-0230 — Integração local das doze frentes

## Pedido e objetivo

Reunir as funcionalidades na pasta NodeAccess-current e distinguir código, validação e implantação. Base 55b831859bc1f7bda57e8dca6550b41388c96873 do PR #117, incluindo master até fc86acad2. Branch local feature/NA-0230-20261221-local-integration. Alterações sem commit. Os números de PR identificam origens. Não houve publicação nem merge remoto nesta integração.

## Resultado em 22/12/2026

Banco de desenvolvimento atualizado com backup verificado. 161/161 migrações. [Varredura](image-review.md) das sete imagens aprovada com seis falsos positivos sob revisão até 28/12 às 00h UTC. [Quality Gate do SonarQube](../../../../sonarqube/NA-0230-validation.md) aprovado. A reconciliação local permanece bloqueada por alterações sem commit. Sem implantação ou fechamento de versão.

## Situação da pasta atual

| Funcionalidade | Código na pasta | Origem e limite |
|---|---|---|
| NA-0206 — Cofre e extensão do navegador | Presente | Master, PR #95. Instalação da extensão não conferida |
| NA-0217 a 0219 — RDP e acesso gráfico | Presente | Master, PRs #106, #108 e #110. Serviço local difere da imagem prevista |
| NA-0220 — Presença no terminal | Integrado localmente | Trabalho sobre 311407961. Navegador validado |
| NA-0221 — Transferências SFTP | Presente | Master, PR #114 |
| NA-0222 — Fila persistente e retomada SFTP | Integrado localmente | PR #116, 23601636f. Duas migrações aplicadas e verificadas em desenvolvimento |
| NA-0223 — Login RADIUS | Presente | Master, PR #115. PKI operacional não homologada nesta rodada |
| NA-0224 — Reconexão e salvamento do terminal | Integrado localmente | 19ba710df. Testes focais e de terminal |
| NA-0225 — Painéis recolhíveis de integrações | Integrado localmente | dd5033804. OIDC e Jira no navegador |
| NA-0226 — Dispositivos conectados | Presente na base local | PR #117, 55b831859. Navegador validado |
| NA-0227 — Túneis SSH | Integrado localmente | Trabalho sobre fc86acad2. Preservada a revogação por login da NA-0226 |
| NA-0228 — SQLite nas imagens | Integrado localmente | PR #118, f2a6d1926. Imagens em execução preservadas |
| NA-0229 — Dependências e imagens | Integrado localmente | Trabalho sobre f2a6d1926. Sete imagens aprovadas localmente com seis falsos positivos em triagem até 28/12 às 00h UTC |

## Implementação

- Composição isolada por diferenças das sete origens, preservando documentos locais. A revisão independente conferiu 161 registros de origem, incluindo sobreposições. Reconciliação de túneis, rotas, SFTP, traduções, diagnósticos de cobertura, manual e catálogo. Agente 2.1.2 alinhado ao lockfile com Vite 7.3.8.
- A consulta de encaminhamento filtra por identificador, host ativo e tenant. Revalidada a evidência de permissões sem ampliar as afirmações públicas. Registro de rotas síncronas adaptado ao contrato de plugin do Fastify. O teste OIDC segue descoberta, política em Configurações, confirmação de impacto e painel de identidades. A autenticação do produto não foi modificada para ajustar o teste.
- O Dockerfile usa Guacamole 1.6.0 na imagem nodeaccess-guacd:1.6.0-1 e preserva guacamole-2328.patch e na0218-last-frame.patch. O binário consultado em nodeaccess-guacd informou 1.5.5. A versão não comprova quais patches estão ativos nem a razão da escolha. Nenhum contêiner foi substituído.

## Validação

- No candidato isolado, instalação limpa, geração Prisma, typecheck, builds backend e frontend e security:check passaram. Vitest com 505 testes aprovados e 18 omitidos, inclusive suítes opt-in. Node com 455 aprovados e mais 9 da Central de Segurança. ESLint focal com 0 erros e 48 avisos, incluindo arquivos ignorados pela configuração.
- Navegador com Chromium e dados de demonstração. Passaram experiência de terminal, presença, encaminhamentos, ciclo de sessão, dispositivos, SFTP, Jira, OIDC e Central de Segurança. Manual com 3 testes Node, 18 Vitest, verificação editorial e captura. Revisão das imagens descrita em [operações do manual](../../../../OPERATIONS-manual-pilot.md).
- PTY real em laboratório descartável com top e htop, API, gateway, OpenSSH, MySQL e Redis. As 161 migrações foram aplicadas no banco descartável. PTY anterior ao ajuste de lint no registro de rotas dos túneis. Sem repetição integral após ajustes de revisão e testes.
- Na pasta canônica, 140 caminhos do patch idênticos ao candidato e reversão verificada em simulação. Cliente Prisma regenerado após guardar a pasta gerada anterior que continha arquivo de outro proprietário. Build de shared, manual:check-reviewed e 9 testes da Central de Segurança passaram. API, gateway e frontend responderam HTTP 200 após recarga. Saúde HTTP não comprova uso da fila SFTP.
- Antes do fechamento, banco local consultado somente para leitura. 159 de 161 migrações concluídas. Pendentes 20261204202000_sftp_transfer_control e 20261204212000_sftp_transfer_chunks.

## Recuperação

Preservados os worktrees de origem. O patch local em .tmp/NA-0230/.tmp/combined.patch cobre apenas a composição inicial, antes dos ajustes de fechamento, exceto o registro NA-0230, o índice e o planejamento. Antes de reverter, verificar novas edições e simular com git apply --reverse --check. Regenerar o cliente Prisma e shared para a versão escolhida. Cópias locais original-roadmap.xlsx e original-index.md na mesma pasta temporária. Não reverter dados do usuário.

## Pendências

- Após autorização explícita, consolidar em commit isolado, conferir o SHA e executar novamente npm run validate:sonar em checkout limpo.

- Homologar com o agente e o ambiente de destino.
- Revalidar a [triagem das imagens](image-review.md) ao vencer ou mudar a composição. CI conjunta, homologação e implantação não realizadas.

## Diário de interações

### 2026-12-21T21:23:43-03:00 — Consolidação local solicitada pelo usuário

Integradas as sete frentes ausentes e verificadas as cinco já presentes. Atualizados índice, manual e planejamento. Próxima decisão sobre backup e migrações SFTP. Serviços gráficos e dados preservados.

### 2026-12-21T21:56:13-03:00 — Preparação do fechamento

Aplicação autorizada das duas migrações após backup privado verificado com gzip e SHA-256. Prisma deploy e status, 161/161 concluídas, quatro tabelas confirmadas. Cópia em .tmp/close230/mysql.sql.gz. Triagem autorizada até 28/12 às 00h UTC sob condição de revisão independente e nova varredura. Parecer independente favorável individual e 349 testes de política aprovados. [Análise](image-review.md).

Candidato local sem commit sobre 55b831859, base de cobertura fc86acad2, impressão do inventário de fontes e políticas d913429b989afa408cae36aac14569f0e5192a12945fcc48d7f3f79b0c047ab1. O quality:context encontrou evidências anteriores desatualizadas. Ambiente validado após preservar cache gerado de root em node_modules/.vite-before-na0230. Executar o Sonar consolidado da versão.

### 2026-12-21T22:22:38-03:00 — Diagnóstico e repetição da validação

Primeira execução interrompida por SIGTERM durante a coleta Node. Vitest registrou dois timeouts no cofre com builds concorrentes. O teste focal com o build ativo falhou e, após o término dos builds e da varredura, os cinco testes dos dois arquivos passaram em série sem mudanças no código ou nos prazos. Inventário inalterado. Repetir a validação completa sem builds com NODEACCESS_TEST_MAX_WORKERS=2, mantendo critérios e base.

### 2026-12-21T22:45:08-03:00 — Cobertura do navegador

Vitest 5710 aprovados e 212 omitidos. Node 1242 aprovados e 12 omitidos. A coleta de navegador falhou antes do scanner porque a revisão de acessibilidade S6853 procurava o seletor do agente no componente anterior. Atualizado o mapeamento para TunnelLocalPublish com associação de ID, tradução, foco e referência histórica. Nenhum achado removido. Quatro testes do parser e revisão com 44 rótulos e dez controles nativos aprovados. Novo candidato de6af27a633c3bd46c155796e90d16c6ede6eae844ee0b79f52e7a80c847df4d.

### 2026-12-21T23:43:52-03:00 — Correções após análise incompleta

A coleta anterior registrou 68,34% nas mudanças com falhas no clone independente e no laboratório de migrações da extensão. O scanner parou em diretórios temporários do Grype sem permissão de travessia. Corrigidos acessos apenas nesses caches, seleção do componente conforme o checkout e inventário explícito das duas migrações. Laboratório real da extensão aprovado com dez migrações e SSH. Cinco testes do clone e parser e 151 testes dos coletores passaram.

Adicionados os fluxos já existentes de encaminhamentos, ciclo do túnel, OIDC, Jira e gerenciador SFTP à cobertura com Chromium. Orçamento cumulativo de 30 minutos para os 25 roteiros, prazos individuais e critérios preservados. Corrigida a exibição SCIM sem depender de realce de sintaxe, validada no navegador. Testes de autorização SFTP, capacidade, fila, auditoria e descarte de respostas tardias. Foram 83 testes focais aprovados. A cobertura apenas dos seis arquivos de teste falhou nos limites globais dos serviços, sem valor de aprovação. Typecheck, lint dos testes corrigidos e imagens de frontend verificados. Repetição integral após correções no candidato 5fb851968ec65e99dbbf9368d790d0f557879db2d027d2d4fe89fa46ee0e112f, sem reaproveitar medições anteriores.

### 2026-12-22T00:38:37-03:00 — Quatro achados do Sonar

Análise a21daaf9-4762-4c16-97be-3668c2063182 verificada, 25 roteiros de navegador, cobertura agregada de mudanças 81,82% e cobertura nova do servidor 85,2%. Gate reprovado por quatro apontamentos. Corrigidos corte linear do nome de arquivo de terminal, DNS reservado no mock de túneis e espera do evento de presença. Quatro testes de exportação, fluxos de presença e túneis, manual atualizado e conferido (3 + 18), lint e rebuild com Grype de ambos os frontends passaram. Parecer independente e [conferência dos 14 registros](sonar-review.md), 41 testes de reconciliação passaram. O procedimento de salvar a saída do terminal não mudou.

A versão canônica tem alterações sem commit. A reconciliação exige checkout limpo e blobs no SHA, autorização específica solicitada. Reexecutar o gate completo para verificar código e servidor mesmo enquanto a reconciliação estiver pendente.

### 2026-12-22T01:26:35-03:00 — Conferência da versão

Solicitação de aplicar as migrações, resolver achados e rodar Sonar antes do fechamento. A composição corrigida passou na cobertura e no servidor. Única falha restante na validação local, REVIEW_CHECKOUT_CHANGED. O histórico de ensaios anteriores foi substituído pelo [resultado final](../../../../sonarqube/NA-0230-validation.md) para este candidato. O endereço e token SCIM usam texto monoespaçado com quebra, sem alteração da autorização. Aguardando autorização para commit local isolado. Sem push, merge ou publicação.

### 2026-12-22T13:54:35-03:00 — Conferência de integração

Pedido de verificar atualização e integração. A base 55b831859 contém master fc86acad2 e seis commits da NA-0226. As 130 branches remotas conferiram com as referências locais. Antes deste registro, os 140 caminhos alterados fora de docs, ai e AGENTS.md coincidiram em conteúdo e permissão de execução com .tmp/NA-0230. As 51 diferenças restantes são documentais ou de orientação. Nenhum conflito no índice e git diff --check passou nos dois checkouts. NA-0227 tem commit local separado b37f539c6, com os módulos de túneis incorporados na composição.

Os PRs #116, #117 e #118 permaneciam abertos com falhas de CI. #61 e #62 são rascunhos anteriores fora do escopo das doze frentes. Conferência de Git e evidências, sem novos testes funcionais, Sonar, commit, merge ou implantação. Próximo passo após autorização para commit isolado da candidata: reconciliar os achados e validar o SHA consolidado, tratar CI e definir a integração remota sem duplicar as frentes.

### 2026-12-22T14:24:17-03:00 — Candidata isolada

Autorizado o fechamento após conferir NA-0222, NA-0226 e NA-0228. Os três PRs seguem abertos em master fc86acad2. A candidata na branch feature/NA-0230-20261222-release-candidate incorpora a fila SFTP e a biblioteca SQLite assinada sobre a base de dispositivos 55b831859. O plano desta cópia identifica a branch isolada. Nenhuma mudança no checkout de desenvolvimento.

Testes focais de SFTP e dispositivos com 323 aprovados e 36 omitidos. Manual e ambiente aprovados. O npm 11 recusou o SBOM por causa do override de glob. Auditoria com npm 12.2.1 da CI passou sem achados. Validar reconciliação, terminal, CI e Sonar no commit limpo antes de homologação e merge. Sem publicação em produção.

### 2026-12-22T14:26:57-03:00 — Consolidação para master

A branch feature/NA-0230-20261222-consolidated reúne a árvore de c592dee91 sobre master fc86acad2 em uma mudança NA-0230. Corrigidos o cabeçalho de validação exigido pela governança e a base do plano. Ran: pré-validação offline das revisões e PTY real top/htop passaram na candidata anterior. Planned: testes de terminal e Sonar no SHA consolidado. Manual: homologação pendente.

### 2026-12-22T17:20:47-03:00 — Correção dos três checks do PR #119

Pedido de corrigir static-quality, static-and-secrets e csp-browser. Reproduzidos os 46 avisos do lint. Ajustados três templates e o retorno de useTerminalPresence. Renovados três hashes do Gitleaks após revisão independente, sem alterar as regras ou linhas aceitas. O relatório do GitHub registra MONACO_LOAD_FAILED e uma falha de requisição classificada como OTHER. A causa exata não foi reproduzida localmente. A prova continua usando o CDN real. Pode recarregar uma vez em falhas de transporte conhecidas ou HTTP 429/502/503/504 do Monaco, sem violação adicional de política. Falhas desconhecidas, permanentes ou repetidas continuam bloqueantes.

Ran: lint dos arquivos alterados sem avisos, typecheck, build, 9 testes de prova CSP, Nginx HTTP e HTTPS com edição e worker reais, WebSocket, teste negativo de CDN, terminal de produção e test:terminal-experience:web passaram. Gitleaks com 91 ocorrências conferidas e Semgrep com 1.079 alvos sem achados na varredura local. O procedimento do terminal permanece igual. Planned: conferir os checks e o Sonar do novo SHA. Sem merge, homologação ou implantação.

### 2026-12-22T18:05:43-03:00 — Revalidação do manual

No PR #119 os três checks solicitados passaram em 260194993. A formatação exigiu revisar o capítulo de terminal. Ran: capturas em cópia isolada, teste negativo de CDN, terminal e 21 testes do manual aprovados. Sem mudança de procedimento. Manifesto e evidência editorial atualizados. O Sonar remoto passou. A execução local falhou no timeout da fixture de clone e no fechamento do navegador durante a coleta. Os dois testes passaram isoladamente com cobertura do navegador ativa no segundo. Planned: validar novamente no SHA consolidado. Sem merge ou implantação.

### 2026-12-22T18:57:40-03:00 — Atualização autorizada de dependências

A CI de 702174b79 aprovou os três checks originais e o manual. npm audit encontrou GHSA-6746-99mh-37fc e GHSA-67xj-gfww-g738. Atualizados axios 1.20.0 para 1.23.0 e postcss-selector-parser 7.1.6 para 7.2.1 no lockfile. Sem alteração dos intervalos ou política de auditoria. Ran: instalação limpa, builds shared/frontend, 73 testes focais, auditoria sem alertas, RADIUS, terminal e dispositivos passaram. Falhas de tempo no laboratório TLS antes e depois da atualização, na carga saudável e na recuperação. Asserções e limites preservados. Planned: validação consolidada do novo SHA.

### 2026-12-22T19:35:27-03:00 — Teste de terminal no PR #119

A CI de 9ebb601a2 aprovou lint, segredos, CSP, manual, dependências e TLS. agent-ui-e2e e sonar-real verificavam a consulta antes da resposta. O Playwright agora aguarda o GET da página 2 e valida apenas consultas novas. Sem mudança de produto. Ran: test:terminal-experience:web aprovado em cópia e na worktree com cobertura. Na validação local, TLS e RADIUS passaram, mas o teste OIDC expirou no controle LDAP. Planned: conferir CI e Sonar integral do candidato.

### 2026-12-22T23:47:54-03:00 — Correção dos dados de teste em oidc-admin

Base 26585207e. O teste fornecia uma lista para LDAP e omitia o estado de prontidão de OpenAI. Ajustados Google, LDAP e OpenAI aos esquemas públicos, exigindo os três cartões no teste de teclado. Sem alteração no produto ou no lockfile. Ran: node --check, ESLint, três esquemas e revisão independente estática passaram. Em cópia limpa do candidato com Axios 1.23.0, Playwright com cobertura passou, falhou no controle LDAP ao retirar somente readinessStatus desse provedor e passou após restaurá-lo. Cópia inicial com dependências reaproveitadas teve falhas de carregamento e foi descartada como evidência positiva. Planned: validar CI e npm run validate:sonar no SHA consolidado.

### 2026-12-23T00:26:19-03:00 — HA no PR #119

Base d504a3615. OIDC aprovado local e remotamente. Sonar parou em HA, cobertura local do novo código 76,3%, gate reprovado. As verificações imediatas falhavam em resultados distintos de seis operações assíncronas no desktop e celular. Aguardar a visibilidade com os mesmos seletores antes da verificação. Sem alteração de produto. Ran: Playwright HA completo em cópia limpa com cobertura, node --check, ESLint e revisão independente. Planned: nova CI e npm run validate:sonar. No SHA anterior o registro Docker limitou downloads e o runner macOS não iniciou.

### 2026-12-23T01:09:59-03:00 — Teclado remoto no teste de auditoria

Base 07783db61. HA e Sonar remoto passaram. O gate local parou em audit-input com cobertura nova de 76,6%. O teste enviava Tab logo após a criação do canvas. Aguardar Ctrl+Alt+Del, visível apenas em sessão gráfica conectada. Nenhuma alteração em WebSocket, teclado ou aplicação. Ran: erro de keydown 65289 reproduzido em teste focal e resolvido em cópia isolada com a espera antes do foco. Revisão independente, ESLint e node --check aprovados. Planned: validar novamente o SHA consolidado.

### 2026-12-23T06:25:01-03:00 — NA-0226, revogação em lotes e leitura de sessões por usuário

Base b32fc547e. Autorizada correção dos dois achados da revisão. AppEventBus e UserSessionRevocationService compartilham o limite de referências e preservam o tratamento de falha por lote. LoginSessionRegistry percorre o índice com ZSCAN para consultas individuais, antes de remover entradas, elimina duplicatas e limita as consultas de metadados. As consultas gerais de presença e contagem por dispositivo continuam limitadas. Sem alteração de API, esquema ou interface. Custo residual proporcional ao tamanho do índice.

Ran: três regressões reproduzidas antes da mudança. Após a correção, 157 testes passaram em 13 arquivos, incluindo Redis, MySQL descartável com migrações e túneis SSH. Experimento sintético com 10103 entradas no Redis, consulta de 102 sessões em 127 ms em uma execução, 101 revogadas, atual e de outro usuário preservadas. ESLint, typecheck do backend e revisão independente estática aprovados. Planned: validar o candidato consolidado com npm run validate:sonar e CI do PR #119. Sem merge ou implantação.

### 2026-12-23T08:35:22-03:00 — Preparação do agente para release 2.3.0

Base bb8dd2b69. Usuário informou homologação funcional desse SHA e autorizou merge após aprovação dos testes. Pedido de fechar a versão e atualizar a VPS. Alteração restrita ao empacotamento, sem alteração das funções do agente. Lock de @yao-pkg/pkg 6.27.0, pkg-fetch 3.6.11, vfs 0.4.0 e override tar 8.1.12. Os três runtimes x64 correspondem aos hashes do pacote. Builds experimentais, Node 24.24.0 executado em Linux e Windows, macOS verificado estaticamente. Após alinhar o override, instalação isolada com Node 24.22.1 e npm 12.2.1, npm ls tar, 19 testes de segurança e auditoria do agente sem vulnerabilidades. Revisão independente focal com ressalvas.

Pré-verificação da VPS somente leitura. Versão 2.2.0-na0216.1, 158 migrações sem divergência, duas de SFTP e uma de dispositivos pendentes. Procedimento local atualizado para 161 migrações, 26 testes sintéticos. Após a primeira gravação NEW_DEVICE_LOGIN, bloquear retorno ao Prisma antigo e preservar a auditoria. A prova de restauração e os artefatos assinados continuam pendentes.

Rodadas locais sob contenção tiveram timeout em flows e na fase saudável do TLS. O cofre completou cenários, mas o lock mudou durante o teste, invalidando a evidência. Revalidar isoladamente e depois executar npm run validate:sonar e CI no candidato consolidado. Sem aprovação técnica ou implantação.

### 2026-12-23T10:03:19-03:00 — Correção de clique duplo e isolamento do laboratório TLS

Base 62376a23b. CI com 18 aprovações e publicação Windows omitida após o GitHub disponibilizar runner macOS. Localmente, validate:sonar encerrou sem LCOV. Vitest com um processo e Node excederam 20 minutos cada, houve falhas de navegador e migração TLS. A carga chegou a superar 50 para 16 CPUs. Os 78 testes focais Node passaram depois.

Reproduzido clique duplo abrindo duas abas com o segundo evento processado 650 ms depois do primeiro. Os quatro botões de TerminalSessionsNavigator ignoram repetições nativas, preservando teclado e a proteção temporal do pai. Para cumprir lint:changed no componente, explicitados retornos, removido async sem espera e aplicado o formatador de template. Nenhuma mudança de layout ou transporte. Prova temporária verificou primeira abertura, segundo evento ignorado, Enter e clique independente. Após uma falha de autocomplete na rodada inicial, passaram test:terminal-experience:web com Vite 7.3.8, ESLint, vue-tsc, test:manual, manual:check-reviewed e cinco capturas revisadas. Procedimento inalterado.

O MySQL descartável do laboratório TLS usa tmpfs limitado a 512 MiB dentro do limite de 1 GiB, sem alterar testes ou prazos. Após colisão de python.xml numa execução focal, o novo diretório exclusivo permitiu verificar exportação, limpeza, live, health, soak e watchdog. Três testes aprovados. Revisão independente focal com ressalvas. O cofre do usuário passou. No administrativo, Chromium registrou ERR_NETWORK_CHANGED durante carregamento de módulos locais. O fluxo de diagnóstico ultrapassou o limite global em execução sob carga. Revalidar isoladamente e no consolidado. Sem merge ou implantação.

### 2026-12-23T10:11:20-03:00 — Retorno ao painel e candidato consolidado

O administrativo passou isolado (2/2). O diagnóstico ultrapassou 120 s nas recargas completas do painel e na finalização. Após os quatro destinos de teclado, voltar pelo histórico e confirmar rota e operador, mantendo a abertura direta inicial. Passaram os seis cenários sem erros de página ou timeout, 95 testes do coletor, node --check e ESLint do componente sem avisos. Revisão independente estática sem bloqueio. Revalidar o novo SHA local e remotamente antes da implantação.

### 2026-12-23T11:22:17-03:00 — Regressões automatizadas da seleção de hosts

Base 0cb9a7197 homologada pelo usuário para merge condicionado aos gates. Todos os testes da CI passaram, mas a cobertura nova ficou em 79,83%. Localmente validate:sonar verificou a análise sem achados inesperados, com cobertura de 79,56% e falha geral. Passaram 1.245 testes Node com TLS real. Falharam a navegação de catálogo do cofre e a compilação TypeScript antes da criação de recursos do cenário OpenSSH de extensão. Na repetição focal do cofre, duas falhas de rede e TypeError no navegador. Sem aprovação de testes.

Seis regressões Vue exercitam repetição atrasada, teclado, autorização, falhas, cache, paginação e busca obsoleta no componente real. Revisão estática e reforço de asserções, 6/6 Vitest, ESLint sem avisos e typecheck frontend passaram. Somente testes e registro, sem mudança no produto homologado. Revalidar CI, ensaios locais isolados e Sonar antes do merge. Sem implantação.
