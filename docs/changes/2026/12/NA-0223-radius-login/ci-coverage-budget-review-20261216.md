# Revisão independente do limite de coleta CI — 2026-12-16

GO para consolidar e validar o novo candidato; aprovação integral ainda pendente. Revisão estática dos únicos dois arquivos alterados no worktree58fbb94d: tools/sonarqube/ci-run.mjs e ci-run.test.mjs. Nenhum gate, Docker ou teste adicional executado pelo revisor.

O default dos comandos permanece20min; somente test:coverage recebe40min. Não há mudança nos timeouts internos dos testes, asserts, seleção de fontes, scanner, regras ou thresholds. A duração local informada de34min00,868s explica a necessidade de orçamento agregado maior, mas não garante que toda execução termine em40min. O workflow permanece limitado a60min, incluindo instalação e análises.

command preserva códigos de saída numéricos e converte ausência de status em1. ETIMEDOUT ativa callback sem imprimir dados privados. O resumo registra coverageTimeoutMs e coverageTimedOut; timeout gera CI_COVERAGE_TIMEOUT antes de subir servidor/scanner, em vez de mascarar a causa como LCOV ausente. Falhas normais e validação de evidências frescas permanecem obrigatórias. Cleanup existente não foi removido.

Log .tmp/NA-0223/ci-coverage-budget/tests.log confirma31/31PASS, zero falhas/skips. Os novos testes exercitam subprocesso real interrompido em100ms, preservação de exit7 e fluxo injetado com diagnóstico de timeout, falha mantida, ausência de startup do servidor, cleanup completo e remoção do log privado sem vazamento no resumo. O fluxo injetado não comprova comportamento de todos os descendentes reais em uma interrupção de laboratório.

Limite: spawnSync interrompe seu processo filho; não há nesta alteração gerenciamento novo de grupos de processos. Não se deve interpretar o teste de cleanup do orquestrador como prova de ausência universal de processos/contêineres descendentes após timeout. Aumentar o orçamento preserva esse comportamento anterior.

O CI58fbb94d anterior continua FAIL por coleta incompleta; o gate local anterior PASS não valida automaticamente este novo delta. É necessário gate correspondente ao candidato final antes da integração. Homologação humana permanece pendente conforme autorização anterior.
