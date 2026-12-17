# NA-0222 — Desenho técnico incremental SFTP

Data: 2026-12-04T08:13:53-03:00. Papel: planejamento técnico independente. Parecer independente: **GO_WITH_RISKS para implementação incremental após integrar NA-0221**; condições em [design-review.md](design-review.md), incorporadas abaixo. Não representa implementação ou aprovação de garantias não testadas.
Base inspecionada: `.tmp/NA-0221`, SHA `100c950a5992c8c9be8d34fe3be75e26d86b43c7`. A revisão corretiva posterior da NA-0221 é b8e9a656, informada pelo orquestrador, funcionalmente validada e com Sonar integral em execução; integração pendente. A base de desenvolvimento será o master sincronizado após integrar NA-0221. Nenhum código, migração, teste, commit ou publicação realizado nesta atividade.

## 1. Evidência existente e fronteira da mudança

- `apps/backend/src/modules/sftp/sftp.controller.ts:205`: upload multipart limitado a 32 MiB usa `toBuffer()`; `exclusive=true` passa `wx`/0600; retorno 204 após escrita. A auditoria em :876 persiste `SFTP_OPERATION` por `logAdminEvent`, com booleano `success`, e suprime falha de gravação.
- `sftp.service.ts:380`: download acumula chunks e concatena Buffer. Upload em :410 faz preflight lstat e grava diretamente no nome final. `wx` protege a criação, mas o destino fica visível durante o envio e pode ficar parcial. Não confundir o preflight com proteção contra disputa.
- `apps/frontend/src/services/sftp-transfer.ts`: relay remoto→browser→remoto usa Blob/File completo; verificação de contexto entre fases, sem correlação persistida entre os dois eventos.
- `sftp.service.ts` abre conexão por operação e já aplica tenant, ACL efetiva, trial/perfil de equipamento, credenciais/1Password, pins alvo/bastion e revogação por eventos. Reutilizar esse caminho, sem modificar gateway SSH, terminal ou WebSocket.
- Infra disponível: Prisma/MySQL, ioredis com fila/comandos limitados, Fastify multipart e crypto/streams do Node. `AdminLog` tem JSON em texto e não tem tenantId próprio. Não usar esse JSON como lock ou fonte de autorização.
- `node_modules/ssh2/lib/protocol/SFTP.js:1426` contém `ext_openssh_hardlink`, que rejeita extensão diferente de versão 1/ausente; `ext_openssh_fsync` também existe. A presença do método no cliente não prova capacidade do host/filesystem.
- `docker/nginx.k8s.conf.template:18` limita corpo HTTP a 50m. O inventário de configuração efetivamente implantada ainda é obrigatório antes de aumentar limites. Axios atual recebe download como Blob; seu comentário “streaming” não prova memória constante no browser.

Escopo: transferência de arquivos regulares com criação de novo destino. Edição/restauração com backup e seu overwrite intencional permanecem contratos separados. Nenhuma nova dependência, pool SSH global, fila externa ou refatoração de autenticação é necessária.

## 2. Incrementos que podem ser revisados separadamente

| Incremento | Entrega verificável | Entrada/saída |
| --- | --- | --- |
| A | Estado durável único, eventos com tenant imutável e quotas transacionais; upload temporário até 32 MiB, publicação sem overwrite, conflito/renomear/manter ambos e estados verdadeiros | Baseline da NA-0221 integrada; laboratório real de hardlink/conflito/ACK perdido aprovado |
| B | Relatório com parser versionado, estados históricos e detalhes autorizados | Contrato A fixado; evidência UX antes/depois; não depender de métricas inexistentes |
| C | Multiseleção, fila limitada, cancelamento/repetição por item | A/B aprovados; testes de concorrência e troca de contexto; fila não aumenta o tamanho máximo |
| D | Streaming e retomada com chunks, limites maiores configuráveis e verificação de integridade | Protocolo abaixo revisto; laboratório de memória/proxy/reinício/revogação; limite permanece 32 MiB até evidência |

A/B podem integrar o mesmo conjunto de alterações se mantiverem critérios e evidências distinguíveis. C/D não entram implicitamente em A. O pedido autoriza execução completa posterior à NA-0221; esta divisão não retira itens do escopo.

## 3. Estado durável mínimo

Adicionar um modelo Prisma `SftpTransfer`; não manter a verdade apenas em Map ou Redis. Campos propostos:

- `id` UUID do servidor; `tenantId`, `actorId`, identidade da sessão autenticada de origem (referência não secreta), `hostId`; fonte opcional `sourceHostId/sourcePath` só no relay correlacionado implementado.
- `idempotencyKeyHash` e `requestFingerprint`, únicos por tenant/ator/operação; fingerprint cobre direção, host, diretório, nome, tamanho e política. Chave não é bearer token.
- `requestedPath`, `finalPath`, `tempDirectory/tempPath` internos, marcador de propriedade aleatório com hash, tamanho esperado, bytes recebidos/confirmados, SHA-256 de conteúdo observado, versão.
- `state` autoritativo; `phase`, `outcome` e `publicationStatus` derivados em projeção, sem quatro campos livremente graváveis. Persistir `integrityStatus`/`cleanupStatus` apenas para distinções ortogonais necessárias, com combinações válidas; `attempt`, `revision` e última atividade; timestamps realmente observados, erro estruturado sanitizado, capacidades observadas.
- `expiresAt` para prazo de continuação; relação com eventos auditáveis. Não armazenar senha, chave privada, token HTTP/SSH ou bytes do arquivo.

Estados e transições propostos (A só implementa os necessários ao upload; paused/retomada, chunks e campos de relay entram com seu incremento, sem estruturas fictícias antecipadas):

| Estado | Significado e próximo passo |
| --- | --- |
| created | Intenção persistida; nenhum efeito remoto ainda |
| receiving | Temporário exclusivo aberto; bytes em trânsito, nunca sucesso |
| paused (D) | Envio interrompido antes de verificação final/publicação; continuação depende de autorização e integridade |
| verifying | Entrada completa, leitura/hash remoto em andamento |
| ready | Temporário completo/verificado; pode publicar |
| conflict | Destino ocupado ou disputa confirmada; temporário preservado; nova escolha de nome permitida |
| publishing | Intenção de publicar persistida antes de enviar hardlink |
| completed | ACK de publicação confirmado e resultado persistido; integridade e limpeza mostradas separadamente |
| cancelled | Publicação não ocorreu e cancelamento foi confirmado; limpeza pode continuar pendente |
| failed | Erro explícito conhecido, sem publicação ambígua; repetir exige decisão conforme fase |
| unknown | Efeito remoto pode ter ocorrido; não repetir publicação nem mudar nome automaticamente |
| expired | Continuação proibida; não é afirmação sobre remoção física do temporário |

`phase`, `outcome` e confirmação de publicação são derivados de state/eventos válidos; não persistir combinações contraditórias. Integridade e cleanup permanecem separados quando não deriváveis. Cancelamento solicitado é um campo/evento, não estado terminal automático. Depois de emitir hardlink, revogação, timeout ou cancelamento podem terminar em unknown ou completed, jamais “cancelado com certeza” sem evidência.

Comparar/atualizar `revision` em transação para permitir um escritor. Antes de cada efeito remoto, persistir intenção; após ACK, persistir resultado. Falha do DB antes da intenção impede efeito; queda do DB após efeito conserva incerteza e consulta posterior. HTTP não entrega exatamente uma vez nem cria transação com o host SFTP.

Registrar transição e evento tipado `SftpTransferEvent` na mesma transação Prisma. O evento guarda transferId UUID, revisão/eventId único, tenantId imutável, ator/host, instante e payload allowlisted. Índices cobrem tenantId+instante+eventId e tenantId+transferId; unicidade de transferId+revision impede duplicação. Tenant vem da operação autorizada no momento do evento, nunca do tenant atual do ator ou apenas de JSON.

Não usar AdminLog legado como único vínculo: ele não tem tenantId próprio nem relação tipada à transferência. Uma projeção compatível pode ser emitida sem substituir o evento canônico. Não migrar todos os logs nesta etapa; histórico sem vínculo confiável não pode ser reatribuído ao tenant atual do usuário. Fixar/testar consulta autorizada, inclusive ator movido de tenant, antes de expor eventos em B. Falha de persistência da transação de controle bloqueia o efeito remoto seguinte; publishing sem confirmação após crash resulta em unknown.

Desde A, a admissão transacional reserva quantidade de operações e bytes máximos declarados por ator/tenant antes de criar recurso remoto. Valores finitos devem ser fixados como condição de entrada de A; quotas candidatas de bytes e concorrência constam abaixo e não são métricas validadas. Paused/unknown/expired com recurso remoto pendente continuam consumindo a reserva até cleanup/resolução definida; TTL não libera espaço fictício. Testar disputa entre abas/instâncias, quota cheia e falha antes/depois da reserva. Não usar contador só em memória nem Redis como segundo lock autoritativo.

O fingerprint de criação é imutável; renomear/manter ambos é comando versionado separado. Validar size inteiro finito entre zero e o limite, além de nomes limitados em bytes UTF-8. Ao entrar em verifying final, fechar escrita e recusar novos PUTs/chunks; ready/publishing/completed nunca aceitam reabertura para escrever. Definir prazo finito para cada efeito remoto desde A. Perda de ACK de mkdir/criação/close também pode gerar unknown e recursos pendentes: nunca limpar por prefixo.

Uma claim expirada no Redis/DB não prova que o processo antigo deixou de escrever. Não permitir takeover do mesmo temporário apenas por TTL. No primeiro incremento, instância viva preserva exclusividade; após reinício comprovado, reconciliar explicitamente. D exige teste de processo travado/partição: trabalhador antigo deve ter encerrado conexão antes de retomar; se isso não puder ser provado, manter bloqueado/unknown ou reiniciar em novo temporário sem publicar o antigo. Fencing no DB sozinho não bloqueia escritas SFTP de um processo antigo.

## 4. API proposta, aditiva

Rotas sob `/api/v1/sftp/:hostId/transfers`, todas com requireAuth e autorização operacional atual:

| Rota | Contrato |
| --- | --- |
| POST / | Corpo `{directory,name,size,sessionId?}`; header `Idempotency-Key`. Cria registro e retorna 201 `{transferId,state,revision,limits}`. Repetição igual retorna o mesmo registro; payload diferente com mesma chave → 409 |
| GET /:id | Estado autorizado e ações permitidas; nenhum segredo/tempPath público; 404 para ID fora do escopo |
| PUT /:id/content | A: um multipart limitado a 32 MiB. Claim exclusiva, transmite/verifica; retorno do estado; nunca 100% de HTTP equivale a publicado |
| POST /:id/publish | Corpo `{revision,name?,conflictPolicy:"fail"|"keep-both"}`; grava nome tentado antes de hardlink. Idempotente se completed; unknown retorna estado sem novo efeito |
| POST /:id/cancel | Registra intenção; encerra stream próprio se possível; 202 enquanto conclusão não confirmada |
| POST /:id/resume | Somente D; revalida identidade/contexto/fonte, bytes e integridade; nunca reusa só o ID como autorização |
| POST /:id/reconcile | Inspeção explícita sem criar novo destino; resultado observado não vira prova fictícia de autoria |

Status de domínio: `SFTP_CAPABILITY_UNSUPPORTED` (422), `SFTP_DESTINATION_EXISTS` (409), `SFTP_OPERATION_IN_PROGRESS` (409), `SFTP_RESULT_UNKNOWN` (409), `SFTP_CONTENT_MISMATCH` (409), `SFTP_FILE_TOO_LARGE` (413), `SFTP_TRANSFER_EXPIRED` (410), `SFTP_CAPACITY_EXCEEDED` (429 com espera). Falhas de permissão/pins preservam contratos existentes. Não revelar caminho/mensagem remota sensível em erro genérico.

Os nomes das rotas são proposta, não implementação. O cliente novo usa contrato v2; chamadas antigas continuam compatíveis. Migrar o upload exclusivo/fluxo de transferência ao motor novo; não mudar silenciosamente semântica de upload legado que sobrescreve. Documentar que a garantia se aplica ao fluxo novo. Durante rollout, cliente deve detectar suporte e manter limite/explicar indisponibilidade, sem fallback silencioso inseguro.

## 5. Temporário, capacidade e publicação

1. Autorizar usuário/tenant/host e validar diretório absoluto/nome simples no servidor; rejeitar NUL, CR/LF, separadores, “.”/“..”, nomes excessivos. Normalização não substitui autorização. Não executar shell nem interpolar caminhos em comandos.
2. Persistir intenção e nome imprevisível. Criar diretório exclusivo por operação no mesmo diretório de destino, modo 0700, e arquivo `payload` com `wx`/0600. Registrar somente recursos realmente criados. Marcador interno com token aleatório vincula diretório à operação; prefixo do nome não é prova de propriedade.
3. Verificar tipo/permissões observadas; não reutilizar diretório preexistente, symlink ou marcador divergente. A privacidade depende do servidor cumprir modos; modo POSIX não demonstra ausência de ACL remota adicional. O escopo presume host confiável e conta SSH com controle adequado do diretório. Se a implantação exige proteção contra outro agente com o mesmo UID/administrador remoto ou troca maliciosa de ancestrais, SFTP v3 não oferece isolamento suficiente: bloquear esse modo até mecanismo adicional revisado.
4. Verificar capacidade com operações apenas em arquivos de prova próprios dentro do diretório privado: criar origem, hardlink para nome livre e tentar repetir sobre destino já criado; o segundo deve preservar bytes. Chamar método público ssh2 e tratar indisponibilidade; não depender do campo privado `_extensions`. Realizar preflight por conexão/diretório quando necessário, não por banner global. Prova local ajuda compatibilidade; não imuniza contra servidor malicioso.
5. Receber e fechar o temporário. Em A, calcular SHA-256 do Buffer de entrada e ler temporário por stream para verificar tamanho/hash; não inferir integridade só pelo tamanho. Em D, hash incremental/chunks substituem o Buffer. Se fsync suportado e usado, registrar seu ACK separadamente; isso não prova durabilidade do diretório após crash.
6. Persistir `publishing` e candidato final. Usar `ext_openssh_hardlink(tempPath,finalPath)`, somente arquivos regulares no mesmo filesystem. Hardlink cria nome sem substituir nome já existente; diretório/symlink preexistente também bloqueiam. Erro de filesystem/permissão/capacidade falha fechado; não cair em posix-rename, unlink+rename, pre-stat+rename ou cópia que trunca destino.
7. ACK positivo + registro durável confirma publicação. O arquivo final aponta para o mesmo conteúdo verificado; depois disso, nunca voltar a escrever no temporário (é o mesmo inode). Limpar somente nomes temporários próprios; falha de limpeza não transforma publicação confirmada em falha de upload.
8. Conflito confirmado permite renomear com um nome informado ou manter ambos, gerando `nome (n).ext` no servidor. Cada candidato ainda usa hardlink sem overwrite; limitar a 100 tentativas e devolver conflito esgotado. Não tratar todo SSH_FX_FAILURE como EEXIST: usar diagnóstico lstat para UX, preservando erro original e nunca apagar/substituir candidato.

A extensão OpenSSH hardlink executa link(oldpath,newpath); posix-rename tem semântica POSIX de rename. O anúncio da extensão não garante permissões nem suporte do filesystem de destino. Referência primária consultada: [OpenSSH PROTOCOL, seções 4.2–4.6](https://github.com/openssh/openssh-portable/blob/master/PROTOCOL).

### ACK perdido, identidade e limpeza

- Se o ACK do hardlink não chega, conservar `unknown`, nome candidato, temporário e prova disponível. Não publicar outro nome, “manter ambos”, repetir cegamente nem excluir destino final.
- Reconciliação pode observar destino ausente, conteúdo igual/diferente e temporário íntegro. Hash igual demonstra igualdade de conteúdo naquele momento, **não prova que esta operação criou o destino**. SFTP v3 não fornece identidade de inode portável para estabelecer esse vínculo. Destino ausente depois da queda também não prova que nunca foi publicado e removido.
- Portanto, sem ACK persistido ou evidência adicional independente validada, a proposta mínima mantém autoria/publicação desconhecida. Mostrar “conteúdo do destino corresponde ao enviado; confirmação de publicação indisponível”, não “sucesso confirmado”. Uma nova operação após decisão explícita é distinta e alerta sobre possível duplicação.
- Cleanup usa registro persistido + caminho exato + marcador/tipo verificados, nunca varredura por prefixo/glob ou remoção recursiva. Remover payload/marcador próprios e rmdir apenas se vazio. Arquivo inesperado, marcador perdido ou propriedade ambígua → cleanup pendente, sem exclusão.
- Verificação de marcador não elimina TOCTOU sob UID compartilhado/ancestral controlado por adversário; essa limitação não pode ser escondida como propriedade comprovada. Nesse contexto, impedir cleanup automático.
- Proposta operacional para revisão: continuação por até 24 h sem atividade; limpeza imediata após completed/cancelled quando autorizada; após expiração, marcar cleanup pendente e tentar ao próximo acesso autenticado autorizado. Sem credenciais persistidas e após revogação, não abrir conexão privilegiada de manutenção para “limpar”. Não prometer remoção remota garantida em 24 h. Reter tombstone de idempotência por 7 dias (configurável e separada da retenção de auditoria); ID expirado nunca ressuscita.

## 6. Multiseleção, fila, cancelar e repetir

Fila cliente por tenant/ator/contexto, com itens estáveis e referência ao transferId. Inicialmente um item ativo; máximo proposto 100 itens, sem ler todos os arquivos em Blob/Buffer. Referências a File/remotos e metadados bastam. Se limite exceder, exigir redução explícita, sem ignorar silenciosamente itens.

Estados locais queued/preparing/receiving/verifying/publishing/needs-action/completed/cancel-requested/cancelled/error/unknown espelham servidor. Um item com conflito pausa só esse item; continuar os demais exige política visível. Cancelar fila cancela itens ainda não enviados e solicita cancelamento individual dos ativos.

Propagar AbortSignal pelo serviço HTTP e tratar aborto de transporte separadamente de cancelamento servidor. Ao trocar tenant/logout, limpar seleção/clipboard e abortar requests antigos; revogação real vem do backend. Resposta atrasada não pode atualizar o tenant novo. Operação não é transferível para outra sessão autenticada; retomada após reautenticação precisa associação explícita revalidada e nunca automática.

Repetir: falha antes de enviar permite repetir intenção com a mesma chave; paused/ready retoma a mesma operação se suportado; failed terminal com temporário inválido cria nova operação com `retryOf`; completed consulta resultado; unknown exige reconciliação/decisão. Repetir não deve duplicar evento terminal.

Relay atual só ganha correlação quando o backend gerar e persistir relação real. Não usar batchId arbitrário fornecido pelo browser para autorizar vínculo entre hosts/tenants. Ambos os hosts devem ser autorizados, inclusive na retomada.

## 7. Streaming e retomada: contrato D

Não remover 32 MiB em A–C. Proposta D: upload em chunks sequenciais de no máximo 4 MiB; limite total inicial candidato 1 GiB, configurável e **não habilitado sem validação**. Um chunk em voo por transferência; no máximo 1 transferência ativa por usuário, 4 por tenant e 8 por instância como valores iniciais de laboratório, sujeitos a dimensionamento. A admissão transacional já existe em A e cobre abas/instâncias; D ajusta seus limites após ensaio, sem introduzir Redis como segunda fonte de estado/lock e sem liberar duplicação por expiração cega.

- `PUT /:id/chunks/:index`, Content-Type binário, offset/length/SHA-256 e revisão esperada. O servidor verifica limite real de bytes; Content-Length não basta. Persistir chunk confirmado e hash, retornando próximo offset apenas após escrita e registro.
- Repetição do mesmo index/offset/hash devolve ACK anterior sem duplicar; divergência → 409. Não aceitar buracos, chunk sobreposto diferente ou reordenação no primeiro protocolo.
- Cada chunk pode usar Buffer de até 4 MiB para confirmar hash antes da escrita; isso é memória limitada por chunk, não pelo arquivo. Implementação com pipeline/backpressure reduz cópias; nenhum `toBuffer()`/concat do arquivo inteiro. HWM proposto 64 KiB no encadeamento e limite de requests SFTP em voo.
- Persistir hashes dos chunks em tabela própria `SftpTransferChunk` somente quando D entrar. Offset não é evidência de integridade. Após interrupção de escrita, conferir os chunks confirmados por leitura/hash remoto e descartar/truncar apenas sufixo não confirmado do temporário comprovadamente próprio, com escritor anterior encerrado. Nunca truncar o destino publicado.
- Para continuar File local após reload, exigir reseleção e comparação dos hashes do prefixo confirmado. Nome, tamanho e lastModified não provam identidade. Para origem remota, reautorizar fonte e verificar prefixo; tamanho/mtime iguais são apenas indícios. Sem snapshot confiável, mudança da fonte durante leitura pode produzir versão mista: exigir verificação final integral ou interromper/reiniciar; não prometer snapshot remoto.
- Verificação final lê/hash de todo temporário, com memória constante, comparando à sequência de chunks e à origem quando necessário. Custará I/O e tempo; status “verificando” deve ficar visível, separado de transferência. Evitar persistir estado interno de crypto.Hash.
- Relay grande preferível: backend abre duas conexões SFTP autorizadas independentes e faz pipeline fonte→temporário, sem passar arquivo inteiro pelo browser, sem compartilhar credenciais entre hosts. É alteração de arquitetura restrita ao módulo SFTP e deve ser revisada antes de implementação; nenhuma mudança no canal terminal.
- Download local grande exige stream HTTP real até um destino que não acumule Blob. File System Access API pode ser caminho com suporte detectado e consentimento do browser; fallback do contrato novo mantém limite explícito informado. O download REST legado só aplica 32 MiB quando bounded=true; não descrevê-lo como universalmente limitado. Retomada de download precisa handle/reseleção de destino e verificação do prefixo. Não anunciar suporte universal nem baixar silenciosamente outro arquivo completo.
- Configurar streaming/proxy nas rotas específicas, verificar buffering, timeout ocioso, tamanho por chunk e limitação real do ambiente. Proposta de idle 5 minutos alinhada ao helper atual; deadline total finita configurável deve ser definida com os testes de rede. Fechar streams/conexões/handles em erro, expiração ou revogação.
- Medir memória com arquivos de 32 MiB, 128 MiB e 1 GiB, e concorrência máxima: critério inicial aumento de RSS por transferência ≤32 MiB acima do baseline estabilizado, sem crescimento proporcional ao arquivo. É alvo de validação, não métrica obtida. Incluir memória externa/ArrayBuffers e navegador, não apenas heapUsed.
- Quotas finitas de bytes temporários, operações abertas e retenção são obrigatórias desde A, não novidade de D. Candidatos de bytes para dimensionamento: 2 GiB por ator e 8 GiB por tenant; números e limite de operações precisam ser fixados/ensaiados antes de A, podendo ser menores para o upload de 32 MiB. Conectar quota à admissão durável; não contar somente transfers ativos e esquecer pausados. Disco/quota remota cheia não deve deixar arquivo final parcial.

## 8. Contrato do relatório e compatibilidade

Payload v2 allowlisted: schemaVersion, transferId, attempt/retryOf, eventId/revision, phase, state/outcome, publicationStatus, integrityStatus/method, cleanupStatus, hostId, caminho solicitado/final autorizado, tamanho esperado/bytes confirmados, timestamps de início/fase/fim realmente disponíveis, errorCode/errorMessage sanitizados e capacidades utilizadas. Origem/destino somente quando há vínculo persistido e acesso permitido. Nunca JSON bruto, marcador, segredo, credencial, conteúdo ou stack trace. TempPath fica interno por padrão.

Duração só com início/fim da mesma fase/operação. Velocidade só com bytes e intervalo compatíveis; não dividir tamanho por diferença entre logs independentes nem preencher zero para ausente. Progresso de upload HTTP é “enviado ao servidor”; confirmação remota e publicação são fases separadas.

| Registro observado | Apresentação |
| --- | --- |
| Legado success=true fora de perfil reconhecido | Sucesso registrado; integridade não registrada |
| Legado success=false fora de estado iniciado/perfil reconhecido | Falha registrada; não inventar que nenhum efeito ocorreu |
| Legado started, inclusive success=false | Iniciado; conclusão não registrada neste evento |
| success ausente, inválido ou JSON malformado | Resultado não informado/dado inválido, nunca falha automática |
| v2 receiving/verifying/publishing | Em andamento e fase textual |
| v2 upload/publicação completed + ACK persistido | Publicação confirmada; integridade/cleanup separados; não aplicar ao download de sessão |
| v2 unknown | Resultado desconhecido; ação para consultar evidência |
| cancel solicitado sem confirmação | Cancelamento solicitado |
| cleanup pendente após completed | Publicado; temporário pendente de limpeza |

### Compatibilidade com o download de sessão da NA-0221

O payload real de SessionFileDownloads na revisão b8e9a656 **não contém schemaVersion**. Ele registra `operation: "download"`, `operationId`, `state`, `success` e `transport: "session-sftp"`; a camada de auditoria acrescenta `provider: "sftp"`, `action: "download"` e o contexto da sessão/host/tenant. Ausência de versão não descarta esses dados, mas também não os promove ao contrato v2 de publicação.

O parser B deve ter um adaptador explícito para essa família sem versão, validando tipos e allowlist. State reconhecido tem precedência sobre a interpretação isolada de success; estados/campos contraditórios são dados inconsistentes, sem inventar uma conclusão. Não tratar todo success=false como falha.

| Payload observado dessa família | Resumo e Detalhes |
| --- | --- |
| state=started, success=false | **Iniciado**; conclusão não registrada neste evento. O booleano faz parte do contrato de início, não representa falha |
| state=completed, success=true, completionVerified=true, deliveryVerified=false | **Leitura remota concluída**; bytes lidos e SHA-256 disponíveis. Entrega ao browser/gravação no computador não verificadas |
| state=failed, success=false | **Falha registrada**; erro sanitizado e bytes lidos até a falha quando size existir. Não afirmar que nenhum byte foi transferido |
| completed sem flags de verificação válidas | Conclusão registrada, com verificação não registrada/inconsistente conforme os campos; nunca presumir ACK ou arquivo salvo |
| deliveryVerified=false | **Entrega não verificada**, não “falha de entrega” |
| flags, size, hash ou estado ausentes/inválidos | Exibir somente dados válidos; demais como não registrado/inconsistente, sem preencher zero, inventar hash ou inferir publicação |

Detalhes desse perfil podem mostrar operationId, estado, transporte, tamanho realmente registrado, SHA-256 válido, completionVerified e deliveryVerified com rótulos correspondentes ao que cada campo prova. Em completed, size representa bytes lidos; em failed, bytes processados até aquele ponto; no started atual ele pode estar ausente. Não usar size ausente como tamanho zero ou como tamanho total esperado. O hash final corresponde aos bytes lidos, sem garantir snapshot remoto imutável.

`operationId` é uma correlação real entre esses eventos, diferente de aproximar download/upload por horário. Só agrupar após confirmar família, identidade/tenant/host autorizados e vínculo consistente; não converter operationId em transferId v2. Dados históricos não ganham tenant a partir do usuário atual. Correlação não prova ACK do browser. Intervalo entre eventos de auditoria não é automaticamente duração de transmissão ou velocidade de rede.

O manager pode registrar completed da leitura e depois failed se a revalidação impedir a resposta final. Preservar os dois fatos e sua ordem, sem apagar a leitura concluída ou apresentar sucesso de salvamento. Se uma visão agregada existir, deve explicitar falha posterior/entrega não verificada; esse histórico não é uma publicação de upload nem permite uma confirmação global fabricada.

Casos obrigatórios de B: família sem schemaVersion; started+success=false; completed com as duas flags reais; arquivo vazio com size=0/hash válido; flags ausentes/inválidas; failed com bytes parciais; completed seguido de failed; operationId repetido em contexto divergente; campos extras/segredos excluídos. Nenhum caso deve produzir “Publicado”, “Arquivo salvo no computador” ou ACK browser inexistente.

Resolver nome atual do host apenas se autorizado, com rótulo “nome atual”; ID preservado para host removido/sem acesso sem consultar outro tenant. Ordenação estável timestamp/id e paginação server-side; filtros de data com UTC no contrato e fuso visível na UI. Diff sob demanda, com limite/política de máscara existentes e erro próprio. Detalhes precisam preservar erro **e** contexto, não escolher apenas um. Revisão visual e acessibilidade: ver `ux-review.md`, sem substituir a evidência planejada por este desenho.

## 9. Matriz de validação necessária

| Grupo | Casos e critério |
| --- | --- |
| Publicação real | Host OpenSSH compatível; extensão ausente/versão incompatível; filesystem sem hardlink; cross-device; permissões; disco cheio. Nunca alterar bytes/metadados de destino preexistente |
| Concorrência | Dois clientes mesmo nome; destino criado entre preflight/publicação; diretório/symlink existente; manter ambos simultâneo. Exatamente um sucesso por nome e demais conflitos, sem overwrite |
| Temporários | Nome colidido, diretório substituído, marcador ausente/divergente, arquivo inesperado, ACL remota; cleanup não remove recursos alheios, não recursa, não executa após revogação |
| Interrupção | Cortar rede antes/durante escrita, após close, antes/depois de hardlink, após ACK antes do commit DB e após commit antes da resposta HTTP. Incerteza representada, sem duplicação automática |
| DB/instâncias | Quotas/reservas transacionais desde A, tenant de evento imutável após mudança do ator, DB indisponível antes/depois do efeito; restart; dois workers; worker congelado/lease expirada; Redis indisponível. Nenhum takeover perigoso nem sucesso fabricado |
| Integridade | Zero bytes; máximo−1/máximo/máximo+1; stream truncado, tamanho mentiroso, chunk errado/duplicado/fora de ordem; fonte muda; hash incorreto; sufixo parcial; replay após publicação bloqueado |
| Segurança | ACL revogada em cada fase; tenant alternado; ID de outra pessoa; reautenticação; pins alvo/bastion; 1Password; sessão desvinculada; paths malformados. Reusar gates atuais |
| Fila/UI | 0/1/100/101 itens, nomes longos, conflito no meio, cancelar item/fila, retry conforme estado, resposta atrasada, reload e reseleção; sem promessa de rollback após publicação |
| Memória/proxy | Matriz de tamanhos/concorrência, RSS/externa/browser, backpressure lento, timeout, quotas, buffering e encerramento de recursos; limite só aumenta após evidência |
| Relatório | Todos os estados da matriz v1/v2 e perfil session-sftp sem versão (started false, leitura concluída/entrega não verificada, falha posterior), payload inválido, erro+contexto, host apagado/negado, paginação estável, fuso, máscara/diff, loading/empty/error/tenant; desktop/tablet/390px, zoom 200%, temas, teclado/foco |
| Regressão | SFTP list/download/upload/editor/backups/restore e autorização; terminal-experience se área útil mudar; PTY real somente se transporte/resize for alterado |

Executar testes de service/controller/contracts e laboratório SFTP real existentes/adaptados; `npm run test:sftp:web`, typecheck/lint/build e `npm run validate:sonar` no SHA candidato, com revisão independente e manual aplicável. Consultar scripts/ambiente vigentes antes de executar. Nesta atividade: apenas leitura de código/documentos/protocolo e confirmação de SHA; **nenhum teste executado**.

## 10. Pontos que exigem revisão antes do código correspondente

1. Implementar migração aditiva para estado único e evento tipado com tenant imutável/indexado; fechar transações, consulta autorizada e quotas desde A. Sem isso não há retomada/idempotência/auditoria histórica defensáveis.
2. Confirmar política de compatibilidade: hosts sem hardlink não recebem garantia por fallback; upload legado não muda sem migração explícita da UX.
3. Validar confiança no diretório/conta remota e limites de cleanup; SFTP v3 não resolve adversário com mesmo UID, ACLs invisíveis ou troca de ancestrais.
4. Aprovar semântica conservadora de unknown: hash igual não confirma autoria; algumas operações permanecerão sem conclusão automática.
5. Revisar números candidatos de TTL, quotas, concorrência, chunk e limite maior com capacidade real; não tratá-los como compromisso de produto ou resultado medido.
6. Definir suporte de download local grande/retomável por browser e aceite do relay backend; nenhuma promessa universal.
7. Auditar rollout/rollback: desabilitar admissão de novas operações, drenar as conhecidas, preservar tabelas/tombstones e temporários incertos; nunca “reverter” removendo destino final. Migração é aditiva; não fazer downgrade destrutivo do banco.

Arquivos potencialmente afetados: módulo backend SFTP e contratos compartilhados, Prisma migration/schema/repository, serviço frontend de transferências/fila, componentes SFTP existentes, parser/view do relatório e seus endpoints; configuração proxy somente no incremento D se o inventário exigir. Manual e evidência seguem o lifecycle. Sem alteração de auth, gateway WebSocket/SSH terminal ou dependências previstas.

## 11. Correção de download antecipada na NA-0221

O download pela sessão foi implementado e validado funcionalmente como correção necessária da NA-0221. Orquestrador informa commit `b8e9a656`, Sonar integral em execução e integração ainda pendente. Não é um incremento da NA-0222.

Contrato real: canal SFTP dedicado sobre a SSH da sessão, controle sftp_download/start-next-cancel, chunks ACK-pull de 64 KiB e limite explícito de 32 MiB, sem replay/retomada ou fallback REST. Reader/editor 2 MiB preservado; REST sem sessão mantém seu contrato anterior. O hash confirma bytes lidos, não snapshot remoto imutável ou gravação no browser.

Ver [download-design.md](../NA-0221-sftp-transfers/download-design.md), [revisão independente](../NA-0221-sftp-transfers/agent-download-independent-review.md) e [revisão de UI](../NA-0221-sftp-transfers/session-download-ui-review.md) da NA-0221. Seus gates/resultados não aprovam A–D. Após MERGED e MASTER_SYNCED, a NA-0222 fixa sua baseline incluindo essa correção e segue o escopo autorizado, sem duplicar sua entrega.
