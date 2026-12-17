# NA-0222 — Contrato executável do incremento A

2026-12-04T17:13:13-03:00. Proposta concreta complementar ao design; código A ainda não iniciado. Transporte do provedor em laboratório próprio. Não representa aprovação de capacidade/publicação.

## Identidade e persistência

MySQL é a única fonte do estado. Migração aditiva para transferência, evento e reserva; sem alteração destrutiva de logs, usuários ou sessões.

- Transferência: UUID; tenant/ator/host imutáveis; hash de chave de idempotência e fingerprint imutável da criação; vínculo hash à sessão autenticada (sid/versão/delegação), nunca token; diretório/nome solicitado; tamanho inteiro 0..33554432; estado/revisão; cancelRequested; identidade de rota; recurso temporário interno e marcador aleatório; hash/bytes efetivamente verificados; timestamps e erro sanitizado.
- Unicidade de chave: tenant+ator+idempotencyKeyHash. Fingerprint inclui vínculo autenticado, host, diretório/nome/tamanho. Mesma chave/corpo retorna mesmo registro; corpo/vínculo diferente dá 409. Rotação de access token na mesma sessão não muda o vínculo; novo login não retoma automaticamente.
- Toda mutação (content/publish/cancel/reconcile com efeito/cleanup) compara o vínculo autenticado atual ao persistido, além de revalidar sessão, tenant, ator e ACL do host. Novo login do mesmo ator recebe recusa, não transferência implícita. Consulta histórica pode mostrar registro autorizado sem conceder direito de continuação; reassociação de sessão não será implementada implicitamente em A.
- Evento: UUID, transferId/revision únicos, tenant/ator/host imutáveis, instante e campos allowlisted. Índices tenant+instante+id e tenant+transferId. Evento e transição na mesma transação. Sem FK com exclusão em cascata de usuário ou host que apague histórico.
- Reserva: buckets tenant e ator, atualizados em transação, sempre na ordem tenant→ator. Contagem e bytes máximos declarados; nenhuma contagem em memória como fonte de quota. Conflito de admissão reverte todos os increments.
- Limite efetivo de entrada/escrita é o tamanho reservado, não apenas 32 MiB. Antes de enviar cada bloco ao SFTP, recusar bytes cumulativos acima desse tamanho; size=0 não aceita payload. Corpo truncado ou excedente não alcança ready. O excedente não pode ser escrito primeiro e descoberto somente na verificação final.
- Slots de efeitos ativos são contadores transacionais nos mesmos buckets, adquiridos por CAS antes de consumir o corpo ou abrir escritor; transferência registra se detém slot. Worker desconhecido mantém slot reservado. Encerramento HTTP/TTL não libera slot; abertura/efeito assíncrono ainda pendente conta até encerrar. Limite local de 8 é proteção adicional, não substitui limites distribuídos de ator/tenant.
- Limites iniciais de laboratório A: 8 operações/256 MiB por ator; 32 operações/1 GiB por tenant. Concorrência efetiva de efeitos remotos: 1 por ator, 4 por tenant e até 8 por processo. Criadas, conflito e temporários incertos continuam ocupando operações/bytes. Estes números são limites configurados candidatos, não capacidade medida.

## Transições e efeitos

Todas as mutações usam revisão esperada. Comando de cancelamento também gera revisão/evento; worker relê a intenção antes de cada próximo efeito. Não se apropria de operação por TTL.

| Estado | Comando/resultado permitido |
| --- | --- |
| created | claim exclusiva para receiving; cancel sem efeito remoto → cancelled e libera reserva |
| receiving | escrita no temporário com close confirmado → verifying; ACK/encerramento incerto → unknown; cancel só é confirmado após comprovar fim do escritor |
| verifying | tamanho/hash remoto íntegros → ready; divergência conhecida → failed; efeito/fechamento incerto → unknown |
| ready | publicar com nome válido → publishing; cancelar com escritor encerrado → cancelled com cleanup separado |
| conflict | novo nome/manter ambos → publishing sob revisão; cancelar conforme ready |
| publishing | ACK hardlink + persistência → completed; resposta remota de conflito confirmada → conflict; perda de ACK/revogação/DB posterior → unknown |
| completed | consulta idempotente e cleanup do temporário; nunca excluir destino final |
| cancelled/failed/expired | sem reabrir escrita; cleanup autorizado separado; retry explícito cria outra operação |
| unknown | consulta/reconciliação conservadora; nenhuma republicação, renomeação ou liberação automática |

Prazo de continuação inicial 24 h; idempotency tombstones pelo menos 7 dias, sem exclusão automática nesta entrega. Prazo vencido proíbe novo efeito, mas não prova remoção nem encerra escritor. Estados intermediários abandonados não são convertidos em falha/sucesso por leitura de relógio. Reconciliação pode cercar logicamente o worker antigo por revisão, mas não inicia outro escritor remoto.

O prazo de continuação proíbe novos envios/publicações, não a limpeza explicitamente autorizada de recurso próprio com escritor comprovadamente encerrado. Cleanup tem estado ortogonal none/pending/cleaning/removed/unknown e claim durável por revisão; não há dois cleaners nem takeover por TTL. A mesma transação que registra removed libera buckets uma única vez (reservationReleasedAt/CAS). Falha DB posterior à remoção mantém cleaning/unknown; não repete exclusão sem revalidar propriedade. Marcador já removido com diretório ainda existente e propriedade incerta mantém reserva. Ausência observada do caminho só permite encerrar cleanup se nenhum escritor/cleaner antigo puder recriá-lo; não prova publicação ou autoria do destino final.

Resposta SFTP explícita de falha de mkdir/open/write que não seja perda de transporte pode resultar em failed, com limpeza/reserva conforme recursos efetivamente criados; erro genérico nunca vira conflito por si. Falha antes do primeiro efeito remoto libera reserva atomicamente. Verifying permite pedido de cancelamento: o escritor já teve close confirmado; parar leitura/fechar seu handle antes de cancelled. Falta de evidência de encerramento ou de efeitos mantém unknown. Publishing não admite cancelamento confirmado por intenção apenas.

Antes de mkdir/open/write/hardlink/unlink: intenção persistida. Transação falha antes da intenção → nenhum efeito. Callback perdido depois de emitir efeito → unknown e recursos reservados. Nenhum hash igual promove autoria/publicação a sucesso.

## Temporário e publicação

- Diretório privado aleatório dentro do diretório de destino, mkdir exclusivo 0700. Payload exclusivo 0600 e marcador aleatório vinculado ao registro; nome/caminho interno não vai ao relatório público. Persistir intenção/caminhos antes de criar.
- Resolver caminho e inspecionar ancestral/ownership/permissões antes dos efeitos; recusar symlink e ancestral gravável por grupo/outros no fluxo seguro inicial. Conta remota e administradores do host são a fronteira de confiança: SFTP v3 não fornece proteção contra adversário com mesmo UID/root.
- Não realizar cleanup automático quando essa confiança/propriedade não puder ser demonstrada. Marcador perdido/divergente, arquivo inesperado ou operação incerta conserva pendência/reserva. Nunca cleanup por prefixo, glob ou recursão.
- Escrita somente enquanto receiving; verificar tamanho real/hash por releitura do payload fechado. ready/verifying final/publishing/completed não aceitam escrita adicional. Edição/restauração existentes continuam contratos separados.
- Publicação usa somente hardlink OpenSSH v1 validado no laboratório, sem fallback rename/overwrite. Destino existente (arquivo, diretório ou symlink) permanece intacto. Verificar integridade novamente antes de publicar se houver intervalo entre requisições.
- Nome novo: basename UTF-8 com máximo 255 bytes, sem separadores, NUL, CR/LF, `.` ou `..`. Manter ambos limita a 10 candidatos; cada candidato tem intenção durável antes de hardlink. Erro genérico não é automaticamente conflito: exige resposta remota conhecida e observação explícita de destino ocupado.
- ACK hardlink seguido de falha de persistência deixa publishing/unknown, nunca repete automaticamente. ACK de sucesso persistido permite completed; fsync/durabilidade após crash não são inferidos.
- Cleanup depois de completed remove somente payload/marcador próprios e diretório vazio, jamais o nome publicado. Reserva só é liberada na transação que registra cleanup confirmado (ou ausência de qualquer efeito remoto).

## Provedor e cancelamento

Novas operações A usam o mesmo provedor autenticado direto/bastion/agente. Identidade efetiva (tipo, host fingerprint e, quando aplicável, agente/geração/proprietário) fica registrada. Troca de rota é recusada; retomada/reassociação futura exige revisão explícita, não fallback.

Cada efeito remoto tem deadline finita; abertura limitada a 60 s e canal agente a 10 min no protótipo. Limites de efeito/ociosidade do motor serão exercitados no laboratório; timeout não comprova ausência de efeito. Nenhuma Promise cancelada é tratada como escritor encerrado. Escritor ativo mantém reserva até encerramento/resolução, inclusive quando seu canal HTTP já fechou.

Cancelamento em publishing apenas registra pedido e aguarda evidência. Se publicar foi confirmado, estado é completed com pedido preservado; não desfaz publicação. Cancelamento em receiving pode ficar solicitado enquanto fecha/verifica o escritor; se não confirmar o fechamento, unknown. Revogação bloqueia próximos efeitos e mantém cleanup pendente sem acesso privilegiado de manutenção.

## API e critérios de saída

Rotas aditivas do design, todas autenticadas e autorizadas no tenant/ator/host atual. Idempotency-Key não é credencial; transferId de outro escopo retorna 404. Corpo de conteúdo só é consumido após admissão/claim, evitando buffers não admitidos. Máximo 32 MiB; nenhuma mudança implícita do download REST legado.

Testar MySQL real: duas instâncias disputando mesma chave/quotas/revisão, evento+estado atômicos, erro DB antes/depois de efeito, ator mudando de tenant e reinício. Testar OpenSSH: hardlink, disputa, destinos preexistentes/symlinks, integridade, ACK perdido em mkdir/open/close/hardlink, cleanup estrangeiro e cancelamento por fase. Nenhuma evidência de transporte substitui esses testes.

Entrada B: contrato de estados/projeção e eventos A estabilizado. Entrada C/D: idempotência/quotas/escritor A validados. Publicação, manual, Sonar e homologação continuam gates próprios.
