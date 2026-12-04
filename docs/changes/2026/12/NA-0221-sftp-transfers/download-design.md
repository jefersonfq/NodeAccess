# NA-0221 — Download pela sessão SSH existente

Este documento descreve o contrato implementado da correção necessária do download, incorporada à NA-0221 antes da integração. A referência anterior à correção é `100c950a5992c8c9be8d34fe3be75e26d86b43c7`; isso não identifica o candidato final nem aprova as alterações posteriores. SHA, hashes das fontes e resultados vigentes pertencem às evidências de validação.

## Problema e solução

O FileManager conseguia listar pela sessão do terminal, mas baixava por REST, abrindo outra conexão com credenciais cadastradas. Isso podia escolher uma rota diferente daquela que já alcançava o host pelo agente. O usuário relatou espera seguida de timeout; o relato isolado não identificava o ponto de entrada nem comprovava a causa.

Quando há `sessionId` no FileManager, o download agora usa a conexão SSH já autenticada daquela sessão. `session.sessionFiles()` abre um canal SFTP próprio sobre essa conexão, preservando a rota, bastion e credencial efetivamente usados no terminal. Não há busca de “uma sessão do mesmo host”, nova resolução de credenciais ou fallback REST após falha.

Quando não há sessão no FileManager, o download continua pelo REST existente. Esse caminho não foi movido para o gateway, não recebeu resolver de agente e não herda a garantia de reutilizar a sessão. O limite de 32 MiB descrito abaixo é explícito para o novo download pela sessão; não representa um limite retroativamente aplicado ao download REST normal.

## Protocolo efetivo

O cliente envia mensagens JSON de controle com `type: "sftp_download"`, `requestId` e `operation`. Não existem tipos separados `sftp_download_start`/`next`/`cancel`. O gateway responde com `type: "sftp_result"`, o mesmo requestId e `ok`; falhas têm `code` sanitizado.

| Operação | Campos de entrada além de type/requestId | Resultado de sucesso |
| --- | --- | --- |
| start | operation: start, path | downloadId UUID, size, offset: 0 |
| next | operation: next, downloadId, offset | downloadId, size, offset após os bytes, data em base64, eof; hash SHA-256 hexadecimal no último resultado |
| cancel | operation: cancel, downloadId | cancelled: true, somente se o ID corresponde à operação ativa da sessão |

O gateway deriva sessão, host, tenant e usuário da própria conexão autenticada. Antes de chamar o manager, remove apenas o envelope type/requestId; o manager rejeita campos extras e entradas inválidas. O requestId deve ser string não vazia de até 100 caracteres.

O fluxo é pull sequencial: o browser pede next com o offset que já recebeu. O servidor lê no máximo um chunk nessa chamada e só aceita o offset atual exato. Offset repetido, antigo, futuro ou não inteiro falha; não há cache de replay, avanço duplicado, retomada ou recuperação automática de chunk perdido. Uma nova tentativa após encerramento exige novo start. Enquanto uma chamada está em andamento, outra next recebe FILE_BUSY.

ID de outra sessão/inexistente e offset inválido não cancelam o download válido de outra operação. Ao terminar, o ID deixa de existir; um cancel tardio não desfaz o download.

## Limites implementados

| Recurso | Limite |
| --- | --- |
| Bytes por chunk antes de base64 | 64 KiB |
| Tamanho do arquivo pela sessão | 32 MiB, inclusive |
| Downloads ativos por sessão | 1 |
| Downloads ativos no manager/processo gateway | 8 |
| Inatividade da operação | 30 segundos |
| Duração absoluta da operação | 10 minutos |
| Espera frontend por resposta sftp_download | 30 segundos |
| Requisições SFTP simultâneas no handler da sessão | 4, compartilhadas com controles SFTP existentes |
| Fila WebSocket para enviar resultado de download | bufferedAmount + tamanho do frame deve ser no máximo 1 MiB |

Os oito slots são locais à instância; não há quota global distribuída, por usuário ou por tenant nesta correção. A sessão reivindica seu slot antes do primeiro await, impedindo dois starts concorrentes de ultrapassar o limite.

O backend não acumula o arquivo inteiro: o reader aloca no máximo um chunk e o manager atualiza SHA-256 incrementalmente. O browser acumula chunks até 32 MiB, cria Blob e usa WebCrypto sobre um ArrayBuffer para conferir o hash; portanto, sua memória não é constante e pode incluir cópias adicionais. Esta entrega não implementa streaming para disco nem arquivos maiores.

O reader/editor dos utilitários existentes mantém `SESSION_FILE_LIMIT` de 2 MiB; o download usa uma operação de leitura separada.

## Autorização e ciclo de vida

`SessionFileDownloads` registra um `FileSession` associado à sessão autenticada. Antes/depois de cada I/O remoto, o reader chama o guard fornecido pelo manager. O guard verifica que o objeto de sessão e a operação continuam atuais, que não houve cancelamento e que a autorização do FileSession permanece válida.

O FileSession registrado pelo gateway verifica JWT da conexão, sessionVersion e `canUseSessionFiles`, além de exigir WebSocket aberto. Disponibilidade depende das políticas trial/perfil SFTP e exclui JIT. O novo controle pertence ao handler da sessão proprietária; não concede acesso a observadores de compartilhamento nem aceita host/sessionId alternativos enviados pelo cliente.

A capability `sftpDownloadSupported` é anunciada em `connected`. O frontend habilita o transporte de download apenas quando anunciada; sessão antiga/servidor sem capacidade produz indisponibilidade explícita, sem abrir uma conexão REST alternativa.

Cancelamento, expiração, revogação, fechamento do WebSocket e substituição do FileSession liberam o slot e fecham somente handle/canal SFTP do download. O callback de fechamento usa `unregister(sessionId, expectedFileSession)`, para que um fechamento antigo não remova uma sessão substituta. Canal/handle retornado tardiamente após cancelamento também é fechado. Não se encerra a shell ou a conexão SSH para cancelar o download.

O frontend captura contexto/versão da conexão e usa AbortSignal; mudança de contexto ou teardown impede salvar a resposta antiga. Se já recebeu downloadId e o fluxo falha, tenta cancel nessa mesma sessão. Sem resposta/ID, os prazos e o fechamento da sessão limitam os recursos remotos.

## Leitura, integridade e resultado

O reader valida caminho com `filePath`, rejeita arquivo não regular/symlink observado e aplica o limite antes de abrir. Compara lstat/fstat na abertura e confere tamanho, mtime, modo, UID e GID durante a leitura; também verifica o caminho após cada chunk. Crescimento, truncamento, EOF prematuro e diferenças observáveis falham. Arquivo vazio recebe leitura de prova de EOF e o SHA-256 vazio.

Essas comparações não constituem identidade forte de inode nem snapshot imutável: SFTP v3 não permite concluir isso portavelmente, e conteúdo pode mudar preservando metadados. O hash final descreve os bytes efetivamente lidos.

O frontend valida downloadId, size, base64, tamanho de chunk, continuidade de offset, EOF e SHA-256 final antes de devolver o Blob para o FileManager. Arquivo parcial ou hash divergente não é oferecido como download concluído. O guard é revalidado antes de devolver o hash final, inclusive após a auditoria.

A auditoria registra start e resultado terminal com operationId, caminho, bytes, estado e resultado; nunca conteúdo/chunks. O sucesso remoto tem `completionVerified: true` e `deliveryVerified: false`: leitura remota concluída, não prova de gravação no disco do usuário. Revogação após a leitura/auditoria pode impedir a entrega final e gerar falha subsequente; auditoria, WebSocket e salvamento browser não formam uma transação atômica.

## Proteção do terminal

Os chunks são JSON tipado e consumidos pelo serviço de download, sem usar o frame binário reservado a entrada/saída do terminal. O gateway verifica a fila antes de enviar o resultado: se bufferedAmount mais o frame exceder 1 MiB, tenta cancelar somente esse download e responde FILE_BUSY. Essa recusa não chama fechamento do PTY; o guard global já existente do WebSocket permanece separado.

Não há buffer ilimitado aguardando ACK nem aumento do limite global para acomodar arquivos. O browser solicita um bloco por vez; desempenho/responsividade do terminal e cancelamento continuam cobertos pelos gates de terminal e agente.

## Compatibilidade e alternativa não escolhida

A correção usa o owner já estabelecido pelo WebSocket. Não introduz registro distribuído de agentes, roteamento HTTP entre gateways ou compartilhamento de credenciais. Funciona sobre a conexão SSH existente; isso não demonstra suporte a todo bridge externo que não implemente a capability.

Mover REST SFTP para gateway exigiria multipart/proxies, resolução de modo/agente, política de bastion/AUTO e owner routing entre instâncias. Também continuaria abrindo SSH com credenciais cadastradas, potencialmente diferentes de uma sessão ad-hoc. Essa alternativa não foi implementada para este defeito.

O rollback deve desabilitar a capability/uso novo e apresentar indisponibilidade para downloads da sessão; não reintroduzir fallback direto silencioso. Nenhuma migração de banco acompanha esta correção.

A NA-0222 permanece posterior à integração, com A–D: publicação segura, relatório, fila e streaming/retomada. Este download limitado passa a compor sua baseline; não entrega esses itens nem deve duplicar seu escopo.

## Arquivos e evidências

Código principal:
- Backend: `session-file-downloads.ts`, reader em `session-files.ts` e integração em `ssh.gateway.ts`.
- Frontend: `terminal-sftp-download.service.ts`, `terminal-sftp-channel.service.ts`, capability em `useTerminal.ts` e seleção de rota em `FileManager.vue`.
- Testes: manager/reader, serviço frontend e regressões integradas correspondentes.

Validação, SHA/hashes e limitações são registrados em [test-results.md](test-results.md), [agent-download-independent-review.md](agent-download-independent-review.md) e [session-download-ui-review.md](session-download-ui-review.md), além do registro de implementação. Gates aplicáveis incluem laboratório agente/host sem acesso direto, negativos de autorização/concorrência/EOF/cancelamento, terminal-experience, PTY real, manual e Sonar no candidato final. Este documento não substitui essas evidências nem declara merge/publicação.
