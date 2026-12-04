# NA-0221 — Validação Sonar

## Primeira análise integral encerrada
Análise 9c94f0d7-f866-47d9-8dfb-703bcc450506, 2026-12-04T07:52:39Z–08:10:14Z.
Base/head:311407961f2c67e0708e643b895e9fa091c5e696, working tree não commitado.
Fingerprint:a8a18e868283ff75c4ec94420a0e32811eb6834e9529f773a2de81cd11387c39.
Resultado:FAIL/exit1, análise verificada; sem aprovação.
Evidência privada: .tmp/NA-0221/.sonar-reports/validation-1796370759878-741d8ef1-661b-47fa-9ad9-35b6621bc87f/validation.json.

- Vitest:5126 PASS,2 FAIL,205 pendentes/opt-in. Contrato SFTP antigo sem lstat no mock; ensaio Vault abortou por Unix socket longo no worktree.
- Node:1156 PASS,0 FAIL,12 SKIP; laboratório TLS verificado nessa rodada.
- Browser:5 cenários PASS, SFTP falhou aguardando mensagem de download recusado; demais não executados após falha. Causa dessa intermitência não reproduzida em3 repetições; não atribuir automaticamente ao produto ou ao ambiente.
- Cobertura local do diff:36,6255%, incompleta devido falha do browser; limiar80 não atingido. Gate servidor:71,3% no período PREVIOUS_VERSION, não comparável diretamente à base local.
- Seis achados novos abaixo. Nenhum hotspot pendente reportado.
- REVIEW_SOURCE_CHANGED: revisões anteriores vinculadas a arquivos alterados não verificadas. Reconcile também exige checkout/commit correspondentes. Manifesto/ledger/baseline não foram alterados.

## Achados e correções

A segunda análise confirmou ausência dos seis achados abaixo; não foram marcados aceitos nem excluídos.

| Achado | Regra / arquivo | Correção implementada | Evidência |
|---|---|---|---|
| 63bef71d-a481-4874-8c29-9d1b062d8b33 | Web:S6845 — FileManager.vue,636 | Região identificada, foco por clique com tabindex=-1; sem tabstop redundante no container | Browser confirma foco na área vazia e paste no elemento ativo; removido na análise ca237309-90a4-441d-8af4-3feaddd93188 |
| c11c17b5-8aa3-4aa6-bec8-363357cad6ea | Web:S6845 — FileManager.vue,675 | Ajuda usa botão nativo e tooltip por clique, utilizável pelo teclado | Lint e revisão de interface; removido na análise ca237309-90a4-441d-8af4-3feaddd93188 |
| 10b60db7-11b9-4cd2-9507-86871604e95e | typescript:S8786 — SftpTransferModal.vue,60 | Remoção de barras finais por índice decrescente linear, sem regex com backtracking | Testes de navegação no browser; removido na análise ca237309-90a4-441d-8af4-3feaddd93188 |
| 336738f2-d8cd-4025-b74e-e9ba60c00b32 | typescript:S6324 — sftp-transfer.ts,14 | Validação explícita NUL/CR/LF com includes, sem controles em regex | Unitários de caminhos inválidos; removido na análise ca237309-90a4-441d-8af4-3feaddd93188 |
| 4a600b5a-6e4b-4e33-b3e9-3322607cab4a | typescript:S6324 — sftp-transfer.ts,14 | Mesmo tratamento para nome do arquivo | Unitários de caminhos inválidos; removido na análise ca237309-90a4-441d-8af4-3feaddd93188 |
| 8e45b590-22d7-4bd2-86f1-60f9b8fc074a | javascript:S3403 — helper executável,252 | Separação review reutilizável / wrapper CLI; remove comparação require.main===module | Harness agregado e coletor isolado PASS; removido na análise ca237309-90a4-441d-8af4-3feaddd93188 |

## Correções de validação
Contrato SFTP atualizado sem enfraquecer asserções, incluindo conflito, permissão e limite de download. Suite direcionada final92 PASS.
Harness Vault passa a respeitar TMPDIR curto fornecido pelo executor; não altera auth/JWE/asserções. Execução opt-in:3 PASS após correção, sem alterar critérios. Nova análise integral em andamento.
Harness SFTP usa botão de ações, dropdown visível/desmontado e resposta403 explícita, mantendo os cenários e os prazos. Repetições isoladas e agregado finais PASS.
Coletor exige18 provas booleanas e captureRunId; ausência/parcial/stale/inválido bloqueiam.76 testes do coletor/diagnóstico PASS.

## Rodadas descartadas
Tentativas iniciais não contaram como análise final: houve mudança editorial/fingerprint e inclusão de cenário obrigatório. SIGTERM deixou descendentes do coletor síncrono; todas as árvores de análise pertencentes à tarefa foram encerradas antes da rodada integral acima. Evidências antigas nunca equivalem a aprovação do candidato.

## Segunda análise integral encerrada
2026-12-04T08:23:02Z–08:52:08Z, análise ca237309-90a4-441d-8af4-3feaddd93188; fingerprint2fd86e93549806a029ff5cd8f551396574459cef5bdbf516c52532900dcb0711, mesma base/head sem commit. FAIL, não aprovado.
- Vitest5133 PASS/0 FAIL/205 pendentes; Node1156 PASS/0 FAIL/12 SKIP; todos18 cenários obrigatórios Chromium PASS.
- Cobertura local56,7917%:463linhas(298cobertas)+310condições(141cobertas). Prova isolada confirmou que navegações sucessivas do helper SFTP descartavam cobertura anterior: setup/modal e relay apareciam zero apesar das asserções reais. Flush/restart antes de fresh preservou4capturas; overlay diagnóstico exato elevou a81,8887% sem mudar o denominador. Esse diagnóstico não substitui nova rodada oficial.
- Seis achados anteriores ausentes. Novo c0e145c9-08b1-4e3c-b642-6fcb58bb1805, typescript:S5443, frontend-harness.mts54: uso de TMPDIR. Corrigido derivando diretório .tmp canônico de git-common-dir, mantendo mkdtemp privado/umask077; fonte curta para Unix socket. Remoção comprovada pela análise0283b816-73ef-4a32-b1bc-2fe07269df4d.
- Gate do servidor: cobertura83,8% no períodoPREVIOUS_VERSION e duplicação0,08163% passaram; nova violação1 reprovou. Cobertura local continua independente e reprovada.
- REVIEW_SOURCE_CHANGED antes da renovação individualSQ-0100. Renovação aplicada depois, com justificativa/revisão independente/verificação da ocorrência/regra em review-renewal.md; demais200 entradas iguais. Reconcile ainda exige checkout limpo e blobs correspondentes ao commit.
- Evidência: .sonar-reports/validation-1796372582991-6b1df619-8140-4504-8338-96f1b9f63102/validation.json no worktree. Resumos/cobertura anteriores preservados em .tmp/NA-0221-gate-second no projeto canônico.

## Nova rodada
Captura por navegação corrigida no helper, com guard e regressões para perda de contexto/identidade; três novos testes de compatibilidade controller passaram (21total do arquivo). Nova execução integral iniciada após estabilização; nenhum resultado antecipado.

## Terceira análise — fontes finais
2026-12-04T08:55:36Z–09:24:40Z, analysisId0283b816-73ef-4a32-b1bc-2fe07269df4d. Fingerprint163e1b944fc2ccbbd650c1cc41399ee45128cedd97948097f765a39760d1a8a1; base/head311407961f2c67e0708e643b895e9fa091c5e696 com alterações não commitadas.
- Quality Gate servidor OK: new_coverage83,9% (PREVIOUS_VERSION), duplicação0,08152%, novos achados0. Comparison PASS, unexpected[], hotspots0. S5443 removido; sem supressão.
- Cobertura local do diff PASS83,2713754647%:422/486linhas e250/321condições. O denominador cresceu por guard/harness; não foi reduzido. Não confundir com o overlay diagnóstico da rodada anterior.
- Vitest5136 PASS/0 FAIL/205 pendentes. Inclui3 cenários Vault frontend após alteração do diretório temporário.
- Node1158 PASS/1 FAIL/12 SKIP. LaboratórioTLS: falha LIVE na fase recovery, EOFError; nenhum diff no domínioTLS. Cleanup verificado. Ausência de pythonCoverage decorre de encerramento antes do bloco de exportação, não de falha Python independente observada.
- Chromium18/18 PASS, incluindo SFTP e guard de preservação das capturas por navegação.
- validate:sonar FAIL/exit1: TESTS_OR_COVERAGE_FAILED e REVIEWED_FINDINGS_NOT_VERIFIED. Erro REVIEW_CHECKOUT_CHANGED; não declarar análise global aprovada por gate servidor verde.
- Repetição TLS isolada09:25:45Z–09:28:48Z:3 PASS/0 FAIL, limites e asserções intactos. Evidência .tmp/NA-0221-tls-isolated; não substitui a rodada integral falha. Causa ambiental continua hipótese, não conclusão.
- Evidência integral: .tmp/NA-0221/.sonar-reports/validation-1796374536365-d4be9713-9d81-43d3-91a8-c7947b39f429/validation.json. Fontes finais preservadas.

Próximo gate: autorização explícita para commit local; depois repetir validação integral no SHA/checkout limpo, mantendo investigação TLS se reincidir. Sem autorização de push/merge/deploy. Todos os demais achados/registros preservados.

## Gate no commit — PASS

### 2026-12-04T07:28:32.629657-03:00 — Commit local e gate integral aprovados
Usuário autorizou commit local. Criado ff380134095a72ef562a098c4ac2843a27b1d6f6 na branch feature/NA-0221-sftp-transfers; checkout limpo. validate:sonar PASS/exit0, análise 700efdb6-253f-473d-b83c-6020b73342dc, sem falhas/avisos/achados novos/hotspots. Vitest5136 PASS/0 FAIL/205 condicionais; Node1159 PASS/0 FAIL/12 SKIP, incluindo laboratório TLS e prova Python; Chromium18/18 PASS. Cobertura local83,2714%. Revisões verificadas:201 unchanged, nenhuma transição proposta/aplicada. Evidência privada: .tmp/NA-0221/.sonar-reports/validation-1796378336926-6026631a-fbdd-46aa-bff4-b1e1a4be997c/validation.json.
Estados: LOCAL_WIP clear; COMMITTED complete; PUSHED/MERGED/MASTER_SYNCED pending; PR_OPEN manual. Código continua apenas no worktree, não no master canônico. Nenhum push/PR/merge/deploy realizado ou autorizado. Roadmap META-056 continua corretamente como validação local/integração pendente; sem mudança de escopo ou nova escrita necessária. Registro pós-gate somente na documentação canônica e evidência externa ao checkout, para preservar o SHA validado; não afirmar que este adendo integra o commit. A revisão automática recusou staging amplo; staging por lista exata dos43 arquivos foi aprovado e executado, sem bloqueio remanescente. Próximo passo de entrega é integração/publicação, mediante autorização própria; NA-0220 permanece separada.

### 2026-12-04T09:50:59-03:00 — Gate corretivo aprovado e PR atualizado
Ran: validate:sonar PASS/exit 0 no checkout limpo b8e9a65653610cc9ba487f766bd3fc9ddacc329a, análise 22474120-3814-425d-b430-7bd29dc46102. Vitest 5.193 PASS/205 condicionais; Node 1.184 PASS/12 SKIP; Chromium 18/18 PASS; cobertura 83,165829% (800/923 linhas, 524/669 condições), missing[]. Nenhum novo achado, hotspot pendente, warning ou revisão não verificada. Evidência privada: .tmp/NA-0221/.sonar-reports/validation-1796386208362-13a65cfd-f02e-46b5-9192-15f511fa1d08/validation.json. Lacuna de atribuição de callbacks da fixture browser permanece contabilizada no denominador; nenhum threshold ou exclusão alterado. Scanner JS/TS levou 7min29s, acima das rodadas anteriores, mas terminou sem intervenção ou prova de OOM.
Push autorizado concluído para feature/NA-0221-20261204-sftp-transfers; PR114 atualizado no mesmo SHA. Estados consultados: LOCAL_WIP clear; COMMITTED/PUSHED/PR_OPEN complete; MERGED/MASTER_SYNCED pending. Código ainda somente no worktree, sem deploy. CI remoto acionado: Sonar https://github.com/jefersonfq/NodeAccess/actions/runs/47337904243 e testes/build https://github.com/jefersonfq/NodeAccess/actions/runs/47337904352. Checks remotos em execução, não aprovados antecipadamente. Próximo passo: conferir checks/revisões atuais, integrar e sincronizar master preservando documentos; só então iniciar implementação NA-0222.

### 2026-12-04T10:19:39-03:00 — Falha remota preservada e repetição controlada
Run Sonar 47337904243, tentativa 1, job 145057900914: FAIL em vault-adoption (exit 1, timedOut false), sem categoria/linha disponível no artefato sanitizado. Vitest 5.193 PASS/205 condicionais, Node exit 0, cobertura 83,165829% PASS, SFTP e vault-sites PASS, Quality Gate Sonar OK/zero novos achados/hotspots. Merge sintético 90f828… tem os pais base+candidato e árvore idêntica a b8e9a656, confirmado via API. Onze outros checks remotos PASS. Não atribuir falha a ambiente/flake sem evidência.
Revisor confirmou que adoption-smoke.mjs não mudou, mas smoke-kit compartilhado recebeu diagnóstico sanitizado; não afirmar cadeia inteira inalterada. Uma única repetição integral do job falho foi iniciada no mesmo SHA, sem mudar asserções/limites/código. Se falhar novamente, coletar diagnóstico antes de repetir. Evidência privada: .tmp/NA0221agent-validation/remote-sonar-b8-artifact/sonar-ci-summary.json (artefato 15846590327) e remote-sonar-b8-private.log. Governança reprovou apenas o marcador Tested SHA no PR; metadata corrigida e novo check PASS, sem commit. Preview descartável 5193 encerrado com identidade validada; logs preservados em .tmp/NA-0221-download-vite-cleanup.json.

### 2026-12-04T11:03:39-03:00 — Instrumentação após a segunda falha remota
Tentativa 2 do run 47337904243: FAIL por NODE_TESTS_FAILED, TLS_LABORATORY_NOT_VERIFIED e PYTHON_COVERAGE_NOT_VERIFIED. Todos os 18 browsers, incluindo adoption e SFTP, passaram; Vitest 5.193 PASS, cobertura 83,165829%, Quality Gate Sonar OK e zero novos achados/hotspots. Artefato 15847863493 criado em 2026-12-04T13:48:02Z; resumo iniciou 13:23:52Z e terminou 13:48:01Z, dentro da tentativa 2 iniciada 13:18:01Z. Evidência em .tmp/NA0221agent-validation/remote-monitor-b8-final.json e remote-sonar-b8-attempt2-artifact/sonar-ci-summary.json. Nenhuma terceira repetição do mesmo código.
A ausência de prova TLS/Python não demonstra qual teste falhou. Inspeção não comprovou corrida em recovery; reload é comando negado no teste, não reinício do daemon. Implementada somente instrumentação: leitura limitada/nofollow de coverage/tls-lab.json com allowlist e extração limitada de error JSON do adoption pelo sanitizador existente. Sem mensagens, paths, stdout/stderr ou stacks publicados; sem alterar produto, asserções, limites ou verdicts. Ran: baseline 32 PASS; novo conjunto 44 PASS e lint PASS; revisão independente reproduziu 44/44 PASS e diffcheck PASS, parecer GO_WITH_RISKS em ci-diagnostic-extension-review.md. Ran: security:scan PASS/exit 0 em 2026-12-04T14:03:48.457Z, 43 fixtures revisadas/zero pendentes, Semgrep zero achados/erros e 1.022 alvos; .tmp/NA-0221-security-diagnostics/reports/scan-summary.json. Gates integrais do futuro SHA ainda pendentes. Instrumentação não prova correção causal.

### 2026-12-04T11:07:47-03:00 — Candidato diagnóstico publicado e gates paralelos
Criado 12add2a85638a42bf699a9996625ccd5884f5406, oito arquivos de ferramentas/documentação, hooks preservados. Ran: 44 testes direcionados novamente no SHA commitado PASS; worktree limpo; git diff b8e9a656 -- apps packages vazio. Fontes funcionais, transporte SSH/SFTP e manual permanecem idênticos aos validados em b8e9a656; não atribuir uma nova execução de laboratório real ao novo commit.
Publicação autorizada e PR114 atualizado com Tested SHA correto, baseline e gates pendentes separados. LOCAL_WIP clear; COMMITTED/PUSHED/PR_OPEN complete; MERGED/MASTER_SYNCED pending; código ainda no worktree. validate:sonar local iniciou no mesmo SHA (supervisor 1239910, logs .tmp/NA-0221-sonar-12add2a85*); CI remoto em paralelo, run https://github.com/jefersonfq/NodeAccess/actions/runs/47350373248. Os testes direcionados aprovam a instrumentação, não substituem os gates integrais. Não há aprovação de merge nem deploy. Registro canônico pós-commit, checkout de análise preservado.

### 2026-12-04T11:24:19-03:00 — Falha de teclado identificada no CI instrumentado
Run 47350373248, SHA 12add2a85638a42bf699a9996625ccd5884f5406: sonar-real FAIL; onze outros checks PASS. Diagnóstico TIMEOUT em terminal-experience-playwright.cjs:658:14 aguardando aria-expanded=false após o segundo Enter na pasta corporativa 810. Primeiro Enter/expansão passou; não presumir causa de foco, ambiente ou produto sem reprodução. Vitest 5.193 PASS; Node exit 0/TLS e Python verificados; navegador interrompido no terceiro harness; LCOV ausente e CI_FRESH_LCOV_REQUIRED impediram análises Sonar.
Artefato 15849714108 criado em 2026-12-04T14:18:34Z, execução interna 14:10:37.907Z–14:18:33.447Z; digest e árvore idêntica ao candidato confirmados pelo revisor. Evidência em .tmp/NA0221agent-validation/remote-monitor-12add2a85-final.json e remote-sonar-12add2a85-attempt1-artifact/sonar-ci-summary.json. Nenhum retry. Gate local em execução já passou Vitest 5.193, Node 1.196/TLS/cleanup e terminal/SFTP. Investigação em cópia temporária instrumentada do harness, sem alterar o checkout congelado ou seus critérios.

## Rodada local 12add2a85 — PASS
Execução 2026-12-04T14:05:55.699Z–14:39:36.476Z, npm run validate:sonar exit 0, analysisId 28239165-5f60-4917-9f21-157037beab42. SHA 12add2a85638a42bf699a9996625ccd5884f5406; base 311407961f2c67e0708e643b895e9fa091c5e696. Vitest 5.193 PASS/205 condicionais, Node 1.196 PASS/12 SKIP, TLS/Python verificados, 18 browsers PASS. Diff 84,262485%: 852/975 linhas + 599/747 condições; missing vazio. Gate OK, analysisVerified/reviewsVerified true, zero achados novos/hotspots/falhas/avisos. Evidência privada validation-1796393155697-88baeaa5-98da-4cc5-a0b2-a4ab6f20cc83/validation.json e coverage/summary.json. CI remoto continua FAIL no teclado; instrumentação futura requer novo gate no seu SHA.

## Candidato 2af441bb — FAIL nas revisões, testes PASS
Local: análise 70fe4d8d-a86d-449f-b8f3-13c351f7cf55, 2026-12-04T14:51:16.230Z–15:20:16.654Z, REVIEWED_FINDINGS_NOT_VERIFIED. Remoto: run 47358331496, análise 0deb6c02-16b4-4683-a8ee-386293856180, REVIEW_SOURCE_CHANGED. Vitest 5.193 PASS, Node local 1.205 PASS, TLS/Python verificados e 18 browsers PASS; diff 85,083468%, missing vazio. Evidências privadas validation-1796395876228-215f7c30-bc57-4444-bc78-f45462a40840/validation.json e remote-monitor-2af441bb-final.json.
Achados afetados SQ-0437/0438/0439, javascript:S1313: o import deslocou linhas22/39/40 para23/40/41 sem alterar seu conteúdo. Hash de fonte exige renovação individual e revisão independente; nenhum limiar/regra/exclusão alterado. Renovação ainda proposta, não aprovada por este registro. Gate de testes verde não supera revisão não verificada.

### Renovação individual após revisão independente
| ID | Regra | Alteração de binding | Evidência |
| --- | --- | --- | --- |
| SQ-0437 | javascript:S1313 | Fonte 9d18d28b… → 5c2013e2…; linha22→23, literal/offsets/hash de issue preservados | s1313-review-renewal.json: host sintético/FakeWebSocket |
| SQ-0438 | javascript:S1313 | Mesmo hash de fonte; linha39→40, demais campos preservados | s1313-review-renewal.json: host sintético de retry |
| SQ-0439 | javascript:S1313 | Mesmo hash de fonte; linha40→41, demais campos preservados | s1313-review-renewal.json: fixture com conexão bloqueada |
Parecer GO_INDIVIDUAL_RENEWAL em docs/changes/2026/12/NA-0221-sftp-transfers/s1313-review-renewal-independent.md. Metadados confirmados por consulta local readonly na análise70fe4d8d/revision2af; 198 demais entradas preservadas. Manifesto atualizado sem redução de regras/limites; próximo SHA ainda requer preflight e gates integrais.

## Candidato99c0ba2a8 — local PASS; remoto FAIL por TLS
Local análise73d35628-4260-42ee-9126-ecf831e81a92, analysisVerified/reviewsVerified true; todos os testes PASS e cobertura85,083468%. Remoto análise80f57599-da82-4a07-8873-0c3f568de17a: revisões201/GateOK, mas laboratório TLS LIVE/code1 reprovou; isso é FAIL mesmo com gate Sonar verde. Artefato15858989825 e remote-monitor-99c0ba2a-final.json preservados. Três revisões renovadas verificadas em ambas as análises; investigação agora focal no laboratório, sem mudança de fonte nem retry integral.

## Diagnóstico LIVE posterior ao99c — validação focal
Instrumentação somente no tooling, sem alterar prazos/assertions/status.35testes+lintPASS e revisãoindependenteGO_WITH_RISKS;201hashesSonar íntegros. TLSrealPASS418requests/4checks/cleanup,NodeV8+Pythonhabilitados e nenhum marcador em sucesso comfaultsinjetadas; evidência docs/changes/2026/12/NA-0221-sftp-transfers/tls-soak-real-validation.json. Gates integrais do próximoSHA pendentes. Nenhuma nova baseline/exclusão/threshold aprovada por essa validação focal.

### 2026-12-04T14:16:33-03:00 — cd45ed044
Local integral PASS (análise28ed4c84-d736-42bc-99bb-32deec6249aa; revisões verificadas). Remoto FAIL NODE_TESTS_FAILED; TLS/Python, 18 browsers e Sonar OK não anulam a falha. Análise remota c9fbde88-9544-4227-a75e-7ef5021847ac, diff85,7%, zero inesperados/hotspots. Artefato15865283612 validado; nome/assertiva Node indisponíveis. Merge bloqueado; diagnóstico limitado planejado, sem renovar baseline ou reduzir regras.

Diagnóstico Node: revisão independente confirmou201sourceHashes e seis fingerprints;78 testes focais e security:scan PASS. Nenhuma baseline/regra/threshold alterada. Gate integral do próximo candidato continua obrigatório.

### 2026-12-04T15:08:49-03:00 — c96644f3f
Local integral PASS, análise c4d5ae73-7ba2-4c9e-b66c-66f253c66303. Remoto FAIL por único teste Node de diagnóstico TLS; demais testes e Sonar OK não anulam a falha. Dependência dist reproduzida; correção somente da fixture em revisão. Nenhuma regra, baseline ou threshold reduzida.

Correção da fixture:5/5 com e sem V8 pelo autor,5/5 independente;201sourceHashes preservados, security:scan PASS. Nenhuma reatribuição de cobertura ou redução de gate; resultado integral no novo SHA pendente.
