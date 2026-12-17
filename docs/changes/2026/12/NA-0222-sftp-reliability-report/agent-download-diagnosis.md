# NA-0222 — diagnóstico de download SFTP via agente
> Nota de escopo em 2026-12-04T09:10:51-03:00: diagnóstico histórico preservado. A correção foi implementada e validada funcionalmente na NA-0221, commit b8e9a656 informado pelo orquestrador; Sonar integral em execução e integração pendente. Não compõe A–D da NA-0222. Contrato e evidências atuais: [download-design.md](../NA-0221-sftp-transfers/download-design.md) e [revisão independente](../NA-0221-sftp-transfers/agent-download-independent-review.md). Os trechos abaixo descrevem a base inspecionada, não o estado corrigido.

Revisão independente: 2026-12-04T08:32:32-03:00. Base inspecionada: NA-0221 SHA `100c950a5992c8c9be8d34fe3be75e26d86b43c7`, worktree `.tmp/NA-0221`. Análise estática somente; nenhum código de aplicação alterado, teste repetido ou credencial coletada.

## Conclusão

Há uma divergência demonstrável de transporte: a navegação de diretórios usa a conexão SSH existente no gateway; o download HTTP usa uma conexão SSH independente aberta pela API, direta ou por bastion. O modo de conexão do agente não é aplicado nesse caminho. Isso é compatível com listar funcionar e baixar falhar quando o destino só é alcançável pela rede do agente. O erro concreto do testador ainda depende de reprodução ou resposta HTTP/log sanitizado; não foi observado nesta revisão.

A sugestão inicial de simplesmente usar `agentRegistry` em `SftpService` era incompleta: API e gateway são processos distintos. O registry é local ao processo. Importá-lo na API não fornece as conexões WebSocket existentes no gateway.

## Evidência do transporte

Caminhos relativos ao worktree/base indicados:

- `apps/frontend/src/components/FileManager.vue:130` e `:138`: home/list preferem canal do terminal.
- `apps/backend/src/modules/ssh/ssh.gateway.ts:476`, `:520`, `:719`: resolve modo e agente/private connector, cria ponte autorizada e injeta socket no SSH.
- `apps/backend/src/modules/ssh/ssh.session.ts:239` e `:245`: home/list usam SFTP da conexão SSH existente.
- `apps/frontend/src/services/sftp.service.ts:76`: download é REST; sessionId vai como contexto.
- `apps/backend/src/modules/sftp/sftp.controller.ts:96–104`: download passa host/usuário/tenant/role ao serviço; sessionId aparece na auditoria, não na seleção de conexão.
- `apps/backend/src/modules/sftp/sftp.service.ts:384`, `:263`, `:316`: download abre outra conexão; serviço usa bastion ou conexão direta, sem resolver agente. Outras operações REST compartilham essa raiz.

## Separação API/gateway comprovada

- `docker-compose.prod.yml:52` e `:80`: serviços separados com APP_MODE api/gateway; `docker-compose.yml:95` e `:119` repetem a separação no desenvolvimento.
- `apps/backend/src/server.ts:759`: escolhe somente buildApiApp ou buildGatewayApp. SFTP é registrado em buildApiApp (`:499`); buildGatewayApp registra /ws (`:626`) e não registra SFTP.
- `docker/nginx.http.conf:169–171` e `docker/nginx.prod.conf:215–217`: /api/ aponta à API:3000, sem exceção SFTP. /ws/ aponta ao gateway:3001 (`http:186–189`, `prod:236–239`). nginx.https.conf e nginx.dev.conf têm a mesma distribuição.
- `apps/frontend/vite.config.ts:69–94`: /api vai à porta3000; test-connection/tunnels/web-access têm exceções para3001, SFTP não.
- `apps/backend/src/modules/agents/agent.registry.ts:78–96`: agentes, pendências e streams estão em Maps/Sets locais; singleton em `:482`. O arquivo não contém transporte Redis de bytes nem descoberta remota de streams. Buses de revogação não compartilham sockets.

## Alternativa delimitada sem bridge distribuído — não selecionada para o reparo imediato

Candidata: servir a família REST SFTP no gateway e encaminhar esse prefixo ao mesmo gateway nos proxies, seguindo o precedente de test-connection/tunnels/web-access. No serviço, resolver a rota e usar agentRegistry.createAuthorizedConnection, preservando o protocolo SFTP e validação SSH. Isso requer registro e infraestrutura além do serviço; não é uma correção exclusivamente local à API.

Condições necessárias:

1. Registrar handlers existentes com JWT/requireAuth, multipart e limites equivalentes. Gateway já registra JWT (`server.ts:601`) e trial policy (`:602`), mas multipart aparece apenas na API (`:459`). Preservar auditoria, tenant, perfil de equipamento, revogação, limites e política de erros. Verificar lifecycle/drain das conexões em andamento.
2. Ajustar Nginx dev/prod/http/https e Vite, incluindo configuração realmente usada na implantação. Não basta alterar um proxy de laboratório.
3. Preservar modo direto, modos obrigatórios sem fallback silencioso, fallback somente AUTO, resolução/política de private connector e precedência agente sobre bastion (`ssh.gateway.ts:721`). Agente online não equivale a autorização.
4. Usar createAuthorizedConnection (`agent.registry.ts:317–344`), que valida antes/depois da abertura e periodicamente. AgentAccessService (`agent-access.service.ts:19–36`) verifica tenant, dono, identidade ativa/token, destino exato e ACL efetiva. Não usar createConnection cru. Fechar bridge também se SSH falhar antes de ficar pronto.
5. A alternativa depende de o gateway HTTP escolhido possuir o agente conectado. Os Nginx inspecionados têm um upstream de gateway. Com múltiplos processos/réplicas, balanceamento arbitrário não garante isso; afinidade/roteamento por proprietário requer desenho adicional. Não declarar suporte distribuído por teste em processo único.
6. Nova conexão usa credenciais persistidas/resolvidas do host; não reutiliza credenciais ad hoc nem identidade da sessão existente. Caso isso seja necessário, definir contrato autorizado de reutilização de sessão antes de prometer equivalência.

## Validação proposta — não executada

- API e gateway em processos separados, proxies reais e agente somente no gateway; alvo sintético inacessível diretamente pela API, mas alcançável pelo agente. Listar e baixar por HTTP devem funcionar com bytes/hash idênticos. O teste deve falhar se a rota voltar à API.
- Upload e operação REST representativa também devem passar, pois compartilham openSftp.
- Modos obrigatório offline, AUTO, direto/bastion, private connector fora de política, ACL/tenant inválidos, revogação, fingerprint inválida e fechamento do bridge em erro/cancelamento. Confirmar ausência de tentativa direta indevida e de conexões residuais.
- Regressão dos limites multipart/download e auditoria; Sonar e checks aplicáveis após código. Os testes SFTP reais existentes validam transferência direta; não comprovam rede do agente nem separação de processos.

Status: divergência arquitetural confirmada; ocorrência específica ainda não reproduzida. Correção candidata pendente de desenho, implementação e validação end-to-end. Esta análise não homologa o fluxo defeituoso.

## Decisão posterior de escopo

O coordenador classificou o reparo do download relatado como NECESSARY_CORRECTION na NA-0221, antes do merge. A implementação escolhida usa start/next/cancel por WebSocket da sessão SSH já autenticada, com pull de64KiB, limite32MiB e hash final, preservando agente/bastion/credenciais ad hoc sem mover REST ou introduzir bridge distribuído. A alternativa REST no gateway acima permanece análise arquitetural, não decisão de implementação desta correção. O ensaio independente desse reparo fica registrado na documentação da NA-0221; navegação e demais operações REST não devem ser declaradas corrigidas por inferência.
