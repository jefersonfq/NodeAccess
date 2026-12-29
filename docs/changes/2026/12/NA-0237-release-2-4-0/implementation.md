# NA-0237 — Candidata 2.4.0

Base `26a65284ca24f19c4890ae660893230593e65377`. [Plano](plan.md).

## Pedido e objetivo

Solicitadas consolidação, homologação, promoção, retenção segura das árvores e atualização da VPS.

## Implementação

Integração local sobre a master das frentes NA-0232, NA-0234, NA-0235 e NA-0236. O agente passa a 2.1.3. O cofre pelo agente continua opcional e desligado por padrão. Sem nova migração prevista.

Dos 270 caminhos de trabalho visíveis no current, 162 coincidiram com a candidata inicial, 41 com versões do Git e 67 exigiram classificação local. Preservada cópia privada conferida das duas árvores. Mantidos o lock de empacotamento mais recente, a composição da presença no terminal, a regra de design da candidata e os registros históricos separados. Integrados o guia de worktrees, as instruções de qualidade, a política de manutenção e a coleta opcional de 30 dias. Sem agendamento nem remoção.

## Validação

Ran — Revisão dos procedimentos e capturas descrita em [operação do manual](../../../../OPERATIONS-manual-pilot.md). Manual com dados de teste e experiência web do terminal passaram antes do fechamento. Preflight do Sonar local disponível. O lint global anterior falhou fora das alterações (587 erros, 4496 avisos). O CI usa lint dos arquivos alterados. Não houve relaxamento das regras.

## Recuperação

Reverter o PR e usar as imagens anteriores em caso de falha, preservando volumes e dados. Confirmar migrações antes da troca.

## Pendências

Pendências no fechamento incluem o gate local do Sonar, CI, revisão independente, homologação humana, integração e sincronização, verificação de restauração e agentes assinados. Conferir o resultado de cada execução no PR e no diário local. Preservar a versão anterior e adiar a promoção se houver bloqueios.

## Diário de interações

### 2026-12-28T20:15:52-03:00 — Consolidação e preparação para homologação

Autorizado preparar a entrega, integrar após validação e atualizar a VPS. Ran — passaram lint:changed, test:design, test:change-governance, manual:capture, manual:check-reviewed, test:manual e test:terminal-experience:web na preparação da candidata. A validação deve ser conferida contra o SHA de entrega. Manual — homologação humana pendente. Preservar os commits de origem e os registros de monitoramento locais.

### 2026-12-28T20:29:38-03:00 — Validação do candidato e ordem de promoção

Solicitada homologação na VPS antes da promoção do current. Permanecem abertas a homologação, a integração e a retenção das árvores. A conferência remota somente de leitura confirmou a versão 2.3.0 e a correspondência do descritor ativo com o Compose. O pacote anterior permanece referência de reversão.

Ran — preflight offline das revisões aprovado. O navegador completo falhou no ambiente temporário do coletor. O Chromium headless do projeto passou no pré-teste. O Vitest registrou 5.873 aprovações, 213 testes pendentes e nenhuma falha. O parser do Vitest ignorou o ponto de entrada CommonJS do agente por retornos de módulo. Há execução nos dados V8 nativos, a conferir no relatório combinado. A cobertura foi interrompida após falha de acesso ao Docker no laboratório TLS. O teste focal do laboratório passou com o grupo docker restrito ao processo e confirmou limpeza. Sonar integral ainda pendente.

Gitleaks identificou dois hashes defasados. Comparados individualmente os exemplos OpenSSH das traduções inglesa e portuguesa com a master. Mantidos os mesmos achados e as mesmas regras. Os 91 resultados do inventário anterior corresponderam às entradas após a revisão. Revalidar o conjunto final antes da publicação.

### 2026-12-28T21:13:06-03:00 — Correção focal do ensaio da extensão no PR #126

O job remoto de cobertura interrompeu na seleção das opções do gerador após a inclusão do painel do agente. O popup possuía dois elementos summary. O teste agora busca o texto exato da opção. Aguardamos o painel do agente e a lista de hosts porque os dois alteram a posição do clique. Não foram alterados o produto, as permissões ou as verificações da senha gerada.

Ran — três execuções consecutivas do fluxo de adoção com Chromium em tela virtual após aguardar a lista. Testes focais de extensão, sites e assistência passaram. No ambiente local, evitar forçar o executável headless em fluxos MV3. A execução anterior interrompeu por ausência do service worker nessa configuração. Sonar integral e CI pendentes no novo SHA.

O teste real de atualização passou no primeiro CI, mas a análise das imagens bloqueou quatro alertas MySQL após expirar a revisão. Não há autorização nova registrada para esses casos. O job macOS não obteve runner em duas tentativas. A VPS segue em 2.3.0. Nenhuma alteração de estado na produção, no current ou nas demais árvores.

### 2026-12-28T21:59:44-03:00 — Cobertura do agente e cofre

Base cd8d31d05. O CI executou os 33 roteiros de navegador, mas faltou o LCOV. O conversor do V8 rejeitava dois retornos no nível superior do módulo CommonJS. Em apps/agent/src/index.js, os modos de mensageria nativa, instalação e execução usual agora usam ramos exclusivos.

Ran — parser Vite e conversão V8 em cópia isolada, versão do agente e recusas de instalação e origem inválidas, oito testes Node. Administração do cofre passou nos 16 cenários após abreviar o caminho temporário do Chromium. A primeira repetição isolada foi interrompida. Nenhuma regra de cobertura alterada.

Reexecutar Sonar e CI sobre o commit. Pendentes revisão independente, triagem MySQL expirada, capacidade para implantação, backup e restauração. Aguardar homologação humana na VPS antes de promover o current ou remover árvores.

### 2026-12-28T22:49:11-03:00 — Reteste acumulado da 2.4.0

Base c6540e6f8. O CI executou os testes e gerou LCOV, com cobertura nova abaixo de 80% e nove ocorrências. Sonar local também reprovado. Um link temporário interferiu em validações de caminho real. Os 18 arquivos Node afetados passaram em diretório real (315 testes, 4 ignorados). O cofre passou isolado após um timeout na execução concorrente.

Correções nos três scripts de laboratório e testes para a extensão, registro Linux e geometria. Ver docs/sonarqube/NA-0237-validation.md. Ran — 75 testes Vitest da extensão, 4 de layout, 2 nativos, typecheck da extensão e lint focal sem erros. O ESLint não cobre o .mts, conferido com node --check. Sem alteração no comportamento do produto.

Próximos passos — nova validação completa em caminho real privado, CI e revisão. Continua pendente a decisão sobre a triagem MySQL expirada e a capacidade da VPS. Manter current e árvores até aprovação da homologação.

### 2026-12-28T23:41:51-03:00 — Seleção de roteiro e repetição do cofre

Base 8260cbfdb. A suíte de cobertura passou localmente (5.881 Vitest, 1.262 Node, navegador, 83,24% no diff). O Sonar local e o CI mantiveram S9383 no script visual. Corrigida a seleção pelo caminho do script. O CI também falhou na conferência agregada da matriz vault-sites. Não há identificação do caso no relatório remoto. Sem flexibilização dos testes.

Ran — lint e duas repetições locais completas de vault-sites aprovadas. O teste visual isolado precisou dos módulos virtuais do projeto. Após usar a configuração de cobertura, ambos os conjuntos passaram, com avisos de ResizeObserver. Aguardar CI, Sonar, revisão independente e decisões operacionais da VPS. Sem promoção ou remoção.

### 2026-12-29T00:29:54-03:00 — Tratamento de falhas no roteiro visual

Base 1e2240b20. Ubuntu e CI concluíram a cobertura acima de 83% e os testes passaram. Persistiu S9383. A consulta ao próprio Sonar corrigiu o diagnóstico anterior. Ajustado o retorno de runLayoutReview no script de laboratório. Ran — lint, rejeição sintética com saída 1, seleção padrão e alternativa em servidor isolado com avisos de ResizeObserver. Próximos passos — revalidar Sonar e CI. Permanecem a triagem MySQL expirada, espaço para implantação e revisão independente. Preservar current e árvores até aprovação.

### 2026-12-29T06:18:48-03:00 — Revisão da imagem MySQL

Base 90f43d3dd. Sonar anterior aprovado localmente e no CI, cobertura local do diff de 83,19%. Autorizada a continuação das duas ações propostas. A revisão independente confirmou com ressalvas os quatro alertas exatos. Atualizados somente datas e referência documental em security/image-triage.json. Evidência em image-review.md. Os testes de política passaram. Reprodução com 15 registros selecionou somente os quatro previstos e nenhum no instante de expiração.

Nova varredura e gates pendentes para o novo SHA. Arquivamento dos pacotes 2.1.0 em andamento. Sem promoção, merge ou alteração do serviço ativo. Próximos passos incluem verificar espaço, identidade do pacote, backup e restauração antes da homologação na VPS.

### 2026-12-29T07:37:48-03:00 — Correção do Redis solicitada para implantação

Base 2dde9d886. A compilação 8.2.13 exclui Vector Sets. Atualizados Docker, Compose, release, ensaios e CI. A verificação de imagem mantém o resultado bruto e comprova ausência do componente com a identidade e as camadas do binário analisado. Ver redis-review.md. A revisão independente detectou diferença entre o ID de índice e o digest de configuração do Grype, tratada com vínculo explícito das camadas.

Ran — 14 testes de política, atualização e pacote, lint focal, prova de leitura e retorno RDB com dados sintéticos, Grype local. Aguardar validação completa no SHA, imagens finais, backup com restauração e homologação. Não promover current, master ou remover árvores.

### 2026-12-29T07:38:55-03:00 — Revalidação do inventário de exemplos

Base 277158e5c. Gitleaks reconheceu três registros com hash integral desatualizado. Conferidos individualmente sonarqube.yml L30, mysql-harness.py L89 e site-terminal-real.mjs L241. As três linhas permanecem idênticas e a única diferença de cada arquivo é a tag do Redis. Atualizados os hashes e a data, sem inclusão ou alteração das regras. Aguardar nova varredura, Sonar e CI do SHA resultante.

### 2026-12-29T07:59:34-03:00 — Revalidação do catálogo de segurança

Base 8465c711c. O novo pin do Redis em sonarqube.yml alterou o hash do controle quality. O build do frontend bloqueou os fluxos dependentes, inclusive o ensaio de RADIUS. Revi os quatro arquivos do controle. O conteúdo anterior corresponde ao hash já revisado, a única mudança foi a tag do Redis e o texto público segue válido. Atualizados data, revisão e hash do catálogo sem alterar verificações ou registrar execução de testes no inventário editorial.

Ran — 9 testes da Central de Segurança e build de shared e frontend passaram no clone isolado da NA-0237. Aguardar suíte integral, Sonar, CI, validação dos pacotes e restauração antes da homologação.

### 2026-12-29T08:55:21-03:00 — Ordenação dos identificadores e isolamento de cache

Base 692a421fc. CI aprovou atualização, restauração e sete imagens, mas apontou S2871 em duas comparações. Localmente os testes passaram e a cobertura do diff chegou a 83,35%. O scanner parou por falta de acesso à pasta criada pelo Grype. Caches preservados fora da árvore. Dois achados documentados em docs/sonarqube/NA-0237-validation.md e corrigidos com comparador explícito. Ran — 14 testes, lint e Grype da imagem corrigida aprovados. Aguardar CI e validação integral no novo SHA antes de fechar o pacote e homologar.
