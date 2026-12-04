# NA-0221 — revisão independente do diagnóstico CI Vault

Data: 2026-12-04T08:44:20-03:00. Base HEAD: `100c950a5992c8c9be8d34fe3be75e26d86b43c7`; revisão dos arquivos modificados identificados abaixo, sem alterações de aplicação pelo revisor.

Parecer: **PASS** para a projeção sanitizada de diagnóstico. Não equivale à aprovação do browser harness ou do gate integral.

- O novo objeto contém somente categoria, método, rota e fase por allowlists fixas; valores externos não reconhecidos viram OTHER/UNKNOWN. Mensagem, stack, body, headers, URL livre e query não são copiados. O parser sanitiza o objeto novamente antes de exportar o diagnóstico.
- A leitura limitada a64KiB, arquivo regular, O_NOFOLLOW e coordenadas limitadas permanece intacta. A fixture só é anexada ao diagnóstico sites-smoke permitido.
- O fixtureError agora é um objeto truthy, preservando `check('fixture-valid', !result.fixtureError)`; o código de saída continua1 quando o resultado falha. O primeiro erro fica registrado, sem transformar falha em aprovação.
- O diff não remove asserções, muda limites, relaxa timeout nem mascara exitCode. Os códigos HARNESS_ASSERTION e FIXTURE_BODY_TOO_LARGE apenas classificam os erros já existentes.

Validação executada independentemente: `node --test /home/jeferson/projects/NodeAccess-current/.tmp/NA-0221/tools/coverage/harness-diagnostics.test.mjs`: **10 testes PASS, 0 falhas**. Inclui filhos que falham de verdade, campos privados/injeção descartados, inputs malformed, reader limitado e os dois casos novos da fixture. Um comando preliminar relativo executou os8 testes da versão canônica devido ao wrapper dev fixar cwd; não foi usado como evidência das alterações. O rerun absoluto acima valida a worktree correta.

Hashes SHA256 do conteúdo revisado:

- `tools/coverage/harness-diagnostics.cjs`: `c21579d24df5aaa046449f245b5ff90338d5de011bc1a6ea9ab19e39588e89a3`
- `tools/coverage/harness-diagnostics.test.mjs`: `b907c533a7f497a3f91272021dc6504bc330cdc3f9124a0c1593024a66e2cebb`
- `tools/vault-extension/sites-smoke.mjs`: `627e11954686782bd680ff9923e1f7cf6106f87e7558e3d691f7698a35b3e8fd`
- `tools/vault-extension/smoke-kit.mjs`: `443c58c01ce04c0600233b0e82cc68227808f5849aaa6f304f5b0ac461fe27a8`
