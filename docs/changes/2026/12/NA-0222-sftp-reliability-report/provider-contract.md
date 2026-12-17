# NA-0222 — Contrato de provedor SFTP: decisão de cobertura

Data: 2026-12-04T16:49:26-03:00. Base verificada: 888474f73ca0e9010fd7697834d71caef47f6ff9.
Estado: revisão técnica concluída; escolha de cobertura pendente. Nenhuma implementação deste contrato.

## Evidência e consequência

SftpService.openSftpConnection consulta host/tenant/ACL, resolve credenciais e abre SSH direto ou bastion, mas não considera connectionMode. O sessionId recebido pelo controller acompanha auditoria; não seleciona transporte. O relay do frontend usa download/upload REST independentes.

server.ts registra SFTP no processo API e SSH/agentes no gateway; AgentRegistry mantém sockets em memória do processo. Importar esse singleton na API não acessa o agente do gateway. A correção de download da sessão NA-0221 permanece válida e separada.

Fontes inspecionadas: apps/backend/src/modules/sftp/sftp.service.ts (198–316), sftp.controller.ts, apps/backend/src/server.ts, modules/agents/agent.registry.ts e modules/ssh/ssh.gateway.ts; apps/frontend/src/services/sftp-transfer.ts.
Revisão independente: /root/provider_review, somente leitura, GO_WITH_RISKS para contrato explícito. Nenhum teste executado pelo revisor.

## Alternativas concretas apresentadas

| Cobertura | Comportamento | Impacto |
| --- | --- | --- |
| A–D direto/bastion | REST aceita DIRECT; AGENT, AGENT_USER, AGENT_TENANT_FALLBACK, PRIVATE_ACCESS_CONNECTOR e AUTO retornam capacidade indisponível antes de credenciais/efeito remoto | Não entrega agente REST. AUTO não pode presumir agente offline pela ausência de registry local. Editor/restauração mantêm contrato de overwrite/backup, mas respeitam a mesma seleção de transporte |
| A–D com agente REST | Transporte autenticado até gateway/instância dona da conexão, seleção autorizada de agente e stream com backpressure | Amplia desenho de transporte, atualmente excluído sem necessidade demonstrada. Exige revisar endpoint/roteamento interno, tenant/ator/host/sessão, revogação, deadlines, encerramento e laboratório/PTY real |

A primeira alternativa não deve ser apresentada como suporte agente concluído. A segunda não se resolve copiando a chamada connect({sock}) nem reaproveitando sessionId como autorização. Não houve escolha presumida.

## Contrato comum a ambas

- Contexto autenticado (tenant/ator/sessão autenticada) separado de sessionId SSH informativo. transferId e sessionId não concedem acesso.
- Selecionar provedor antes de resolver segredos e de criar recurso remoto; persistir identidade efetiva da rota. Retomada não troca provedor silenciosamente.
- Handle do provedor inclui SFTP, identidade de rota, revalidação, abort e fechamento, com prazo finito. Timeout/TTL ou pedido de abort não comprovam encerramento do escritor.
- Preservar ACL efetiva, trial, perfil de equipamento, pins alvo/bastion e credenciais; revalidar antes de efeitos/publicação. Revogação nunca aciona fallback.
- Relay autoriza e valida capacidade dos dois lados antes de ler a origem. Editor/restauração preservam overwrite intencional e backup, separados da criação/publicação A.
- Novo fluxo limitado a 32 MiB. Nenhuma mudança no download de sessão herdado.

## Validação de entrada e próxima execução

Ran: baseline própria no worktree .tmp/NA-0222, às 16:48:23 (fuso America/Sao_Paulo), SHA base acima, sem alterações de aplicação. Comando: node node_modules/vitest/vitest.mjs run apps/backend/src/modules/sftp/sftp.service.test.ts apps/backend/src/modules/sftp/sftp.controller.test.ts apps/backend/src/modules/sftp/sftp-contracts.service.test.ts --reporter=dot.
Resultado: 3 arquivos / 71 testes aprovados, duração 1,75 s. Log privado: .tmp/NA-0222/.tmp/baseline-sftp.log. Aviso Vite sobre configLoader native futuro; não houve falha.

Planned: DIRECT/bastion; todos os modos de agente/conector/AUTO; ACL negada antes de segredo; tenant divergente; revogação na abertura/pré-efeito; deadline/abort; relay incompatível sem leitura de origem; sessionId arbitrário sem efeito na rota. Testes atuais não validam o provedor futuro, persistência, quotas, publicação, retomada nem agente REST.

Próximo passo: resposta sobre cobertura, atualizar desenho correspondente e implementar contrato do provedor antes do motor A. Permanecem obrigatórios testes por incremento, Sonar, manual e homologação próprios.
