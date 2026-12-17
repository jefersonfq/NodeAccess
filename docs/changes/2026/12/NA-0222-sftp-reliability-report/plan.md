---
change_id: NA-0222
title: Confiabilidade SFTP e relatório operacional
type: feature
status: ready-for-tests
created_at: 2026-12-04T07:38:14.055229-03:00
base_branch: master
base_sha: fc86acad2bd53b14e87c86d16e85394525693909
branch: feature/NA-0222-20261216-sftp-integration
owner: unassigned
planner: codex-work-planner
risk: high
issue: null
---

# NA-0222 — Confiabilidade SFTP e relatório operacional

## Resumo atual — integração autorizada, gates pendentes

Atualização 2026-12-17T09:22:28-03:00: candidato commitado `08e08585901d0741d2b80cb93cb3bdc70ae1c345`, sobre o merge RADIUS `fc86acad2bd53b14e87c86d16e85394525693909`, permanece reprovado: CI dependências detectou Vite CRITICAL (GHSA-p4f5-76q4-ffq7/CVE-2026-140097; produção zero, desenvolvimento um); PTY08 falhou no setup apk/htop antes dos testes, com cleanup confirmado, sem aprovação de PTY/terminal/SFTP web nesse ensaio. Falhas preservadas.

Correção necessária autorizada e aplicada somente em `apps/frontend/package.json` e `package-lock.json`: Vite frontend7.3.7→7.3.8 e transitivo do Vitest8.3.4→8.3.7; Rolldown/bindings1.2.13→1.2.18, PostCSS8.5.29→8.5.32 e @oxc-project/types0.153.0→0.156.0, mínimos exigidos. Sem novos overrides/pacotes, sem force ou redução de gates. No snapshot exato de08: npm ci, build shared, typecheck+build frontend e98 testes/10 arquivos SFTP PASS; auditorias completa/produção zero. No WT corrigido: npm ci Node24.22.1/npm11.19.1 e ambas auditorias PASS, hashes dos dois arquivos preservados;13 fontes chunks e202 revisões Sonar válidas, manual:check-reviewed PASS5/5 e91 achados Gitleaks históricos ainda vinculados à baseline97. Evidências privadas `.tmp/NA0222-integration-evidence/ci-dependencies-08e/`. Novo commit/gates próprios, PTY real e release assinada permanecem pendentes; dependências alteradas invalidam o fingerprint anterior dos agentes. Agente2.1.2 mantido; nenhum artefato assinado novo foi produzido nesta correção.

Usuário autorizou integrar SFTP após RADIUS, com ajustes e homologação funcional
posteriores. Candidato consolidado para testes, em `.tmp/NA-0222-integration`,
branch `feature/NA-0222-20261216-sftp-integration`, base de integração RADIUS
`fc86acad2bd53b14e87c86d16e85394525693909`. Os testes abaixo pertencem às fontes locais
identificadas por hashes, não ao conteúdo limpo desse commit. Base original
`888474f73ca0e9010fd7697834d71caef47f6ff9` e worktree `.tmp/NA-0222` são históricos
preservados. Base RADIUS já integrada; os registros de preparação abaixo preservam a proveniência dos ensaios anteriores.

Revisão independente do ensaio chunks de 16/12: **10/10 PASS**, resultado e 13 hashes
de fontes conferidos com o candidato; snapshots before/after possuem o mesmo mapa de
arquivos, sem alterações. MySQL/OpenSSH/Fastify reais, migrações aditivas em banco
descartável; identidade/ACL/trial controlados, duas instâncias no mesmo processo.
Limpeza confirmada dos dois containers e rede próprios. Evidência privada canônica:
`.tmp/NA0222-integration-chunks/{result,summary,snapshot-before,snapshot-after}.json`.

O caso 32 MiB em 32 chunks levou **1074396 ms (17 min 54,396 s)**. Não houve otimização;
mantém-se a limitação conhecida de releitura de prefixo O(n²) e o limite de 32 MiB.
A medida anterior de 967155 ms é histórica; nenhuma melhoria ou capacidade produtiva
é inferida. Esse ensaio não valida browser/proxy/relay nem tamanho superior ao limite.

PTY top e htop têm relatórios próprios ok=true; terminal-experience e SFTP web foram
registrados PASS pelo implementador, com API sintética no SFTP web. Manual teve falha
inicial de expectativa de versão, preservada no summary geral ok=false; recheck separado
registrou manual:capture/test:manual exit 0 e encerramento do processo. O registro do
implementador inclui 160 migrações e revisão editorial/capturas. Não se atribui a esta
revisão uma nova inspeção visual ou homologação humana. Evidência em
`.tmp/NA0222-integration-pty/`; detalhes e limites no diário de 16/12 abaixo.

**Pendente:** candidato corretivo sobre08 e revisão final de governança,
confirmação SQ-0100 no export final, gate integral próprio com testes/cobertura/Sonar/CI aprovados.
A falha integral anterior em TLS continua preservada; focal PASS e Sonar RADIUS não
validam SFTP. Integração foi autorizada, mas não ocorreu nesta preparação. Nenhum
critério funcional adicional é marcado como cumprido sem evidência específica.
As afirmações anteriores de pausa/falta de autorização e análises em execução são
históricas, não o estado presente. Homologação humana e PKI/operação seguem pendentes.

Base de integração RADIUS: `fc86acad2bd53b14e87c86d16e85394525693909`, RADIUS integrado em origin/master. SQ-0100 já aplicada somente em sourceSha256,
range e evidence conforme revisão individual;202 hashes válidos. Gate/Sonar próprio
SFTP continua pendente. Nenhum ensaio anterior é atribuído ao SHA limpo da base.

Preparação local em 2026-12-17T08:56:36-03:00: alinhamento a4def sem conflitos;75 caminhos preservados antes da atualização documental,13 hashes chunks e202 revisões conferidos, manual5 atual e91 ocorrências históricas Gitleaks válidas contra baseline97. Nenhum scan/gate novo. Usuário autorizou em17/12 integração pelos gates e posterior versão/deploy; esta etapa não publica nem faz deploy.

Pedido de17/12: integrar SFTP somente após seus gates, preparar release2.3.0 proposta (consulta remota do coordenador sem colisão encontrada) e realizar deploy VPS autorizado. Pré-upgrade exige backup e restauração isolada verificada; aplicar as duas migrações aditivas SFTP, conferir saúde/fluxos após deploy e preservar reversão da aplicação sem downgrade do banco. Homologação humana é distinta e permanece posterior; produção não foi validada nesta preparação. Agente2.1.2 é correção necessária para o updater reconhecer a nova entrega: somente dois campos version alterados,19 testes focais de artefatos/assinatura PASS e0SKIP reportados e log conferido; artefatos assinados antigos exigem rebuild na release, ainda não realizado.

RADIUS PR115 já integrada pelo coordenador no merge `fc86acad2bd53b14e87c86d16e85394525693909`, árvore idêntica4def. O alinhamento ao merge e o commit08 já ocorreram; correção Vite e novos gates estão pendentes de consolidação.

Estado documental ready-for-tests: validações focais concluídas nos hashes registrados; não substituem os gates do novo candidato. O SHA final do commit será anexado à PR/evidência, sem ser antecipado neste documento.

Base integrada confirmada em 2026-12-17T09:09:33-03:00: `fc86acad2bd53b14e87c86d16e85394525693909`. Gates próprios SFTP no candidato commitado permanecem pendentes; ensaios históricos continuam vinculados aos hashes de fontes.

## Estado histórico e decisões anteriores

Atualização 2026-12-16T08:55:27-03:00: usuário autorizou integrar SFTP após RADIUS, aceitando ajustes e homologação posteriores. Candidato LOCAL_WIP em `.tmp/NA-0222-integration`, branch `feature/NA-0222-20261216-sftp-integration`, base RADIUS `5408610d957d8848021b5aff091820070e9ac286`; original `.tmp/NA-0222` preservado. Integração autorizada não transforma gates pendentes/falhos em aprovação. Desempenho de 32 MiB e homologação seguem pendentes; limite inalterado. Registros anteriores de falta de autorização e base/branch são históricos. Sem commit/push nesta preparação. Patch/inventário SHA256 de 45 novos arquivos em `.tmp/NA0222-integration-evidence`; conflitos somente em índice (união de entradas) e metadata do catálogo (revisão conjunta). Validação focal em andamento; Sonar RADIUS não cobre SFTP.

Decisão de 2026-12-14: Sonar pausado durante o desenvolvimento e adiado para o
fechamento de versão, substituindo a cadência de 2026-12-10. Acumular alterações,
achados e evidências no implementation.md; manter testes focais e obrigatórios.
As referências abaixo ao diagnóstico em execução são históricas: nesta retomada
não foi encontrado processo local de scanner/validate:sonar ativo. Falhas anteriores
permanecem registradas, sem aprovação integral ou autorização de publicação.

A–D implementados em LOCAL_WIP no worktree isolado, incluindo agente REST multigateway, persistência/quotas, publicação sem sobrescrita, relatório B, fila C e chunks/retomada D. [implementation.md](implementation.md) consolida resultados locais e limitações; gates finais ainda abertos. **Limite de 32 MiB mantido**: ensaio D de 32 chunks levou **967155 ms**, com releitura do prefixo O(n²). Aumento de tamanho permanece condicionado a nova validação de performance/memória, sem promessa de capacidade. Manual/capturas/revisão editorial locais realizados; terminal-experience e PTY real top+htop PASS no escopo SSH direto/identidadeDB-JWT sintética. Gate integral Sonar FAIL/interrompido por TLS recovery EOFError; focal3/3PASS716requests não reproduziu EOF nem confirmou causa e não substitui o gate. Diagnóstico Sonar separado em execução com LCOV Vitest real parcial e approval=false. P2 pausedlabel corrigido no worktree, com evidência de navegador anterior reconferida por hashes e 76 testes focais PASS em 2026-12-14. Candidato final, performance e homologação pendentes; Sonar adiado ao fechamento da versão. Commit/publicação não autorizados.

## Contexto e situação anterior

Upload limitado a 32 MiB usa Buffer e grava diretamente no nome final. No fluxo exclusivo, wx evita sobrescrita, mas pode deixar conteúdo parcial visível. Relay remoto→browser→remoto acumula Blob/File e emite auditoria independente. Auditoria atual usa booleano success e persistência best-effort. Inventário detalhado: [design.md](design.md), seção 1.

A revisão real em Chromium com API sintética confirmou: resultado ausente tratado como falha; tabela móvel cuja visão inicial omite operação/arquivo/resultado; linha de 487 px com metadados/diff; 15 ações para cinco eventos, 12 desabilitadas; erro ocultando contexto; host por ID; filtros sem rótulos visíveis/semântica a revisar e diff claro de leitura visualmente fraca. Título claro legível e teclado Diff/retorno de foco funcionaram.

[ux-review.md](ux-review.md) registra SHA b702b0eb69770d8f1f665739d08c181db05e5f08, hash da view, sete capturas privadas, positivos e limites. Essa revisão não é baseline do futuro master nem validação de backend, ACL, integridade ou streaming.

A correção de download via agente foi incorporada à NA-0221 e validada funcionalmente. Correção funcional consolidada em `b8e9a656` e integrada pelo PR114, após gates do candidato `ad8a833d3`. Ver registro da NA-0221; nenhuma validação é atribuída antecipadamente à NA-0222. O download pela sessão usa a SSH existente, canal SFTP próprio, chunks de 64 KiB e limite explícito de 32 MiB, sem fallback REST. O REST sem sessão mantém contrato separado. Ver [contrato implementado](../NA-0221-sftp-transfers/download-design.md) e [revisão independente](../NA-0221-sftp-transfers/agent-download-independent-review.md). Essa evidência não é baseline nem teste da NA-0222.

## Problema e objetivo

Evitar destinos parciais e sobrescrita em disputa; oferecer conflitos, fila/cancelamento/repetição com resultado honesto; suportar arquivos maiores/retomada com recursos limitados. O relatório deve permitir identificar operação, servidor/arquivo e resultado, com detalhes autorizados que preservem erro e contexto sem inventar conclusão, métricas ou correlação.

## Escopo

- Incluído A: estado durável único, eventos com tenant imutável/indexado, admissão/quotas transacionais, temporário privado, publicação sem overwrite, renomear/manter ambos e resultado desconhecido quando o efeito remoto é ambíguo.
- Incluído B: relatório, compatibilidade histórica/versionada, resumo móvel, filtros, Detalhes sob demanda e ações contextuais.
- Incluído C: multiseleção, fila limitada e cancelamento/repetição por item.
- Incluído D: streaming/chunks, integridade e retomada segura; 32 MiB mantidos nesta implementação. Aumento finito posterior condicionado aos gates de capacidade, sem alegação de arquivo grande ilimitado; suporte de browser explicitado.
- Incluído transversal: ACL/tenant/pins/credenciais/revogação, migração aditiva quando necessária, compatibilidade, recuperação, manual e validação independente.
- Excluído: tamanho ilimitado, fallback que sobrescreve, autoria provada apenas por hash, rollback apagando destino final, refatoração ampla ou dependência gratuita, redefinição de auth, mudanças de gateway/WebSocket/SSH terminal sem necessidade demonstrada nos contratos A–D e mudança implícita do overwrite intencional de edição/restauração.

## Critérios de aceitação

- [ ] A1. Nome final não expõe bytes parciais; publicação confirmada corresponde aos bytes/hash verificados.
- [ ] A2. Disputa entre clientes, destino criado durante envio, symlink e diretório preexistentes não têm bytes/metadados sobrescritos. Capacidade/filesystem incompatível falha explicitamente.
- [ ] A3. Renomear/manter ambos preserva no-overwrite com tentativas limitadas; erros genéricos não viram conflito automaticamente.
- [ ] A4. Estado/idempotência sobrevive a reinício; intenção precede efeito. ACK perdido, cancelamento/revogação após publicação e falha de persistência posterior não geram sucesso/falha inventados, exclusão final ou repetição cega.
- [ ] A5. Temporário exclusivo/privado vincula operação/ator/tenant; cleanup só remove recursos próprios comprováveis e fica pendente quando propriedade/autorização é incerta.
- [ ] A6. Eventos tipados têm tenant imutável e índices de consulta; mudança de tenant do ator não reatribui evento histórico. Estado e evento persistem atomicamente, com unicidade por revisão.
- [ ] A7. Admissão atômica limita operações e bytes desde A; temporários pausados, desconhecidos ou expirados continuam reservados até resolução definida. Expiração de lease não autoriza outro escritor SFTP.
- [ ] B1. Resumo mostra quando, quem, operação, servidor/arquivo e resultado; detalhes secundários/diff são recuperáveis sob demanda, inclusive em mobile, sem overflow horizontal da página.
- [ ] B2. Parser distingue legado, ausente/inválido, iniciado, falha explícita, concluído verificado/não verificado e desconhecido. Perfil session-sftp sem schemaVersion da NA-0221: started+success=false é iniciado; completed+success=true+completionVerified=true+deliveryVerified=false é leitura remota concluída com entrega não verificada, nunca publicação ou arquivo salvo no computador. Preservar falha posterior do mesmo operationId. Dado ausente não vira zero, falha ou sucesso.
- [ ] B3. Detalhes agrupam identidade, origem/destino, resultado/erro, tamanho/tempos disponíveis, backup e metadados; allowlist/redação/escape sem JSON bruto ou segredos. No download de sessão, mostrar operationId, estado/transporte, bytes/hash e flags realmente registrados, distinguindo leitura e entrega; nenhum ACK browser inferido.
- [ ] B4. Correlação/duração/velocidade só aparecem com dados suficientes; nome atual autorizado não é apresentado como histórico.
- [ ] B5. Loading/vazio/filtro sem resultado/erro-retry/permissão negada, paginação/ordenação/fuso e troca de tenant/respostas atrasadas funcionam.
- [ ] B6. Desktop/tablet/390 px, zoom 200%, temas, nomes longos, teclado/foco/retorno, semântica e status textual validados; contraste do diff medido. Restaurar preserva confirmação, autorização e conflitos.
- [ ] C1. Fila limitada não lê todos os arquivos em memória; conflito/falha de um item não corrompe outros. Cancelar/repetir respeita fase/resultado persistido.
- [ ] C2. Troca de tenant/logout encerra contexto antigo; backend revoga conexões e não reutiliza operação automaticamente após reautenticação. Cancelar solicitado não significa publicação desfeita.
- [ ] D1. Manter 32 MiB até validar protocolo/quotas/memória/proxy. Arquivo maior usa chunks/backpressure sem Buffer/Blob integral; limites finais e suporte por browser documentados.
- [ ] D2. Retomada verifica conteúdo/prefixo, origem, autorização e exclusividade; nome/tamanho/mtime não provam identidade. Replay não duplica bytes/publicação e worker antigo não continua escrevendo após takeover.
- [ ] D3. Relay revalida ACL/pins/credenciais e revogação nos dois hosts. Download local grande/retomável só é anunciado nos caminhos de browser validados.
- [ ] T1. Testes/gates aplicáveis, manual e revisão independente completos no SHA candidato; evidências da NA-0221 não contam como validação da NA-0222.

## Estratégia técnica

O parecer independente [GO_WITH_RISKS](design-review.md) considera viável a execução incremental após integração. [design.md](design.md) incorpora as condições: estado autoritativo enxuto; fases/resultados derivados; evento tipado com tenant imutável/indexado; quotas transacionais desde A; nenhuma retomada de escritor apenas por lease. Contratos e capacidade real devem ser fechados/validados antes do código correspondente; o parecer não aprova implementação ou garantias não testadas.

| Incremento | Contrato e limite | Entrada/saída |
| --- | --- | --- |
| A — confiabilidade | SftpTransfer durável, estado único/eventos com tenant imutável, quotas transacionais, API aditiva, temporário exclusivo e hardlink validado; mantém 32 MiB | Master integrado/baseline; revisão de capacidades, propriedade, ACK perdido e migração; laboratório e validação independente |
| B — relatório | Parser versionado/allowlist, resumo/Detalhes separados, legado preservado | Estados A fixados; evidência visual antes/depois, tarefas e testes de contrato/autorização |
| C — fila | Itens vinculados a operações; AbortSignal + cancelar servidor; concorrência limitada | Idempotência/estados A aprovados; negativos de cancel/retry/tenant |
| D — streaming/retomada | Chunks/hashes, backpressure, quotas/TTL, prefixo verificado; relay backend sob revisão | Revisão própria de protocolo/browser, worker antigo, migração/chunks e proxy; integridade/memória/revogação |

Reutilizar Fastify, Prisma/MySQL, ssh2, crypto/streams e eventos existentes; sem framework de jobs novo. MySQL é a fonte autoritativa; não criar Redis como segundo lock/estado. Migração aditiva; publicação e cleanup separados. POSIX rename não garante no-overwrite, e hash igual após ACK perdido não prova autoria.

A/B podem compartilhar entrega com gates distinguíveis; C/D não entram implicitamente em A. Cada incremento exige baseline, critérios e validação próprios. Arquivos candidatos: backend SFTP, shared, schema/repository/migração, serviço/fila/componentes SFTP e relatório; proxy somente se necessário em D. A correção de canal da NA-0221 é dependência de baseline, não nova entrega. Preservar essa rota e testar regressão quando A–D a afetarem; não refatorar o transporte sem necessidade demonstrada.

## Riscos e mitigações

| Risco | Impacto | Mitigação | Critério de parada |
| --- | --- | --- | --- |
| Regressão da rota herdada da NA-0221 | Download falha/rota não autorizada/terminal afetado | Contexto selecionado explícito, sem fallback, testes direto/bastion/agente | Rota presumida ou impossibilidade de validar canal/PTY real quando alterado |
| Extensão/filesystem/disputa | Overwrite ou parcial | Hardlink validado, sem fallback inseguro | Não demonstrar preservação do destino |
| ACK perdido/DB após efeito | Duplicação/conclusão falsa | Intenção durável, unknown conservador | Repetir/apagar/publicar outro nome sem evidência |
| Propriedade/ancestral remoto | Apagar arquivo alheio | Registro/marcador, confiança explícita, sem recursão | Propriedade/autorização não demonstrável |
| Worker antigo/lease | Escrita concorrente remota | Não fazer takeover apenas por TTL | Escritor antigo puder gravar |
| Memória/disco/conexões | Exaustão | Chunks, backpressure, quotas/admissão | Crescimento proporcional ao arquivo/quota burlável |
| ACL/tenant/pins/detalhes | Acesso ou vazamento | Autorizar novamente, redigir, descartar resposta antiga | Regressão de isolamento/revogação |
| Auditoria histórica | Diagnóstico falso | Não registrado/desconhecido separados | Inferência sem campo/evidência |
| Migração/rollback | Perda de recuperação | Schema aditivo, drenar, preservar tombstones | Downgrade destrutivo/exclusão final |

## Matriz de testes e evidências

| Critério/risco | Teste/harness | Ambiente | Evidência | Obrigatório |
| --- | --- | --- | --- | --- |
| A1–A7 | Service/controller/contracts; SFTP real de capacidades, disputa, bytes/hash, ACK perdido/cleanup; quotas atômicas e tenant histórico | API e host descartável | SHA, resultados sanitizados e destino preservado | Sim |
| A4/C2/D2 | Reinício/DB/Redis, worker congelado/replay, revogação por fase | Laboratório controlado | Estado durável e efeito remoto observado | Sim |
| B1–B6 | Parsers com perfil session-sftp sem versão/flags reais/falha posterior; browser/tarefas, teclado/viewport/tema e API | Sintético e integração autorizada | Antes/depois, assertions e limites | Sim |
| C1–C2 | Fila 0/1/limite/limite+1, conflito/cancel/retry/resposta antiga | Unitário/browser/API | Resultado por item/contexto | Sim |
| D1–D3 | Chunks/prefixo/hash, fonte mutável, RSS/externa/browser, proxy/quotas | Arquivos sintéticos e dois hosts descartáveis | Tamanhos/concorrência/medições reais | Sim |
| Regressão SFTP | Suites existentes/adaptadas e npm run test:sftp:web | Conforme scripts atuais | Resumo/falhas sem dados reais | Sim |
| Qualidade | Typecheck/lint/build e npm run validate:sonar | SHA candidato, Sonar local | Gate integral, testes/cobertura/achados | Sim |
| Manual | nodeaccess-manual, manifest/procedimentos/capturas | Fluxos alterados validados | Evidência e capítulos revalidados | Sim |
| Área útil terminal | npm run test:terminal-experience:web | Browser | Resultado no SHA candidato | Se área útil afetada |
| Transporte/resize | npm run test:terminal-pty:real | Host descartável opt-in | Evidência PTY | Se transporte/resize afetado; ausência de ambiente bloqueia |
| Revisão independente | Harness confronta plano/diff/evidência | Último SHA | Parecer explícito PASS/PASS_WITH_WARNINGS/FAIL/BLOCKED | Sim |

Matriz técnica detalhada em design.md, seção 9; roteiro independente da etapa B em [validation-plan.md](validation-plan.md), com tarefas, evidências e matriz legado/v2/session-sftp, roteiro de referência; execução parcial/focal e lacunas atualizadas em implementation.md. Consultar comandos/ambiente vigentes antes de executar. Token/servidor Sonar ausente ou relatório incompleto bloqueia; falha de teste/cobertura não vira aprovação mesmo com gate verde.

## Baseline

- Base integrada: `888474f73ca0e9010fd7697834d71caef47f6ff9`, PR114 da NA-0221 já MERGED + MASTER_SYNCED antes da retomada.
- Branch efetiva: `feature/NA-0222-20261204-sftp-reliability-report`, worktree `.tmp/NA-0222` por concorrência/preservação de alterações alheias.
- Baseline própria: 3 suítes/71 testes PASS, registrada no contrato do provedor. Referências100c950/b8e9a656 e UXb702b0 permanecem históricas, não são candidato atual.
- Laboratórios e revisão desta frente usam head/base integrado mais hashes de fontes LOCAL_WIP; migrações apenas em MySQL descartável. Resultados por incremento e falhas corrigidas em implementation.md.
- Critérios abaixo permanecem sem aceite integral: cobertura focal não substitui candidato final, Sonar, terminal/PTY, acessibilidade assistiva e homologação.

## Rollback ou recuperação

Preservar documentos/alterações próprias e não misturar frentes. Após código, desabilitar admissão nova, drenar/reconciliar operações e preservar registros/tombstones; reverter aplicação/configuração de forma rastreável, mantendo schema aditivo e compatibilidade. Não apagar tabelas, temporários incertos ou destino final como “desfazer”. Cleanup remoto sem autorização fica pendente; TTL não promete remoção remota garantida. Ver design.md, seções 5 e 10.

## Mudanças de escopo e decisões

- 2026-12-04, IN_PLAN: usuário autorizou A–D/relatório e confirmou início imediato após integrar NA-0221; não encerrar apenas no planejamento.
- IN_PLAN: revisão visual incorporada; título claro/teclado Diff funcionaram, outros achados e lacunas estão em ux-review.
- IN_PLAN: persistência/idempotência antes de fila/streaming; TTL/quotas/limites maiores são candidatos de laboratório, sem prazo/prioridade/resultado inventado.
- NECESSARY_CORRECTION documental: referência ff380134 atualizada para 100c950; branch/baseline futuros explícitos; diário consolidado.
- Correção de escopo: o defeito de download relatado em 2026-12-04 foi tratado como NECESSARY_CORRECTION da NA-0221. Implementação/validação funcional concluídas naquela frente; integração pendente. Não duplicar P em A–D.
- Decisões da revisão GO_WITH_RISKS incorporadas: estado único, evento com tenant imutável/indexado, quotas desde A e ausência de takeover por TTL. Condições de entrada continuam obrigatórias; mudança material deve ser registrada antes do código correspondente. Roadmap consolidado pelo orquestrador, não por esta edição.

Referências preservadas: [Carbon Data table](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines), [Carbon accessibility](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/accessibility), [W3C WAI Tables](https://www.w3.org/WAI/tutorials/tables/) e [OpenSSH PROTOCOL](https://github.com/openssh/openssh-portable/blob/master/PROTOCOL). Aplicar à stack existente, sem design system/dependência por referência de mercado.

## Aprovação

- Decisão: GO_WITH_RISKS do desenho; implementação LOCAL_WIP possui validações focais PASS/PASS_WITH_WARNINGS, sem aprovação integral enquanto gates permanecerem abertos.
- Aprovado por: usuário — escopo A–D e início após integração; planejamento revisto independentemente. Owner não designado.
- Aprovado em: confirmação registrada em 2026-12-04T08:08:50-03:00; não representa merge/homologação NA-0222.
- Gates abertos: candidato/frescor, gate integral Sonar FAIL e diagnóstico separado não aprovativo, revisão P2 pausedlabel depois do diagnóstico, acessibilidade assistiva e revisão integral/homologação. Terminal-experience/PTY passaram no escopo documentado; NA-0221 integrada, branch/baseline e manual local desta frente já executados; publicação depende de autorização aplicável.
- Entrega NA-0222: LOCAL_WIP de código/documentação; COMMITTED/PUSHED/PR_OPEN/MERGED/MASTER_SYNCED não iniciados.

## Transição decidida em 2026-12-04T13:15:22-03:00
O usuário escolheu iniciar a implementação em nova conversa, após integrar/sincronizar NA-0221, com handoff curto para reduzir contexto. Escopo A–D e autorização de implementação preservados. Nesta thread, somente planejamento/documentos; definir SHA base e branch datada na abertura real da próxima conversa. Não atribuir validação NA-0221 à nova frente.

### 2026-12-04T19:07:31-03:00 — Evidência consolidada e limite D

Ver implementation.md para matriz Ran/Planned e artefatos privados. A–D implementados; aceite integral não marcado. D32MiB967155ms e prefixoO(n²) bloqueiam inferência de escala/aumento; relay segue até32MiB com Blob/File no browser. Manual revisado/capturado com dados sintéticos. Sonar e terminal permanecem pendentes sob consolidação do orquestrador; nenhuma edição de workbook ou sincronização canônica nesta atualização.

Revalidação focal posterior: zoom nativoChromium200% comprovado por API/getZoom e métricasviewport/DPR, contraste16,296:1 do blocoDiff nos dois temas; detalhes/limites em implementation.md. Essa pendência específica foi resolvida, sem dispensar leitor de tela/homologação.

### 2026-12-04T19:56:40-03:00 — Gate TLS e certificação PTY

TLS focal equivalente3/3PASS716requests não reproduziu EOF, com causa não confirmada; preservada falha do gate integral. PTY real top+htop PASS com160migrações MySQL,SSH direto,identidadeDB/JWT sintética e cleanup completo (`.tmp/NA0222pty-validation/summary.json`, relativo ao canônico; manifesto2497b0c410c9a5b0d59cdc552869e7794fea2599c976d299316c1c5475c9eb60). Não abrange login/MFA. Sonar DIAGNÓSTICO separado em execução com LCOV real parcial,approval=false; sem retry integral por busca de verde. P2 pausedlabel separado permanece pendente após diagnóstico. Somente este plano e implementation.md sincronizados com canônico, preservando diário do principal.

## Próximos passos após a pausa para RADIUS

1. Medir separadamente leitura SFTP, consultas de estado e autorização.
2. Aplicar otimização pequena preservando integridade, cancelamento e revogação.
3. Revalidar 32 MiB e comparar com 967155 ms do laboratório anterior; manter limite.
4. Homologar envio, pausa/retomada, cancelamento, conflitos, fila e relatório.
5. Consolidar manual, documentação e roadmap com evidências do candidato.
6. No fechamento da versão, resolver pendências acumuladas (incluindo TLS) e executar
   validate:sonar integral. Sonar adiado não significa aprovado.

NA-0222 preservada em LOCAL_WIP, sem commit/publicação. P2 Pausado reconferido e
76 testes focais PASS na retomada. Próxima frente: NA-0223, login via servidor RADIUS.
