# NA-0236 — Registro de implementação

## Pedido e objetivo

2026-12-27T09:55:41-03:00 — Avaliar o uso opcional do agente pessoal pela extensão do cofre e informar o usuário da rota em uso.

## Implementação

Base local 55b831859bc1f7bda57e8dca6550b41388c96873 com edições locais. Inspeção de apps/extension/manifest.ts, src/core/client.ts e src/core/update.ts da extensão, apps/agent/src/index.js e local-listeners.js. O cliente HTTP assina chamadas e o túnel local opera via TCP. O vínculo adicional precisa ser validado pelo servidor. Registrados plano, índice e META-063. Nenhuma mudança funcional ou na VPS.

## Avaliação inicial

Revisão estática e conferência da estrutura da planilha. Sem testes de execução ou Sonar por se tratar de ideia. Decidir se haverá piloto e avaliar a exposição de dados ao agente antes de implementar.

## Resumo atual · 2026-12-27T10:43:09-03:00

O usuário autorizou implementar as três opções de ponta a ponta. Trabalho isolado em `.tmp/NA-0236`, branch `feature/NA-0236-20261227-vault-agent`, base `3d7bd8d6f3e152b02a5b3040589412b9f02554dd`. O checkout principal não foi usado para testes. Sem commit, publicação, homologação humana ou alteração da VPS.

- Extensão MV3, agente e gateway — HTTPS direto por padrão, permissão nativa opcional, detecção e verificação de agente pessoal via WSS e canal cifrado até a API. Registro nativo explícito pelo usuário do SO. A troca pede nova autorização. A queda pausa o cofre sem repetir gravações. O portal e a obtenção da chave pública continuam usando HTTPS.
- API, schemas compartilhados e administração Vue — vínculo da sessão e confiança ao agente, dispositivo, usuário e organização. Política versionada com dois gestores, sem migração. Configuração, ativação e reversão em docs/OPERATIONS-vault-extension.md e docs/manual/hosts.md. META-063 atualizado e verificado na planilha canônica.
- Revisão independente identificou correções de TLS observado pelo servidor, disponibilidade do canal na proposta e aprovação, nova autorização ao trocar rota, chave persistente para réplicas e recuperação quando a exigência cai com o agente offline. Ajustes aplicados. Revisão estática focal final PASS. O retorno explícito exige novo consentimento e o servidor mantém o bloqueio enquanto a política estiver vigente.

## Validação

Ran no worktree da frente; o que não foi executado está em Limites.

- Build compartilhado e agente Linux, typecheck de backend, extensão e frontend. Vitest do cofre, agentes, extensão e componentes com 1.140 aprovados e 78 ignorados. Nova rodada focal com 43 aprovados, incluindo recusa de agente compartilhado, conexão insegura e revogação antes do encaminhamento.
- MySQL real descartável, 76 aprovados, limpeza confirmada e fontes estáveis. Primeira rodada identificou expectativa incorreta na recusa de autoaprovação, corrigida para OPERATION_UNAVAILABLE. Segunda rodada sofreu expirações sob carga. Terceira passou sem alterar os limites. Evidência local em .tmp/NA-0203/mysql-1798378477-e554a9.
- Chromium com binário Linux e WSS em tools/vault-extension/agent-smoke.mts, autorização da ponte e dados simulados. Registro, permissão, reinício, detecção, DPoP, rotas opcional e obrigatória, queda, recusa e recuperação passaram (.tmp/lab.log). test:extension:web passou em 61 verificações. Manual com 5 capturas conferidas, 18 testes e revisão editorial aprovada após repetir captura por timeout.
- test:vault-administration:web passou nos 16 cenários existentes com rede restrita ao loopback em namespace descartável (.tmp/admin-isolated.log), após expirações e ERR_NETWORK_CHANGED no host. A política nova foi validada separadamente no componente, serviço e banco. test:security do agente passou nos 20 testes. ESLint dos fontes TS/Vue alterados em apps/backend, frontend e extension sem erros nem avisos após ajustar a quebra de linha do popup. git diff --check passou.

## Pendências

Validar distribuição, certificado, configuração de proxy e revogação real no ambiente de homologação. Windows e macOS não foram executados. A conexão do agente continua usando a internet. Não houve alteração do transporte SSH, área útil ou PTY. Sonar pendente no candidato consolidado de fechamento, conforme cadência de 14/12. Não promover a produção sem homologação e autorização de publicação.

## Recuperação

Worktree `.tmp/NA-0236`, base `3d7bd8d6f`. Sem migração. Com a exigência desligada, reverter o software devolve o HTTPS direto com nova autorização.

## Diário de interações

### 2026-12-28T10:18:41-03:00 — Commit, PR e inclusão na 2.4.0

- Pedido: commit, PR e CI, e entrar na versão 2.4.0. Substitui a condição anterior de aguardar homologação antes da VPS: o teste será feito nela.
- Feito: plano e registro no formato exigido pela governança; nenhuma linha de código alterada. As validações acima são de 2026-12-27 e não foram repetidas nesta interação.
- Próximo passo: CI, frente consolidada da 2.4.0 e teste na VPS com a exigência desligada.
