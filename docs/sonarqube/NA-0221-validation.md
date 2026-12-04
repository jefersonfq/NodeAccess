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
