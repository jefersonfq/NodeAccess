# NA-0223 — revisão independente do catálogo de segurança

Data: 2026-12-14, America/Sao_Paulo. Resultado: **PASS_WITH_WARNINGS**, revisão editorial de candidato **LOCAL_WIP**. Base: `888474f73ca0e9010fd7697834d71caef47f6ff9`.

O build encontrou evidência desatualizada no controle `identity`. Foram recalculados individualmente os hashes dos seis controles com revisão: somente `identity` estava stale; `permissions`, `credentials`, `connections`, `audit` e `quality` coincidiam com suas evidências e não foram alterados.

Foram examinados o conteúdo público do controle, seu conjunto de fontes e o diff NA-0223 de `auth.service.ts` e `shared/guards.ts`. A inclusão de `radius` no tipo de método e a ligação de MFA à versão de revogação não eliminam a etapa adicional de verificação do login local. O fluxo de senha válida continua retornando `beginMfaForUser`; emissão de tokens permanece após verificação MFA. A política de instalação mantém MFA obrigatório. As implementações de política e sessão corrente incluídas no controle não mudaram nesta frente.

As afirmações públicas permanecem genéricas: conta individual, etapas de verificação, etapa adicional no login local e dependência da política/fluxo da organização. Elas não afirmam disponibilidade universal de métodos nem implantação RADIUS em produção. Texto público, estado do controle e restrições foram preservados.

Renovados somente metadados do controle `identity` e revisão/data global do catálogo. `sourceRevision` identifica a base; novo `sourceHash` identifica os arquivos locais examinados: `8f8b41fe9620e0ee487d085787a67d79d3d0ffc3f83645ebf1cad77c29382bfb`. `testsExecuted=false` permanece explícito: revisão editorial não deve se apresentar como execução de testes de segurança. Não houve bypass ou redução do gate de proveniência.

Verificação focal executada separadamente: `node --test tools/security-center/build.test.cjs`, usando TMPDIR no workspace: **9/9 PASS**, zero falhas/skips. Inclui projeção do catálogo real e recusa de evidência stale em build. A execução não equivale a auditoria operacional nem a validação dos fluxos backend. Teste web do centro de segurança não foi executado nesta revisão de metadados.

O catálogo deve permanecer apenas no worktree com suas fontes correspondentes; não sincronizar este hash para o checkout principal com código diferente. Homologação humana, adequação de transporte para produção e Sonar no fechamento da versão continuam pendentes. A revisão libera a tentativa do build; não representa publicação ou encerramento da frente.
