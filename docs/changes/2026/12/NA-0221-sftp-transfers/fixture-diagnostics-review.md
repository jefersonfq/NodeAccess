# Diagnóstico sanitizado de fixture Vault Sites — NA-0221

Registro: 2026-12-04T08:43:00-03:00. Base: `100c950a5992c8c9be8d34fe3be75e26d86b43c7`. Correção necessária de diagnóstico do CI, sem alteração no comportamento do produto.

## Causa e limite da investigação

A execução remota falhou em `fixture-valid`, depois de uma exceção no servidor HTTPS sintético. O resumo preservava apenas OTHER e coordenadas da asserção; não continha a causa da exceção. O workflow publica o resumo sanitizado, não o stdout privado. Logo, a causa remota permanece **não determinada**. O harness sem alteração passou localmente (21 cenários, cleanup concluído); isso não invalida a falha remota e não justifica repetição cega nem aprovação do gate.

## Alteração

`smoke-kit.mjs` preserva o primeiro erro como objeto sanitizado e emite marcador fixo. Inclui apenas categoria conhecida, método conhecido, rota exata da fixture em allowlist e fase. A fase é capturada quando a requisição chega, para não atribuir respostas atrasadas à fase seguinte. Mensagem, corpo, headers, stack, query e caminhos desconhecidos não são emitidos nesse diagnóstico. Categoria desconhecida resulta em OTHER; demais campos desconhecidos em UNKNOWN. Asserções e limite do corpo recebem códigos internos fixos para classificação.

`sites-smoke.mjs` define as fases setup, interaction, matrix e terminal. `check('fixture-valid', !result.fixtureError)` permanece bloqueante, sem exceção para erros esperados. O primeiro erro permanece registrado mesmo se houver erros posteriores.

`harness-diagnostics.cjs` lê o marcador somente para sites-smoke e o associa ao frame de falha já existente. O resumo CI já usa seu sanitizador: o objeto é validado novamente, sem espalhar dados privados. Não foi necessário alterar `browser.mjs` nem `ci-coverage-diagnostics.mjs`. Testes nestes módulos verificam redaction e preservação do status failed.

## Validação executada no worktree

- `node --test tools/coverage/harness-diagnostics.test.mjs tools/sonarqube/ci-coverage-diagnostics.test.mjs`: **32 PASS**, zero falhas. Categorias conhecidas, unknown redacted, mensagem/corpo arbitrários descartados, marcador inválido, delimitação ao harness e resumo CI ainda failed.
- ESLint nos cinco arquivos alterados: **PASS**, saída vazia.
- `git diff --check`: **PASS**.
- `node tools/vault-extension/sites-smoke.mjs`: **PASS**, exit 0; 21 cenários, 99 checks PASS, fixtureError ausente, cleanup true, cleanupErrors vazio. Início 2026-12-04T11:40:59.716Z; término 2026-12-04T11:42:22.165Z. Chromium local com HTTPS sintético; nenhuma VPS.
- Fingerprint próprio do harness desta execução: `88f6b056faaf118075ac390bbc22905310a49a58671fe4292e9c9108943aa466`. Este não é o fingerprint global do gate.

Evidências privadas canônicas: `.tmp/NA-0221-fixture-diagnostics-unit.log`, `.tmp/NA-0221-fixture-diagnostics-lint.log`, `.tmp/NA-0221-fixture-diagnostics-browser.log`. Resultado do browser no worktree: `.tmp/NA-0203/sites-browser/run-xfZz3w/result.json`.

## Pendências

Não houve novo gate integral, scanner ou renovação de hashes de falsos positivos nesta tarefa. As fontes alteradas precisam da revisão e validação integral do novo SHA. Nenhum commit ou alteração de baseline foi realizado. O PASS isolado não transforma o CI remoto anterior em aprovado; o novo diagnóstico permitirá classificar eventual recorrência sem expor conteúdo privado.
