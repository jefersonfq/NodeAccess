# NA-0228 — Registro da implementação

## Pedido e objetivo

2026-12-21T17:30:47-03:00 · Corrigir o build bloqueado por uma resposta HTTP 404 do Alpine e revalidar as imagens sem reduzir controles de integridade.

## Implementação

Base master fc86acad2bd53b14e87c86d16e85394525693909. Branch fix/NA-0228-20261221-sqlite-apk, worktree .tmp/NA-0228. O guacd e o alvo tls-agent de docker/frontend.Dockerfile passam a instalar sqlite-libs-3.55.0-r0.apk. A regressão em scripts/security/guacd-image-policy.test.mjs confere a igualdade dos pins, a instalação assinada e o teste de ausência do executável. Nenhuma política de triagem foi prorrogada.

## Validação

- [Falha de origem](https://github.com/jefersonfq/NodeAccess/actions/runs/50882725895/job/157058259426) com o pacote removido 3.54.1-r0. O CDN retornou HTML com SHA-256 cf9be91f18e11cf4bf9caf1181753266a2b7f159327bb3d0081bcc02260d27c2.
- [CDN](https://dl-cdn.alpinelinux.org/alpine/edge/main/x86_64/sqlite-libs-3.55.0-r0.apk) e [segundo espelho](https://dl-4.alpinelinux.org/alpine/edge/main/x86_64/sqlite-libs-3.55.0-r0.apk) retornaram o mesmo SHA-256 fe362008f747976163fef057d47ae5560836abb8c4baa742f7447b3053f496d3. apk verify confirmou ambas as assinaturas na base Alpine 3.24.3 do guacd sem rede.
- npm run quality:context, 54 testes Node de política de imagens, ESLint no teste e git diff --check passaram. A revisão independente focal repetiu 7 testes de política do guacd com sucesso.
- Sonar local pendente para o fechamento da versão. O PR #117 continua separado e depende da integração da correção e de nova CI.

## Recuperação

Usar as imagens homologadas anteriores em caso de regressão. A revisão antiga não está mais disponível para reconstrução no Alpine edge. A pinagem permanece específica para x86_64.

## Pendências

Conferir o scanner e os checks do PR da NA-0228. Sem autorização para merge, implantação ou atualização da branch da NA-0226. A validação do PR #117 continua pendente.

## Diário de interações

### 2026-12-21T17:40:58-03:00 Correção e autorização de publicação

Autorizados commit, push e PR separado sem merge. Ran em Docker x86_64 com as tags locais exclusivas na0228 e os resultados abaixo.

- guacd (1c55cadbaa3f) e tls-agent (c387abb373ab) construídos com sucesso. Conferidos versão instalada 3.55.0-r0, biblioteca presente, CLI e arquivo temporário ausentes. A primeira consulta tentou acessar o índice sem rede. A conferência final leu o banco local de pacotes.
- guacd iniciou como usuário guacd e respondeu ao comando select do protocolo RDP na porta 4822. No agente TLS, Python abriu SQLite 3.55.0 em memória, criou tabela FTS5 e encontrou o registro inserido.
- npm run test:tls:integration passou com Nginx, ACME de laboratório, SSH e WebSocket. A primeira tentativa excedeu o comprimento do caminho do socket Unix no worktree. O teste passou com TMPDIR na .tmp canônica, sem alteração no teste ou no produto.
- npm run security:images iniciado nas duas imagens locais. O download da base Grype excedeu o limite da primeira análise. Repetição com pré-carga da base pendente de confirmação nos resultados do PR. Sem aprovação de segurança inferida dos testes funcionais.
