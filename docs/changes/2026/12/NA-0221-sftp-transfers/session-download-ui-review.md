# Validação UI do download pela sessão — NA-0221

Registro: 2026-12-04T08:54:00-03:00. Base: `100c950a5992c8c9be8d34fe3be75e26d86b43c7`. Worktree `.tmp/NA-0221`. Sem commit nesta tarefa.

## Escopo e evidência

Novo `tools/frontend/sftp-session-download-review.cjs`, chamado pelo harness SFTP existente. A interface, Pinia e os serviços reais de canal/download são executados em Chromium. O transporte é registrado na API do canal com respostas sintéticas; **este ensaio não comprova SSH, agente ou gateway reais**. As fixtures não copiam credenciais nem abrem conexões externas.

Os 18 campos de prova anteriores foram preservados e 9 adicionados: binário, vazio, Unicode, erros, capability antiga, proprietário do canal, cancelamento por contexto, ausência de fallback REST de download e progresso mobile.

- Binário de 65.537 bytes, blocos de 64 KiB, arquivo vazio e nome Unicode: bytes salvos comparados integralmente.
- Erros de acesso/tamanho e canal sem capability: mensagens e ausência de arquivo salvo.
- Canal substituído enquanto o segundo bloco aguarda: nenhuma continuação ou cancelamento pelo novo proprietário; o novo canal aceita uma operação posterior.
- Troca de tenant com download em voo: cancelamento no canal original, liberação do handle sintético, resposta atrasada sem salvar Blob.
- Nenhuma chamada REST de download durante os cenários de sessão. A navegação inicial e os cenários REST legados continuam simulados separadamente.
- Progresso em 390 × 844 e mensagens de erro fotografados e inspecionados; controles e percentual visíveis.

## Resultados executados

Ensaio funcional completo: PASS. Logs privados: `.tmp/NA-0221-session-download-ui.log`; relatório e capturas em `.tmp/NA-0221-session-download-ui/`.

Ensaio instrumentado: PASS, 7 capturas de navegações preservadas. Run ID `fd115ebe-1a70-46a5-99a9-a5a756b0f4d2`; logs e artefatos em `.tmp/NA-0221-session-download-instrumented.log`, `.tmp/NA-0221-session-download-instrumented/` e `.tmp/NA-0221-session-download-captures/`. Execução observada de `downloadViaTerminalSftp`, `readChunk`, `validStart`, `terminalDownloadChannel` e `finishAbort`.

Depois dessa rodada, o coletor foi fortalecido para exigir os 27 campos e o guard passou a exigir também execução dos dois serviços de sessão. As 7 capturas anteriores passaram no guard fortalecido. Essa reavaliação é um replay diagnóstico, **não uma nova execução com o fingerprint posterior à alteração do guard**.

Testes do coletor, guard e diagnóstico CI: **102 PASS**, zero falhas. Há testes negativos individuais para cada um dos 9 novos campos ausente ou false, e para fonte ausente/não executada nos serviços. ESLint dos cinco arquivos do harness/coletor alterados e `git diff --check`: PASS.

## Manual

Skill `.agents/skills/nodeaccess-manual/SKILL.md` aplicada. Capítulo SFTP atualizado com download pela sessão, 32 MiB, progresso, aborto por mudança de contexto, ausência de conexão direta alternativa, compatibilidade e atualização de backend/gateway antes ou junto do frontend. Manifesto passou a mapear os novos serviços frontend e backend.

`test:manual`: 2 Node + 18 Vitest PASS. `manual:capture` contra frontend privado 5194, versão dev: PASS; cinco capítulos, ajuda contextual, 60 estados de compartilhamento e dois ciclos de tenant. Cinco imagens inspecionadas; três PNGs mudaram (SFTP, terminal e compartilhamento), Hosts e Tenants permaneceram idênticos. Texto e enquadramento revisados com dados sintéticos.

Revisão editorial concluída em 2026-12-04T08:58:20-03:00: hashes apenas de SFTP e Terminal atualizados por loadManual(); manual:check-reviewed PASS5/5. Procedimento do Terminal preservado, revisado contra o delta de useTerminal (capability e proprietário do transporte). Terminal-experience do agente principal confirmado result:passed em .tmp/NA-0221-session-terminal-experience.json. Resumo PTY fornecido pelo principal confirmado ok:true,exitCode0,browserCleanup:true; este revisor não executou o laboratório.

## Intercorrências e limites

Primeiro Vite foi iniciado com cwd inadequado e respondeu erro na rota; corrigido apenas o processo próprio para cwd apps/frontend, rota /terminal HTTP 200. Primeira tentativa de browser falhou em saveAs por ENOENT no artefato temporário Playwright, antes dos novos cenários. Não reproduziu com TMPDIR privado explícito; causa não demonstrada. Houve também uma expectativa inicial incorreta do teste para mensagem específica de permissão: o contrato implementado utiliza mensagem geral orientando conexão/permissão. Corrigida a expectativa conforme código e interface, mantendo bloqueio, ausência de Blob e ausência de fallback.

Vite 5193 permanece disponível ao agente principal (PID 376360). Não houve alteração de produto, baseline, autenticação ou roadmap por este agente. Validação SSH/agente real, PTY, gate integral e Sonar são frentes separadas; seus resultados não são inferidos destes testes.

## Prova final após fortalecer o guard

Nova execução instrumentada completa: PASS,exit0; runId a83b0409-34f2-40e1-8dad-6f899ec5aa75,7capturas,27campos obrigatórios e guard de execução dos serviços aprovados. Evidências privadas: .tmp/NA-0221-session-download-final.log, .tmp/NA-0221-session-download-final/report.json e .tmp/NA-0221-session-download-final-captures/. A fixture final utiliza FILE_ACCESS_DENIED, alinhado ao código público emitido pelo backend; o texto geral de erro e as asserções de bloqueio são preservados. Essa rodada substitui a limitação de replay descrita acima para a prova do helper, sem substituir o gate integral.

102testes do coletor/guard/diagnóstico passaram com casos missing/false para cada campo novo e ausência/não execução dos serviços. Fonte final requer validate:sonar pelo agente principal. Parte da fixture é executada via page.evaluate: eventual lacuna de atribuição NodeV8 do helper deve ser diagnosticada no gate, sem exclusão ou redução de critérios.
