# NA-0223 — Revisão dos diagnósticos de navegador e focais locais

Data: 2026-12-16, America/Sao_Paulo. Base publicada BCC; alterações diagnósticas
posteriores ainda locais, identificadas pelos hashes dos artefatos privados.

**GO condicionado para consolidar o candidato e executar o gate instrumentado.
Não é aprovação de merge, homologação ou resolução da causa original.** Os gates
locais BCC reprovados permanecem históricos. CI aprovado não anula falhas locais;
focais aprovados não substituem o novo gate integral no SHA efetivo.

## Revisão estática e responsabilidades

Revisor desta nota comparou admin-browser-cases.mjs e browser-case-helpers.mjs com
BCC e leu browser-case-helpers.test.mjs. As subetapas são literais controlados;
errorCategory vem de categorias fixas e httpStatus aceita somente inteiro100–599.
Não são exportados error.message, stack, URL, body, token ou credencial.

A sequência save continua: registrar espera PUT, clicar Salvar, confirmar quando
solicitado, aguardar PUT, exigir200, depois consumir JSON. Callback diagnóstico
default noop mantém compatibilidade com o harness de resiliência. Preservados
policy.localLoginEnabled=false, refresh401, reload200, zero pageErrors, deadline150s,
API timeout15s, máscaras e cleanup. O log unitário registra2 PASS/0 SKIP, incluindo
rejeiçãoPUT403 que ainda lança CHECK_FAILED e não consome o corpo recusado.

A revisão independente dos três arquivos Vault foi realizada pelo coordenador,
não repetida nem atribuída a este revisor: sanitização e descoberta do teste
frontend-diagnostics.test.cjs pelo coletor foram conferidas. Não houve autorização
para enfraquecer assertions ou ampliar os limites15s. Diagnóstico adiciona evidência;
não transforma timeout ou resposta incorreta em sucesso.

## Vault: execução focal pelo revisor desta nota

Somente vault.frontend.test.ts, Node24.22.1, V8/--coverage,
NODEACCESS_COVERAGE_COLLECT=1 com UUID novo, RUN_TUNNEL_REAL=true e
NODEACCESS_TEST_MAX_WORKERS=1 por ambiente, sem overrideCLI. Resultado:
**3 PASS/0 FAIL/0 SKIP, exit0,165,054s;19 cenários frontend PASS**.
Cleanup confirmado,1347 fontes app/shared/harness/config estáveis antes/depois.
Relatório próprio frontend-wtxWyM conferido; nenhuma fonte/documento/package
alterado durante a execução. Os relatórios anteriores foram preservados.

Evidências privadas: `.tmp/NA-0223/vault-focal-bcc-diagnostics/` (result, summary,
tests, sources-before/after e review); relatório do harness em
`.tmp/NA-0223-radius-worktree/.tmp/NA-0179/frontend-wtxWyM/execution.json`.
Hashes completos ficam nesses artefatos, sem reprodução de dados de API nesta nota.

## RADIUS: execução focal de outro executor, conferida nesta revisão

Run060aa301ee9e5e41, seleção admin somente, laboratório real Chromium/frontend/server/
MySQL/Redis/FreeRADIUS: **8 checks administrativos PASS**, browser encerrado,
zero pageErrors pelo check final e cleanupVerified=true. O teste de desativação,
refresh revogado e preservação da recuperação/política passou. Relatório também
registra rede interna sem portas publicadas,158 migrações e seis casos de protocolo.
Não atribuir a essa seleção execução das fases normal/outage/resilience completas.

Processo exit0 entre18:30:39Z e18:34:10Z, cerca de211,9s; coleta V8 presente.
Conferidos mapa before/after idêntico e24 hashes do relatório contra as fontes atuais,
incluindo os dois harnesses diagnósticos. Nenhuma discrepância encontrada.
Esta nota não executou novamente o laboratório RADIUS.

Evidências privadas: `.tmp/NA-0223/admin-disable-diagnostics/focal/` (execution,
report, sources-before/after e v8); unitário em
`.tmp/NA-0223/admin-disable-diagnostics/unit.log`.

## Limites e condição de saída

Ambos os focais passaram; **a falha original não foi reproduzida e a causa não foi
estabelecida**. Não afirmar contenção resolvida, fixture corrigida ou estabilidade
integral demonstrada. Resultados pertencem às fontes e condições dos ensaios, não
antecipam aprovação do novo commit ou do ambiente produtivo.

Consolidar candidato com diagnóstico preservado, executar o gate instrumentado e
examinar qualquer nova falha pelas subetapas/evidências sanitizadas. Manter assertions,
limites, thresholds, skips opt-in e falhas históricas explícitos. Nenhuma nova execução,
regra/exceção, alteração de roadmap ou mudança de outros documentos foi realizada
na preparação desta nota.
