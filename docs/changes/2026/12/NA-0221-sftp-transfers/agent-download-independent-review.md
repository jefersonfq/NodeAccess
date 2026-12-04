# NA-0221 — validação independente do download pela sessão/agente

Base HEAD: `100c950a5992c8c9be8d34fe3be75e26d86b43c7`, mais alterações locais identificadas pelos hashes abaixo. Parecer **PASS** para o ensaio de transporte/reader/manager descrito; não substitui homologação da interface, integração SshGateway, Sonar ou gates integrais.

## Execução real

Início `2026-12-04T11:48:52.305Z`; fim `2026-12-04T11:49:31.513Z`; exit0; **13/13 cenários PASS**, fontes estáveis durante toda a execução.

Comando: `node --import tsx .tmp/NA0221agent-validation/harness.mts`, pelo wrapper dev como usuário jeferson. Harness independente e logs privados em `.tmp/NA0221agent-validation/`; relatório sanitizado `result.json`. Não há logs brutos, credenciais sintéticas nem chaves no Git.

Topologia: OpenSSH em container próprio sem portas publicadas; destino `na0221agent-target.invalid` resolve apenas no DNS da rede Docker descartável. A tentativa DNS no processo do harness falhou com ENOTFOUND. O agente real do projeto, em outro container da mesma rede, conectou ao AgentGateway real no host. AgentRegistry e AgentAccessService abriram ponte TCP autorizada; SshSession autenticou e verificou o fingerprint SSH; o novo manager/reader leu pela conexão existente. Não houve conexão direta ao alvo nem proxy falso de bytes.

Identidade e persistência foram fornecidas por repositórios controlados para usuário/tenant/ACL e auditoria. Portanto esse ensaio exercita componentes reais de transporte e transferência, mas não substitui testes da autenticação HTTP/WS inicial, SshGateway completo ou banco real. O usuário sintético usa senha de laboratório; a preservação de credenciais ad hoc decorre do reaproveitamento da conexão, não de um fluxo de login ad hoc exercitado aqui.

## Cenários

- PASS — direct configured destination fails DNS before transport.
- PASS — wrong tenant cannot create authorized bridge.
- PASS — wrong SSH pin rejects on actual agent bridge.
- PASS — actual session can list isolated target.
- PASS — ACK-pull byte and SHA256 equality empty.bin.
- PASS — ACK-pull byte and SHA256 equality binary.bin.
- PASS — ACK-pull byte and SHA256 equality unicode.txt.
- PASS — oversize and symlink refused before content.
- PASS — session binding and exact offset resist cross-context and replay.
- PASS — cancellation closes only SFTP channel and preserves PTY.
- PASS — session permission revocation denies subsequent chunk.
- PASS — agent ACL revocation destroys existing actual TCP bridge.
- PASS — agent offline rejects in-progress download without success.

Asserções de conteúdo: arquivo vazio, binário de262400bytes e texto Unicode; concatenação recebida idêntica byte a byte ao fixture e SHA256 final idêntico. Cada resposta contém no máximo64KiB. Arquivo de32MiB+1 e symlink são recusados antes de conteúdo. Cross-session e offsets incorretos/repetidos não avançam nem cancelam a operação válida de outra sessão. Cancelamento encerra o canal dedicado sem perder a capacidade de escrever no PTY.

Revogação da permissão da sessão impede o próximo bloco. Revogação de ACL do agente destrói a ponte real pelo controle periódico existente. O agente offline impede conclusão/hash com sucesso; neste harness sem glue SshGateway, o pedido pendente expira pelo idle deadline de30s. No produto, o fechamento WS deve chamar unregister para encerrar imediatamente; essa ligação pertence ao teste de integração do gateway.

## Revisão de segurança e limites

- Manager prende operação ao objeto FileSession registrado, rejeita campos desconhecidos, IDs alheios e offsets não exatos, reivindica capacidade antes de awaits e limita8 operações globais/1 por sessão. Reader revalida autorização antes/depois das chamadas remotas. Blocos não são entregues após revogação/cancelamento.
- Há limite32MiB, bloco64KiB, idle30s e duração10min. Auditoria completa indica leitura remota verificada e deliveryVerified:false; não comprova que o navegador salvou o arquivo. Uma revogação durante auditoria pode produzir registro de leitura concluída seguido de falha antes de entregar EOF/hash; não alegar transação atômica entre auditoria e entrega.
- O SHA256 cobre os bytes efetivamente lidos. SFTPv3 e comparação de size/mtime/mode/uid/gid não provam snapshot imutável contra substituição concorrente com os mesmos metadados; nenhuma promessa de identidade forte de inode é feita.
- Revisão preliminar do glue: execução usa sessionId da closure autenticada; JIT/device/trial são bloqueados e campos forjados chegam à validação. O coordenador recebeu recomendação de usar unregister(sessionId, fileSession), pois cleanup de WS antigo deve preservar sessão substituta. A evidência dos hashes abaixo cobre o manager/reader/transportes, não congela o glue ainda em edição.
- Testes de UI devem provar ausência de fallback REST quando há sessão selecionada, isolamento após troca de aba/contexto, hash/base64/EOF inválidos, negação a viewer compartilhado e conteúdo parcial nunca salvo. Terminal experience e PTY real continuam responsabilidade do coordenador.

## Fontes testadas

- `apps/backend/src/modules/ssh/session-file-downloads.ts`: `e46f9b7104909e58527c0919c701ec9302c927a8eda9e8a6ffa108aa9773ea29`
- `apps/backend/src/modules/ssh/session-files.ts`: `a708a55f68cc457198a27bf271c45c75af7037c23be81a93a95082571ce110a0`
- `apps/backend/src/modules/ssh/ssh.session.ts`: `50c08672a044cf36a48c032181fad07627a33acba4ce1b6aad91ce3fbaae1d83`
- `apps/backend/src/modules/agents/agent.registry.ts`: `6d3c84b0dd4c1d81ed8b4addfed3fa3fc6287a8f5e55a4f55b2d5e99822a5ebe`
- `apps/backend/src/modules/agents/agent.gateway.ts`: `92d9f1a3e023a7d2ef14f68093ba82a17a8b569af63ad905424d639768f8592e`
- `apps/backend/src/modules/agents/agent-access.service.ts`: `fced22b7dca1ee926009ee27a973c745d934d87be46932fca4443d0be061e7f5`
- `apps/agent/src/index.js`: `189faaf866508ef09ff65eec9d5251ee6351c37db0959328736fa66704d3c6fd`
- Harness independente `.tmp/NA0221agent-validation/harness.mts`: `6d4c99b42264b117c836a06929078125e043f8f40a7601b5ed4006bd7a349211`

## Estado do laboratório

O container do agente foi encerrado/removido pelo finally do harness e os sockets/SSH locais foram fechados. Rede e container SSH descartáveis próprios ficaram temporariamente disponíveis para regressão e foram removidos após o coordenador congelar a entrega; confirmação abaixo. Nenhum serviço existente, VPS ou dado do usuário foi utilizado.

Falhas preliminares de montagem do container, dependência estática do agente e formato do fingerprint foram corrigidas somente no harness/laboratório. A aprovação se refere exclusivamente à execução final datada acima, após a última correção de cleanup do reader.

## Integração adicional do SshGateway real

2026-12-04T08:59:32-03:00 — novo arquivo ssh-gateway-download.test.ts, único código editado pelo revisor nesta etapa, conforme solicitação do coordenador. Usa SshGateway e SessionFileDownloads reais, com transporte SSH/sessionFiles/reader e repositórios simulados. Envia mensagens pelos eventos WS públicos e verifica respostas/auditoria, sem acessar membros privados. Complementa o ensaio com agente/SSH reais acima.

Validação: Vitest focal **10/10 PASS**, execução08:59:11-03:00; ESLint focal **exit0**, zero erros. Logs privados: `.tmp/NA0221agent-validation/gateway-test.log` e `gateway-lint.log`. O lint inicial apontou JSON.parse com any nas duas propriedades de auditoria; tipo Reply explícito corrigiu sem mudar asserções, e ambos os checks foram reexecutados.

Cenários: capability true/false; remoção correta do envelope; start/next por dois blocos com bytes e hash; auditoria presa a usuário/tenant/host/session da conexão; rejeição de sessionId/hostId/tenantId forjados; requestId inválido e operação desconhecida; cancelamento preservando input do terminal; revogação da ACL antes de leitura; quinta requisição bloqueada enquanto quatro operações estão pendentes e recuperação posterior; backpressure retorna FILE_BUSY sem payload, fecha apenas o canal de download e mantém SSH/WS abertos.

O teste de backpressure cobre a decisão posterior do coordenador de limitar download antes do limite que encerra o terminal; não aceita fechar o PTY como comportamento correto. Não foram removidas asserções existentes nem alteradas fontes de produto pelo revisor.

Hashes na execução final:

- `apps/backend/src/modules/ssh/ssh-gateway-download.test.ts`: `e801de05cf74be0abb065788689d899a011ace3eb5d054525e7e70a1038998f8`
- `apps/backend/src/modules/ssh/ssh.gateway.ts`: `56979d3c5e84ce961c735608c39ef5ab2b90ca941945f0e476b76a0ccf53d959`
- `apps/backend/src/modules/ssh/session-file-downloads.ts`: `e46f9b7104909e58527c0919c701ec9302c927a8eda9e8a6ffa108aa9773ea29`

## Limpeza final confirmada

`2026-12-04T12:04:00.955361+00:00` — limpeza autorizada pelo coordenador após os ensaios finais. Os containers próprios na0221agent-client-1204 (já ausente) e na0221agent-ssh-1204 estão ausentes, assim como a rede na0221agent-review-1204. A ausência foi conferida com docker inspect depois da remoção. O state.json com credenciais sintéticas foi eliminado; verificação local confirmou que os valores conhecidos não aparecem nos demais artefatos de primeiro nível do laboratório. Relatórios, logs e scripts do harness foram preservados; a recriação exige novas credenciais descartáveis.

Evidência estruturada: `.tmp/NA0221agent-validation/cleanup.json`, ok=true. Nenhum outro container, rede, branch ou worktree foi alterado. Este documento foi sincronizado integralmente para a worktree, incluindo o adendo dos10 testes de integração do gateway.
