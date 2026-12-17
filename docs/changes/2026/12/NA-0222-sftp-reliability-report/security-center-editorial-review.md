# NA-0222 — Revisão editorial independente da Central de Segurança

Data: 2026-12-04T19:11:35-03:00. Revisor: /root/a_contract_review. Base: 888474f73ca0e9010fd7697834d71caef47f6ff9. Estado: LOCAL_WIP.

## Parecer

PASS_WITH_WARNINGS editorial. Varredura dos seis controles revisados encontrou apenas connections com hash desatualizado antes da correção. identity, permissions, credentials, audit e quality conservaram hashes válidos; suas revisões não foram substituídas.

Verificados buildConnectConfig, openSftpConnection, withTransferChannel, createHostKeyVerifier e SftpAgentProvider. Alvo mantém chave confiada também com socket de agente; rota bastion mantém verificador próprio; seleção de agente não vira conexão direta quando a descoberta é inconclusiva. As descrições públicas continuam compatíveis e foram preservadas integralmente, inclusive limites por modalidade e ausência de atestado da instalação.

Atualizados somente metadados do controle connections e revisão do catálogo. Adicionado o provedor às fontes e mapeados ssh-host-key.test.ts, sftp-security-real.test.ts e sftp-agent-provider.test.ts após leitura dos casos de pin alvo/bastion, sessão/tenant/ACL/geração e ausência de fallback. Os testes anteriormente mapeados permanecem.

## Validação

Ran: cálculo de hashes de todos os controles revisados e loadSecurityCenter: seis seções válidas, nenhum controle stale após atualização.
Ran: node --test --test-reporter=spec tools/security-center/build.test.cjs: 9/9 PASS, zero falhas/skips. TMPDIR configurado para .tmp do worktree.
Não executados nesta revisão: testes de produto mapeados, SSH/SFTP real, build completo e Sonar. testsExecuted permanece false em todas as revisões editoriais; teste do catálogo não comprova garantias operacionais.

Hash connections: 956d31c3f4f3600e09b7aa9ad6cbb8b62e06f0ba9553b7560a28f892c743bab6.
Próximo passo: orquestrador repetir build do candidato e concluir gates próprios; esta revisão não altera aplicação, baseline Sonar, homologação ou estado de publicação.
