# NA-0222 — Revisão independente de código A–D

Data: 2026-12-04T19:48:27-03:00. Revisor: `/root/a_contract_review`, papel lifecycle reviewer. Base inspecionada: `888474f73ca0e9010fd7697834d71caef47f6ff9`. Candidato local no worktree `.tmp/NA-0222`, sem SHA final de entrega neste parecer.

## Parecer e alcance

**PASS_WITH_WARNINGS para a revisão estática dos trechos A–D examinados. Não aprova o gate integral nem a entrega.** Os bloqueios de código identificados nas rodadas anteriores tiveram correções verificadas focalmente. A falha TLS do gate integral permanece falha, com causa aberta; build, Sonar, regressões aplicáveis e homologação não são substituídos por este documento.

Consolidação das revisões preliminares de contrato, persistência, motor, chunks, fila e relay realizadas nesta thread. Foram reutilizadas as leituras já feitas, sem repetir laboratórios nem reler toda a implementação. `design-review.md` histórico foi preservado. Na parte frontend aplicou-se a skill frontend-full-cycle-agent em modo de revisão, sem edição de aplicação.

## Fontes e garantias examinadas

| Recorte | Fontes/funções principais | Conclusão estática |
| --- | --- | --- |
| A — persistência | Migração `20261204202000_sftp_transfer_control`, `schema.prisma`, `sftp-transfer.repository.ts`: buckets/create/change; `sftp-transfer-state.ts` | Buckets SQL atômicos na ordem tenant→ator; leitura de idempotência após locks sob ReadCommitted; transação reúne estado, evento e quotas. Guardas de slot/proprietário, sessão, rota e liberação impedem as combinações inválidas apontadas. |
| A — efeitos remotos | `sftp-transfer.service.ts`: receive/publish/failed/cleanup; `sftp-transfer-remote.ts`: call/writePayload/hashFile/probePublication; `sftp.service.ts`: withTransferChannel | Excesso recusado antes da escrita; publicação por hardlink, sem fallback de overwrite; ACK e persistência separados; fechamento incerto conserva unknown. Cleanup verifica recurso/marcador e não remove destino final. |
| B — relatório | `sftp-audit.routes.ts`, `sftp-audit.service.ts`: sources/list/detail/project; `packages/shared/src/sftp-audit.ts`; emissão de tenant em `ssh.gateway.ts` e `sftp.controller.ts` | Rotas administrativas autenticadas, tenant histórico na consulta e detalhe; legado limitado a SFTP com tenant JSON inteiro registrado pelo servidor. Sem inferir tenant do ator atual. ACL atual controla nomes/detalhes; parser diferencia publicação, leitura remota e fatos inconsistentes. |
| C — fila | `sftp-upload-queue.ts`: send/drain/resume/verifiedPrefix; `SftpUploadQueue.vue` | Oito itens, um envio sequencial, intenção de pausa/cancelamento reavaliada após esperas, reseleção recuperável e política de continuação após conflito visível. Sem republicação automática de resultado desconhecido. |
| D — chunks limitados | Migração `20261204212000_sftp_transfer_chunks`; repository change/chunks; remote verifyChunks/writeChunk; service prepareChunks/receiveChunk/finishChunks; `sftp-chunk-admission.ts` e rotas | Chunk de até 1 MiB, exato salvo o último; até 32 chunks/32 MiB. Prefixo e posição verificados, escrita r+ sem truncamento, confirmação atômica e finalização integral separada. Replay confirmado relê estado sem SSH. Admissão de corpos antes do parser limita memória por processo. |
| Relay | `sftp-durable-upload.ts`: publishRelayTarget; `sftp-transfer.ts`: transferRemoteFile | Origem continua Blob limitada; destino usa A. Resposta perdida é consultada, não republicada. Cleanup não desfaz resultado confirmado. Contexto é revalidado antes de novos efeitos e resultados tardios na interface. |

Caminhos backend da tabela são relativos a `apps/backend/src/modules/sftp/`, exceto schema/migrações em `apps/backend/prisma/`, e gateway em `apps/backend/src/modules/ssh/`. Caminhos frontend são relativos a `apps/frontend/src/services/`, com o componente em `apps/frontend/src/components/`.

## Correções verificadas nas revisões focais

- Idempotência na última vaga de quota, criação concorrente dos buckets, acquire combinado com liberação e entrada em fase ativa sem slot/proprietário.
- Proteção do claimOwner e identidade de rota; liberação condicionada ao estado resultante, sem takeover por TTL.
- `failed()` exige quiescência quando o remoto existe; incerteza anterior à primeira mutação também conserva reserva. ACK de publicação e persistência incerta de chunk não viram falso fracasso conhecido.
- Deadline do multipart, checkpoints de cancelamento/autorização por bloco e remoção da dependência privada de extensão SSH.
- Status genérico de hardlink preservado; não aciona automaticamente conflito/manter ambos. Preflight de destino ocupado não substitui a proteção atômica do hardlink.
- Admissão do corpo de chunk antes do parser; replay retorna leitura posterior à confirmação observada.
- Cancelamento durante finish, pausa/cancelamento durante leitura/hash local, recuperação de arquivo reselecionado divergente e política visível da fila.
- Invalidação de contexto após cleanup e GET/cancel de recuperação no relay, mais conferência no chamador.

## Adendos finais verificados por leitura

`sftp-durable-upload.ts` agora envia o FormData com `Content-Type: multipart/form-data`, afastando o default JSON do cliente HTTP. O orquestrador informou **5 testes unitários PASS, browser relay PASS e lint PASS** após esse ajuste. Esses testes não foram executados por este revisor.

Em `inspect()`, `publicationConfirmed` deriva de `state === completed` e `reservationsRetained` de `reservationReleasedAt === null`; `destination` continua `not_observed`. A reconciliação não abre outro canal nem toma o slot do trabalhador incerto.

Os hooks callback de `sftp-transfer.routes.ts` mantêm aquisição pré-parser e liberação idempotente em erro/resposta/finally. A conversão de tipos/retornos examinada não remove guardas. No relatório, as rotas usam requireAuth/requireAdmin e sources exige tenant JSON inteiro no legado; o tenant REST é extraído do principal autenticado, sem spread de detalhes que possa sobrescrevê-lo.

## Gate TLS: análise independente e causa aberta

O gate integral informado teve Vitest **5.303 PASS** e Node **1.215 PASS/1 FAIL**, interrompido por `TLS_LAB_LIVE_FAILED`. Foram lidos `coverage/tls-lab.json` e `coverage/tls-lab-diagnostics-nujmxH/subprocess.json`: falha HEALTHY_REQUEST em recovery, EOFError, autorização esperada positiva; cleanupVerified true. Nenhum teste TLS foi executado por este revisor.

O caminho `tools/network-access/live.mjs → runSoak → createTacacsServer` instancia Prisma, Fastify e NetworkAccessService diretamente. O caminho examinado não inicia container/bootstrap nem SftpAgentBus. O construtor do bus apenas prepara o codec; conexões/timers dependem de start. Portanto não foi identificado nexo direto com o novo bus.

`docs/changes/2026/12/NA-0221-sftp-transfers/implementation.md` já registra recovery EOF e baseline EOF sob os mesmos limites antes de NA-0222. Isso demonstra recorrência anterior, não causa específica da ocorrência atual. O máximo authorize inclui a injeção de 350 ms; métricas cumulativas não identificam qual etapa fez a requisição saudável falhar. EOF tampouco distingue timeout de socket, deadline de operação ou outro encerramento.

O orquestrador informou reprodução focal exclusiva posterior **PASS, não reproduzido**. Não converte o integral reprovado em aprovação e não demonstra correção causal. Mantêm-se asserções e limites de 200/350/400 ms; nenhum ajuste de baseline ou repetição em busca de verde foi autorizado por este parecer.

## Riscos residuais e gates

- Estados desconhecidos podem reter slots e quotas indefinidamente; inspeção mostra estado persistido, não observa o destino remoto. Sessão perdida não ganha reassociação implícita.
- Mesmo UID/root permanece fronteira de confiança no host; hashes não provam autoria e completed não significa fsync durável após crash.
- D permanece limitado a **32 MiB**. O orquestrador informou aproximadamente **16 minutos para 32 MiB**; desempenho requer avaliação antes de aumentar limites. Este revisor não mediu essa duração.
- Relay ainda usa Blob na origem e não oferece retomada da origem/streaming backend completo.
- Admissão de buffers é por processo; quotas de efeitos remotos são distribuídas. O relatório exclui legado sem procedência de tenant e não certifica a configuração atual da instalação.
- Gates integrais, Sonar, regressões de terminal/PTY quando aplicáveis, UI/manual e homologação precisam de evidência própria no candidato correspondente. Seus estados não são inferidos de parecer estático.

Uma análise Sonar **diagnóstica separada**, como descrita pelo orquestrador, pode investigar achados usando LCOV real parcial e o helper padrão de normalização, desde que mantenha validationPassed=false/incomplete, não substitua evidência integral nem renove/aprove baseline. Quality Gate verde nessa análise não aprova a frente. Nenhuma metadata Sonar foi alterada por este revisor.

## Validação efetivamente executada por este revisor

Leituras focais e inspeção de diff/código/logs. Na revisão editorial separada da Central de Segurança, cálculo dos hashes dos seis controles, loadSecurityCenter e **9/9 testes do catálogo PASS**; somente connections estava stale e foi revalidado. Conteúdo público preservado e testsExecuted=false mantido para os testes de produto mapeados. Evidência: [security-center-editorial-review.md](security-center-editorial-review.md).

Não executados nesta revisão A–D: testes de aplicação, labs 32 MiB, TLS, PTY, browser, build completo ou Sonar. Contagens informadas pelo orquestrador estão identificadas como tal. Alterações deste revisor limitadas a documentação/catálogo; nenhum código de aplicação, design-review histórico ou baseline Sonar modificado.

Próximo passo: consolidar evidências restantes e tratar a falha integral como gate aberto; não declarar Delivered/merge/publicação a partir deste parecer.

## Ressalva adicional B/D — estado pausado no resumo

Após a consolidação, foi apontado o mapeamento existente em packages/shared/src/sftp-audit.ts: paused → in_progress. O estado durável paused exige escritor fechado e slot liberado; o resumo Em andamento pode sugerir atividade inexistente e ocultar a necessidade de retomada. Exibir a fase apenas no detalhe não resolve essa ambiguidade na lista. Recomenda-se correção pequena de projeção/label para Pausado e teste correspondente, sem alterar estado ou migração de banco.

Classificação: P2 de fidelidade de estado/UX, não evidência de publicação indevida ou bypass de autorização. Deve ser corrigido antes de declarar B/D pronto. O candidato pode permanecer congelado para concluir os diagnósticos já iniciados; qualquer patch posterior terá fingerprint e validação próprios. Nenhuma alteração de aplicação foi feita por este revisor. Esta ressalva complementa PASS_WITH_WARNINGS estático e não aprova entrega enquanto pendente.

## Revalidação da ressalva P2 — 2026-12-14T17:56:56-03:00

Correção já existente reconferida: paused tem projeção própria e rótulo Pausado.
Testes focais de auditoria 32/32 PASS nesta retomada; relatório sintético de navegador
labels-paused-report.json preserva cinco hashes iguais às fontes atuais. Revisão
independente somente leitura confirma o ajuste. P2 resolvido neste escopo, sem
aprovação integral da frente ou nova homologação. Performance da retomada segue
pendente: prefixos completos pré/pós causam leitura O(n²); medir componentes antes
de otimizar, preservando testes de integridade e revogação.
