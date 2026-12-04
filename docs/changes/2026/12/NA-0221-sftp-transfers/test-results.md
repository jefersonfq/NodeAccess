# NA-0221 — validação independente

Base: `311407961f2c67e0708e643b895e9fa091c5e696`. Worktree `.tmp/NA-0221`. Registro: 2026-12-04T04:43:37-03:00. Sem commit/publicação e sem VPS.

## Evidências

- Baseline antes da implementação:115 PASS/25 SKIP em SFTP backend/serviços frontend;19 testes de segurança com transporte loopback PASS. Logs `.tmp/NA-0221-sftp-baseline-unit.log` e `NA-0221-sftp-baseline-security.log`.
- Baseline browser PASS: `.tmp/NA-0221-sftp-baseline/report.json`.
- `test:sftp:web` agregado PASS, exit0: `.tmp/NA-0221-sftp-combined/report.json` contém transfers.passed:true. Harness existente chama helper novo com cobertura browser, sem alteração do coletor compartilhado.
- Simulação comprova bytes salvos de downloads binário/vazio e nome Unicode; falha HTTP sem arquivo; paste/drop local; textarea ignorado; copy/paste remoto; drop em pasta; drag com token opaco; relay entre hosts com bytes e flags bounded/exclusive; preflight sem escrita, conflito, recusa de escrita e troca de tenant durante download sem upload posterior.
- Capturas desktop (destino conferido/envio) e mobile390px revisadas, com texto/ações visíveis e distinção entre leitura e escrita. `.tmp/NA-0221-sftp-transfers/screenshots/`.
- Lint dos três arquivos de teste/harness PASS: `.tmp/NA-0221-sftp-harness-lint.log`.
- Laboratório real consolidado em duas execuções finais:10 testes API PASS na rodada integral, com1 falha browser por conexão recusada após Vite terminar externamente com sinal143 (causa não confirmada). Após restaurar Vite, reexecução somente browser PASS/10 SKIP, exit0. Não se declara a rodada integral verde. Evidências `.tmp/NA-0221-sftp-real/vitest.log` e `.tmp/NA-0221-sftp-real-browser-final/{vitest.log,summary.json}`. Ambos os laboratórios removeram contêineres e arquivo temporário de credenciais. Transporte: Fastify→ssh2→dois OpenSSH descartáveis loopback, pins de chaves públicas. Sessão/JWT/ACL/auditoria são fixtures. Rodadas anteriores corrigiram fixture de sessão, cache Vite e expectativa ASCII no teste, sem alterar autenticação produtiva.

## Revisão e limites

Origem/destino capturados, preflight repetido antes do download, escopo tenant:usuário conferido antes do upload e proteção wx autoritativa. Não identificado bypass de autorização ou redirecionamento silencioso. Upload já iniciado pode terminar no destino original após troca de contexto: não há rollback transacional. Clipboard/drop sintetizados no Chromium não comprovam clipboard nativo de todos os SOs. Download normal continua sem novo teto de buffer; relay/upload novos32MiB. Não houve alteração de resize/WebSocket/transporte terminal.

## Security Center editorial

Somente connections foi afetado. Diff de sftp.service.ts preserva openSftp, ACL connect por tenant/usuário, revogação ativa, assertTransferActive e hostVerifier obrigatório do alvo/bastion. Novidades: limite opcional download e pré-lstat/upload exclusivo. Demais arquivos de evidência sem alteração nesta frente. Atualizados review.sourceHash/sourceRevision/reviewedAt/scope e revisão/data global do catálogo; estado, claims e testsExecuted:false preservados. loadSecurityCenter PASS. Revisão editorial não representa execução de testes dos controles nem aprovação Sonar.

## Gate integral

Sem aprovação Sonar por inferência. Testes/cobertura/scanner/baseline/ledger são verificados separadamente pelo agente principal. Nenhuma baseline/ledger alterada nesta revisão.

### Cobertura real detalhada

Bytes idênticos para vazio, binário, Unicode e upload acima de1MiB; download com Content-Disposition compatível ASCII/Unicode; criação exclusiva preservando conteúdo e modo0600; disputa simultânea com um vencedor e um erro sem sobrescrever; permissão Unix negada403 sem destino; upload32MiB+1 e download bounded excedido413, download normal preservado; cópia fonte→destino em dois OpenSSH, revogação ACL entre preflight e upload negada sem arquivo. Browser real salvou download e comparou bytes, além de edição/backup/restauração e metadados auditados por fixture. Segurança/identidade reais do transporte exercidas com pins; login e banco de produção não fazem parte do laboratório.

## Adendo — revisão independente do coletor

Data: 2026-12-04T04:48:48-03:00. Fingerprint calculado diretamente com sourceInventory/sourceFingerprint do worktree: `a8a18e868283ff75c4ec94420a0e32811eb6834e9529f773a2de81cd11387c39`.

Revisados diffs de tools/coverage/browser.mjs, browser.test.mjs, tools/sonarqube/ci-coverage-diagnostics.mjs e campo captureRunId no helper SFTP. Conclusão da revisão: PASS quanto à integração obrigatória e rejeição de prova incompleta, sem antecipar resultado Sonar.

- sftp-transfers integra a lista obrigatória; destino de relatório é imposto pelo coletor e variável herdada é removida. report.json antigo é removido antes de executar.
- Exit não zero ou timeout bloqueiam; mesmo exit0 requer JSON válido, captureRunId igual à execução e16 campos booleanos estritamente true (passed e15 verificações funcionais). Relatório ausente, inválido, de execução antiga ou parcial falha. O helper grava a identidade recebida no relatório somente após todas as asserções.
- attachBrowserCoverage envolve fechamento de context/browser: o finally do helper dispara stop/flush antes de fechar. A cobertura confirma identidade/fingerprint independentemente do relatório funcional.
- Nome sftp-transfers incluído na allowlist de diagnóstico, preservando sua identificação sanitizada. Teste existente compara allowlist à lista obrigatória.
- Evidência de testes lida, sem reexecução concorrente do gate: .tmp/NA-0221-coverage-tests.log registra76 PASS,0 FAIL; novos casos cobrem timeout, exit não zero e quatro classes de prova inválida.

Nenhum arquivo app/tool/catálogo alterado nesta revisão; somente este adendo. Processo Vite permanece disponível. Sonar integral continua sendo apurado separadamente.

## Adendo — sincronização do browser e novos cenários

Registro: 2026-12-04T05:20:00-03:00. Fingerprint final lido: `2fd86e93549806a029ff5cd8f551396574459cef5bdbf516c52532900dcb0711`.

A falha anterior do gate aguardava toast de download403. Em três reproduções do original com cópia do coletor isolado e cobertura, não se reproduziu a falha:3/3PASS. Transição do menu é hipótese, não causa confirmada. Variante determinística obteve2/2PASS antes da aplicação: botão acessível Ações do arquivo, texto exato dentro dropdown visível, espera de desmontagem e confirmação da resposta403. Promise.all conecta seleção e download sem rejeição pendente mascarar diagnóstico. Não houve aumento de timeout nem remoção de asserção.

Separados helper exportado sftp-transfer-review.cjs e wrapper executável sftp-transfer-playwright.cjs, removendo comparação require.main da unidade exportada. Hook agregado chama helper; coletor mantém wrapper. Novos cenários verificam clipboard só texto com aviso Upload/arrastar, download nativo em andamento seguido de troca de tenant sem salvar arquivo e foco/paste após clicar área vazia (evento enviado ao elemento realmente focado).

Após fontes estáveis: test:sftp:web agregado PASS/exit0 (.tmp/NA-0221-sftp-combined); coletor isolado PASS/exit0 com captura `2809289e-7bfc-4645-92c8-f072b4e695c0` e flush de cobertura aceito (.tmp/NA-0221/.tmp/sftp-diagnostic/output-stable). Relatórios contêm unsupportedPasteFallback, staleTenantStopsNativeDownload e emptyAreaPasteFocus:true. Execução anterior durante edição foi corretamente rejeitada por Source changed during browser coverage; agregado anterior teve Invalid InterceptionId no CDP legado e não é declarado aprovado.

Revisão dos ajustes de aplicação: remoção de controles por includes preserva NUL/CR/LF; rejeição de barra/nome vazio/ponto permanece; subida de pasta usa varredura decrescente limitada pelo tamanho; região nomeada tabIndex-1 conserva foco de clique comprovado; ajuda usa botão nativo. Não identificado alargamento de permissão ou mudança no transporte. Os dois novos campos de fallback/stale download são obrigatórios na prova atual do coletor (18 campos). Esta revisão não antecipa novo scanner Sonar.

## Adendo — diagnóstico e correção da captura entre navegações

O LCOV integral anterior registrou56,7917205692% no diff:298/463 linhas e141/310 condições. Nenhum arquivo faltava. Maiores lacunas eram FileManager.vue (10/58 linhas alteradas,12/81 condições) e SftpTransferModal.vue (0/87 linhas,0/77 condições), apesar de fluxos comprovados. Serviço backend novo estava100%, serviços clipboard/relay também100%. Controller tinha11/12 linhas e6/8 condições, lacuna real de ramo legado tratada separadamente pelo agente principal.

A inspeção da captura Chromium bruta provou perda anterior ao remapeamento: só contexto final incluído, com Modal.setup e checkTransfer iguais a0. O helper navega repetidamente com fresh/page.goto. A opção resetOnNavigation:false não preservou esses contadores de contextos destruídos nesta execução. Prova controlada com cópia temporária e flush/restart antes de navegar produziu4capturas, incluindo Modal.setup3/browse4/send3 e checkTransfer7/transferRemoteFile3, mantendo todas as asserções funcionais.

Overlay diagnóstico **somente em memória**, com conversor e matching exato já existentes, recuperou99linhas e95condições:397/463 e236/310, estimativa81,8887451488%. Denominadores idênticos; nenhuma exclusão, tolerância de assinatura ou threshold alterado. Isso não é resultado oficial do gate e os artefatos coverage originais foram preservados. Prova em .tmp/NA-0221/.tmp/sftp-diagnostic/output-navigation.

Correção mínima aplicada somente ao helper SFTP: flush da cobertura antes de cada nova navegação e reinício da captura; fechamento final continua capturando o último contexto. Guarda independente examina apenas novos arquivos produzidos pelo próprio helper, exige captureRunId atual, quantidade igual ao número dinâmico de fresh e execução positiva dos métodos setup/browse/send/checkTransfer/transferRemoteFile. Isso impede regressão para último contexto mesmo se testes funcionais passarem. Três testes unitários PASS cobrem positivo, perda de contexto antigo, identidade antiga e relay ausente; lint PASS. Não foi necessário alterar coletor/mapa globais ou código de produto.

Revisão Vault: runtime Chromium deriva de git-common-dir e fica em .tmp do repositório compartilhado; mkdtemp cria subdiretório privado com prefixo curto, sem depender de TMPDIR público ou alongamento do caminho do worktree. Evidência de execução opt-in será registrada pelo agente principal.

### Resultado final da correção de captura e revisão do manifesto

Fingerprint atual conferido: `163e1b944fc2ccbbd650c1cc41399ee45128cedd97948097f765a39760d1a8a1`. Prova real da correção definitiva com guarda ativa PASS: captura `85d3e17c-13f9-41e4-b047-632542c48ecd`, de2026-12-04T08:55:07Z a08:56:01Z, saída .tmp/NA-0221/.tmp/sftp-diagnostic/output-guard-final. Confirma preservação por navegação e métodos da modal/relay executados; não substitui novo gate integral.

Revisão independente pós-renovação de SQ-0100: comparação estrutural do manifesto com a base confirmou IDs e ordem preservados,200 entradas integralmente iguais e somente SQ-0100 alterada nos campos range/sourceSha256/evidence. Rationale, hash da ocorrência e ruleSha256 permaneceram iguais. Novo range770–776 corresponde ao input revisado e sourceSha256 corresponde ao arquivo conferido. Vínculo à análise ca237309-90a4-441d-8af4-3feaddd93188 e consulta da definição instalada constam em review-renewal.md e evidências privadas indicadas pelo agente principal. Não houve revisão coletiva ou supressão de novos achados. Nova execução integral em andamento; nenhuma aprovação antecipada.

## Adendo — falha TLS na rodada integral subsequente

A rodada iniciada pelo supervisor3446375 apresentou Node1158PASS/1FAIL/12SKIP. Falha TLS_LAB_LIVE_FAILED, faseLIVE, exit1; não houve timeout do processo nem overflow; cleanupVerified:true. Diagnóstico privado coverage/tls-lab-diagnostics-QL1cKj/subprocess.json registra AssertionError do soak na recovery, errorTypeEOFError. Contadores cumulativos accepted343/requests343/errors30/timeouts36 incluem a fase de falhas injetadas: não representam36falhas recovery.

Investigação passiva: servidor usa deadline200ms, injeção350ms apenas na fasefaults. Recovery inicia depois de Promise.all dos clientes, pausa400ms e assert pendingOperations===0. Pending é retirado somente no finally real da operação, não no timeout. Portanto não há evidência de backlog herdado que passe despercebido por essa guarda. rejected0 não aponta estouro dos limites de admissão. CPU/DB/lentidão do ambiente permanecem hipóteses, não causa comprovada. Domínio tools/network-access e backend/network-access não possui diff nesta frente. Orquestrador Node usa concorrência2.

Repetição isolada foi preparada com orçamento, clientes e duração intactos, aguardando término de browser/scanner para não contaminar diagnóstico com carga do próprio gate. Supervisor3558798, saída .tmp/NA-0221-tls-isolated. Resultado posterior deve complementar este registro; nenhum PASS isolado substitui a falha integral.

### Repetição TLS isolada concluída

Após o validador/scanner encerrar, repetição sem mudanças de fonte nem aumento de limites: PASS/exit0,3testes,182,417s; runId `5a51d30e-3671-4b00-90d2-6bb85c934077`,2026-12-04T09:25:45Z–09:28:48Z. Report .tmp/NA-0221-tls-isolated/report.json confirma isolated:true,cleanupVerified:true e quatro checks live/health/soak/watchdog;662requisições. Prova Python exportada:89/102linhas executadas, sourceSha256 `0a19cd3c0ebe150d0ef8e82eb0085558b8c994d4711541162db94e53d40b2434`, reportSha256 `d413d3d7f88ab9f1817195a20093eb201a97390334dd7dea369d51bffed1c3ab`. Log node.log e supervisor.json no mesmo diretório. Artefatos oficiais do gate anterior não foram substituídos.

Uma tentativa inicial do supervisor abortou antes de provisionar por PATH herdado apontar a diretório Docker inacessível em /root/.codex; evidência preservada em node.log.preflight e supervisor.json.preflight. Corrigido somente PATH privado para toolchain/diretórios de sistema; nenhum arquivo app/tools/catálogo modificado, nenhum segredo impresso.

A repetição PASS demonstra que o mesmo laboratório completa fora da carga do gate, mas não prova causa ambiental específica nem descarta uma intermitência de produto/laboratório. Não reproduziu o EOFError da recovery. O orçamento200ms, falhas injetadas350ms,4clientes e30s foram preservados. A falha integral continua válida: Node1158PASS/1FAIL/12SKIP; TLS_LABORATORY_NOT_VERIFIED e PYTHON_COVERAGE_NOT_VERIFIED na rodada oficial. A última é ausência de prova causada pelo encerramento antes da exportação Python, sem evidência observada de falha independente do código Python. O PASS isolado não torna aquela rodada integral verde.

Cobertura oficial mais recente:83,2713754647% no diff,422/486linhas e250/321condições;18harnesses browserPASS. Denominador cresceu com guard/harness em relação ao diagnóstico anterior463+310; apenas o overlay diagnóstico de56,79→81,89% preservou exatamente seu denominador. Nenhuma exclusão ou threshold mudou. Aprovação integral/checkout limpo/commit permanece decisão separada do agente principal e usuário.
