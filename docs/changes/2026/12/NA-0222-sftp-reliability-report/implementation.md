# NA-0222 — Registro da implementação

## Resumo atual — integração autorizada, gates pendentes

Atualização 2026-12-17T09:22:28-03:00: candidato commitado `08e08585901d0741d2b80cb93cb3bdc70ae1c345`, sobre o merge RADIUS `fc86acad2bd53b14e87c86d16e85394525693909`, permanece reprovado: CI dependências detectou Vite CRITICAL (GHSA-p4f5-76q4-ffq7/CVE-2026-140097; produção zero, desenvolvimento um); PTY08 falhou no setup apk/htop antes dos testes, com cleanup confirmado, sem aprovação de PTY/terminal/SFTP web nesse ensaio. Falhas preservadas.

Correção necessária autorizada e aplicada somente em `apps/frontend/package.json` e `package-lock.json`: Vite frontend7.3.7→7.3.8 e transitivo do Vitest8.3.4→8.3.7; Rolldown/bindings1.2.13→1.2.18, PostCSS8.5.29→8.5.32 e @oxc-project/types0.153.0→0.156.0, mínimos exigidos. Sem novos overrides/pacotes, sem force ou redução de gates. No snapshot exato de08: npm ci, build shared, typecheck+build frontend e98 testes/10 arquivos SFTP PASS; auditorias completa/produção zero. No WT corrigido: npm ci Node24.22.1/npm11.19.1 e ambas auditorias PASS, hashes dos dois arquivos preservados;13 fontes chunks e202 revisões Sonar válidas, manual:check-reviewed PASS5/5 e91 achados Gitleaks históricos ainda vinculados à baseline97. Evidências privadas `.tmp/NA0222-integration-evidence/ci-dependencies-08e/`. Novo commit/gates próprios, PTY real e release assinada permanecem pendentes; dependências alteradas invalidam o fingerprint anterior dos agentes. Agente2.1.2 mantido; nenhum artefato assinado novo foi produzido nesta correção.

Usuário autorizou integrar SFTP após RADIUS, com ajustes e homologação funcional
posteriores. Candidato consolidado para testes, em `.tmp/NA-0222-integration`,
branch `feature/NA-0222-20261216-sftp-integration`, base de integração RADIUS
`fc86acad2bd53b14e87c86d16e85394525693909` (RADIUS integrado em origin/master). Os testes abaixo pertencem às fontes locais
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

## Pedido e objetivo

O usuário autorizou A–D: confiabilidade SFTP, relatório/UX/Detalhes, fila com seleção múltipla e cancelamento/repetição, streaming e retomada com limites seguros. Inicialmente confirmou iniciar após integrar e sincronizar a NA-0221. Em decisão posterior, escolheu receber um resumo curto após essa integração para iniciar a implementação em nova conversa, reduzindo contexto e consumo. A implementação foi retomada nesta thread após nova confirmação do usuário; o handoff anterior permanece apenas como histórico.

O defeito posterior de download via agente foi tratado como correção necessária **da NA-0221**. Não faz parte de um incremento P da NA-0222 e não deve ser implementado ou validado novamente como entrega nova desta frente.

## Implementação

Atualização 2026-12-16T08:55:27-03:00: usuário autorizou integrar SFTP após RADIUS, aceitando ajustes e homologação posteriores. Candidato LOCAL_WIP em `.tmp/NA-0222-integration`, branch `feature/NA-0222-20261216-sftp-integration`, base RADIUS `5408610d957d8848021b5aff091820070e9ac286`; original `.tmp/NA-0222` preservado. Integração autorizada não transforma gates pendentes/falhos em aprovação. Desempenho de 32 MiB e homologação seguem pendentes; limite inalterado. Registros anteriores de falta de autorização e base/branch são históricos. Sem commit/push nesta preparação. Patch/inventário SHA256 de 45 novos arquivos em `.tmp/NA0222-integration-evidence`; conflitos somente em índice (união de entradas) e metadata do catálogo (revisão conjunta). Validação focal concluída: typecheck/lint PASS e 472 testes PASS, 31 opt-in SKIP; gates finais pendentes. Sonar RADIUS não cobre SFTP.

**Cadência atual — 2026-12-14:** por decisão do usuário, Sonar pausado durante o
desenvolvimento e validação integral adiada para o fechamento de versão. Esta orientação
substitui a de 2026-12-10. Registrar alterações, achados e evidências acumuladas nesta
frente, mantendo testes focais e obrigatórios. A menção abaixo ao diagnóstico em execução
é histórica; a consulta local desta retomada não encontrou scanner/validate:sonar ativo.
O servidor SonarQube permanece disponível. Falhas anteriores não foram aprovadas.

**Resumo histórico da implementação original: LOCAL_WIP, A–D no worktree original.** Base `888474f73ca0e9010fd7697834d71caef47f6ff9`, branch `feature/NA-0222-20261204-sftp-reliability-report`, worktree `.tmp/NA-0222`. A: provedor REST multigateway/agente, estado/eventos/quotas transacionais e publicação sem sobrescrita. B: relatório com tenant histórico, cursor assinado, projeção/ACL e Detalhes. C: fila até oito, pausa/cancelamento por item, conflito sem bloquear os demais e reseleção. D: chunks de 1 MiB com prefixo confirmado, replay conservador e retomada autorizada; **limite de 32 MiB mantido**. Relay publica pelo contrato durável, mas ainda acumula arquivo de até 32 MiB no browser e não oferece retomada.

Laboratórios próprios e revisão visual/editorial têm evidência abaixo; são validações locais com hashes de fontes, não aprovação integral. D em 32 MiB levou **967155 ms (cerca de 16 min 7 s)**: releitura integral do prefixo a cada chunk tem custo O(n²), último chunk 54000 ms. Não aumentar limite nem apresentar essa medida como capacidade de produção. Gate integral Sonar permanece FAIL/interrompido por EOF TLS; reprodução focal PASS não confirma causa nem substitui o gate. Terminal-experience e PTY real passaram no escopo abaixo. Diagnóstico Sonar anterior é histórico e não aprova o candidato. P2 do rótulo paused corrigido e revalidado focalmente; gates finais e homologação continuam pendentes, com Sonar adiado ao fechamento da versão. Sem commit/publicação.

Owner não designado. [plan.md](plan.md) contém A–D e gates; [design.md](design.md) incorpora as condições do parecer [GO_WITH_RISKS](design-review.md); [ux-review.md](ux-review.md) preserva a revisão visual sintética e seus limites.

Decisões incorporadas:

- Um estado autoritativo; fase/resultado/publicação derivados quando possível, com integridade e limpeza separadas apenas quando necessário.
- Evento de transferência tipado, com tenant imutável e indexado, ligado ao transferId; não inferir tenant histórico a partir do usuário atual.
- Admissão e quotas transacionais de operações/bytes desde A, incluindo recursos remotos pendentes.
- Nenhum takeover apenas por lease/TTL; escritor anterior precisa estar comprovadamente encerrado.
- Limite de 32 MiB mantido até validar D; sem fallback de publicação que sobrescreve, autoria por hash ou cleanup de propriedade incerta.

A correção herdada usa a SSH da sessão, canal SFTP dedicado, chunks de 64 KiB, máximo de 32 MiB e ausência de fallback REST. Seu contrato real e suas evidências ficam na [NA-0221](../NA-0221-sftp-transfers/download-design.md). O download REST sem sessão continua com contrato próprio; não afirmar um limite universal de 32 MiB.

Entrega NA-0222: LOCAL_WIP de código/documentação; COMMITTED, PUSHED, PR_OPEN, MERGED e MASTER_SYNCED não iniciados. Migrações executadas somente em bancos descartáveis próprios; nenhum banco existente ou produção alterado.

## Validação

Resultados abaixo são **Ran**, com fontes/hashes e ambiente nos artefatos privados canônicos; mudanças posteriores exigem avaliação de frescor. Base/head ainda `888474f73…`, alterações não commitadas. Nenhuma suite da NA-0221 é atribuída à NA-0222.

| Escopo | Resultado observado | Evidência privada em `.tmp/` |
| --- | --- | --- |
| Baseline própria | 3 suítes, 71 testes PASS | contrato `provider-contract.md` |
| Agente/provedor | 13 casos + 4 complementos PASS; fontes estáveis e cleanup próprio | `NA0222agent-validation/{result,followup-result}.json` |
| A repository MySQL real | 16/16 PASS: concorrência/idempotência/última vaga, quotas ator/tenant/bytes/size0, slots/CAS, rollback evento+estado+quota, escopo/vínculo, release único, unknown conserva reserva | `NA0222database-validation/result.json` |
| A motor/integrado | Motor controlado 20/20 informado pelo orquestrador; integração MySQL/OpenSSH 12/12 conferida, incluindo vazio/32 MiB, conflitos, ACK perdido e falha DB injetada | `NA0222transfer-validation/result.json`; relatório do motor sob orquestrador |
| B MySQL real | 9/9 PASS após correção de collation UNION; tenant histórico com ator movido, exclusão legado sem tenant, filtros/cursor/ACL/detalhes | `NA0222B-database-validation/result.json` |
| B/C browser | 12 casos PASS, zero pageerror, temas/1440/768/390, teclado, erro/vazio, diff tardio, fila8/limite+1, pausa/cancel/conflito, reseleção e hostcontext; modais/calendário corrigidos e revalidados focalmente | `NA0222BC-visual/{report,extra-report,final-visual-report}.json` |
| D MySQL/OpenSSH/HTTP real | 10/10 PASS: vazio/replay/disputa/prefixo adulterado/sufixo não registrado/limites/ACK perdido/32chunks | `NA0222chunks-validation/summary.json` |
| Proxy | 8/8 PASS, cinco configurações Nginx e fluxo real pequeno; não prova 32 MiB pelo proxy | `NA0222proxy-validation/result.json` |
| Manual | `manual:capture` PASS: cinco capítulos, versão `NA-0222-review`, 60 estados sharing, dois ciclos tenant sem reconexão; `test:manual` 3 Node + 18 Vitest PASS | `NA0222BC-visual/{manual-review.json,manual-capture.log,manual-tests.log}` |
| Gate integral interrompido | FAIL: Vitest5303 PASS/205 pendentes, Node1215 PASS/1 FAIL/12 SKIP; TLS AAA recovery EOFError. Cobertura/browser/scanner integral não concluídos | `.tmp/NA-0222/coverage/tls-lab.json` e `.tmp/NA-0222/.tmp/sonar-interruption.json` relativos ao canônico |
| TLS focal equivalente | 3/3 PASS,716requests, NodeV8/nativeTS/Python,191359ms,cleanuptrue. EOF não reproduzido; causa não confirmada e gate integral continua FAIL | `NA0222tls-focal/{diagnosis,tls-lab}.json` |
| Terminal/PTY real | Terminal-experience PASS informado pelo principal; PTY top+htop PASS,160migrações MySQL,cleanup completo. SSH direto, usuárioDB/JWT sintéticos; não login/MFA | `NA0222pty-validation/summary.json` e `NA0222sftp-web-validation/summary.json` |

**Limites reais:** identidade/ACL controladas nos labs; UI com API sintética, sem homologação de produção. B não executou autenticação HTTP completa; cursor por watermark temporal não é snapshot MVCC contra inserção retroativa. Repository testou reconexão do cliente, não crash MySQL. Tetos de bytes coincidem com tetos de operações quando cada arquivo usa tamanho máximo. Browser testou troca de host, não troca real de tenant autenticado; zoom CSS 2× anterior era aproximação; rodada focal posterior comprovou zoom nativo 200% e calculou contraste do bloco Diff nos dois temas (registro abaixo). Leitor de tela e contraste integral da interface não executados. Captura `sftp.png` mostra file browser; fila/auditoria têm capturas privadas adicionais. Recursos próprios removidos, Vite/browser encerrados.

**D/memória/performance:** caso máximo 967155 ms, primeiro chunk 3094 ms, último/máximo 54000 ms; RSS inicial/pico/final 260763648/261025792/255713280 bytes, external pico 42519527, ArrayBuffers pico 24946127. São amostras daquele laboratório, não orçamento garantido nem capacidade aprovada. Prefixo O(n²) é limitação aberta; manter 32 MiB e informar demora na retomada.

**Gates históricos da implementação original:** `validate:sonar` integral FAIL/interrompido; não houve repetição integral para obter verde. A análise Sonar separada em execução usa somente LCOV Vitest real parcial normalizado pelo padrão, é DIAGNÓSTICO e mantém approval=false independentemente do quality gate. TLS focal PASS não anula falha original. Terminal-experience/PTY passaram dentro do escopo registrado. Revisão P2 do rótulo paused resolvida no código existente e reconferida em 2026-12-14; candidato/frescor, revisão integral e homologação permanecem abertos. Não marcar frente pronta por resultados focais.
## Recuperação

Somente plan.md e implementation.md desta consolidação foram sincronizados com a pasta canônica por autorização do orquestrador; código e demais documentos permanecem sob sua consolidação separada. Base integrada `888474f73ca0e9010fd7697834d71caef47f6ff9`; referência inicial100c950 é histórica. Código/migrações aditivas existem em LOCAL_WIP; nenhum banco existente foi migrado.

Depois da implementação: suspender admissão, drenar/reconciliar operações e preservar schema aditivo, eventos e tombstones. Não excluir destino publicado ou temporário incerto. Cancelamento/expiração não libera reserva de bytes remotos sem resolução definida; cleanup após revogação exige acesso autorizado, sem prazo de remoção garantido.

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

## Pendências

1. Consolidar candidato/frescor e decidir próximo passo do gate integral FAIL após diagnóstico estático separado; não confundir TLS focal ou quality gate diagnóstico com aprovação. Terminal/PTY já têm PASS no escopo informado. P2 paused resolvido focalmente; retomar medição de performance preservando integridade. Qualquer mudança exige avaliação de revalidação; Sonar somente no fechamento da versão.
2. Revisar performance O(n²) de D antes de qualquer aumento além de 32 MiB; não confundir implementação da retomada com validação de escala.
3. Completar revisão integral, acessibilidade assistiva e homologação; fixtures sintéticas não substituem ambiente autorizado real.
4. Orquestrador consolidará roadmap META-057 em escrita única e sincronizará apenas documentos desta frente com o canônico. Esta revisão não editou workbook; sincronizou somente plan.md e implementation.md conforme autorização posterior.
5. Registrar SHA final/checks/PR quando existirem; nenhuma autorização de commit/publicação inferida.

## Diário de interações

### 2026-12-17T09:09:33-03:00 — Base RADIUS integrada e candidato consolidado

Alinhado ao merge `fc86acad2bd53b14e87c86d16e85394525693909` com árvore idêntica ao pai preparado. Stash af929676f5be5207bc178b573e28167811489cd7 retido;77 caminhos de escopo preparados,13 hashes chunks preservados. Commit autorizado para executar gates próprios; não representa aprovação de CI/Sonar, homologação ou deploy.

### 2026-12-16T14:28:36-03:00 — Alinhamento provisório ao RADIUSBCC

Fast-forward58fb→bcc69434013bdb573947c577a1c7fd24ae1edcbe e stashapply sem conflitos; stash1da45ddfa03aa504b626c04be1bd153c3d65335f retido junto aos anteriores.75 caminhos incluindo workbook scoped preservados byte a byte antes da atualização documental. Original SFTP intacto; pai mudou somente orquestração de CI/teste e documentos RADIUS, herdados sem delta SFTP. Plano/registro e pacote preparados para merge futuro com árvore idêntica ao paiBCC. Nenhum teste, Docker, commit/push ou escrita na planilha canônica; gate/Sonar próprio SFTP permanece pendente e ensaios históricos não são atribuídos ao SHA limpo. Preflight e provas em `.tmp/NA0222-integration-evidence/alignment-bcc/`.

### 2026-12-16T13:57:38-03:00 — Pacote de commit preparado, aguardando merge RADIUS

Escopo exato75 caminhos em final-package/scope-paths.txt; index vazio, sem stage/commit. Documentos RADIUS e de outras frentes são herdados, sem delta local. Workbook privado revisado aplicado somente ao worktree após conferir hash do parent587ef8… e candidatof7a588…bf711; apenas META-057/revisão72,59 IDs, Original2027/styles preservados conforme prova anterior. Planilha canônica não escrita. Preflight13 hashes chunks/202 revisões/manuais5capítulos/governança/diff-check PASS, sem executar testes.

Textos commit/PR e script guardado align-and-commit-after-radius-merge.py preparados em `.tmp/NA0222-integration-evidence/final-package/`, não executados. Script exige opt-in explícito, mergeSHA presente em origin/master, árvore do merge idêntica ao pai preparado, escopo/hashes exatos; retém stash e para em qualquer conflito antes de commit. Nenhum push ou runner de gates embutido. Aguardar merge RADIUS e novo SHA base; gates próprios SFTP ainda pendentes.

### 2026-12-16T12:30:30-03:00 — Alinhamento provisório ao RADIUS58fb

Fast-forward/reaplicação sem conflitos; stash70f6a002e46d3a8774d6785c8f0bb8e467dac948 retido. Patch WIP e untracked preservados byte a byte; original `.tmp/NA-0222` intacto. Preflight13 hashes chunks e202 revisões Sonar coincidentes,5 capítulos manual atuais,diff-check PASS. Evidência privada `.tmp/NA0222-integration-evidence/alignment-58fb/`. Nenhum teste/browser/Docker/gate executado; evidências históricas não reatribuídas ao novo SHA. Aguardar merge RADIUS para base canônica e commit SFTP; nenhum roadmap alterado.

### 2026-12-16T11:12:49-03:00 — Alinhamento provisório ao RADIUS6b e revisão SQ-0100

Candidato avançado por fast-forward de5408610d9 para `6b2380c38234cbf639a607a215e259ace439c718`; stash c9a9bb77877fc4b65e7eec0c9c207a13bc7872c5 retido, reaplicação sem conflitos. Seis correções RADIUS previamente transportadas passaram a ser herdadas; nenhum delta RADIUS residual necessário. Backup binário, inventário SHA256 e snapshots documentais em `.tmp/NA0222-integration-evidence/alignment-6b/`. Original `.tmp/NA-0222` não tocado. Documentos canônicos consolidados preservados.

Aplicada somente renovação individual SQ-0100: sourceSha256, range768–774 e evidence do parecer independente; ID/regra/hash/ruleSha/rationale/contagem preservados. Baseline97 Gitleaks herdada por fast-forward, sem novas exceções. Ran preflight:13/13 fontes do ensaio chunks coincidem com result/snapshot;202/202 sourceSha Sonar válidos;baseline97 Gitleaks herdada byte a byte;5 capítulos manual atuais;zero links locais ausentes/erros de governança;diff-check PASS e nenhum delta RADIUS residual. Evidência alignment-6b/preflight.json. Nenhum gate Docker/browser/cobertura/Sonar executado nesta etapa. Base é pai RADIUS ainda em PR, aguardar merge para base canônica e commit SFTP.

### 2026-12-16T09:15:03-03:00 — Ensaios integrados e revalidação manual

Seis correções RADIUS autorizadas transportadas com origem/hash/diff em .tmp/NA0222-integration-evidence/radius-followup-origin.json e radius-followup.patch: dois testes TLS, frontend package/lock e dois Dockerfiles. npm ci e Prisma generate PASS após transporte.

Ran no candidato: **160 migrações PASS** em MySQL próprio, runtimes API/gateway reais, **PTY top+htop PASS**, **terminal-experience:web PASS**, **test:sftp:web PASS** (API sintética), manual:capture/test:manual/manual:check-reviewed PASS após corrigir configuração MANUAL_EXPECTED_VERSION. Inspeção visual de cinco capturas; somente sftp.png atualizado, quatro demais preservadas. Manifesto SFTP revisto. Fontes estáveis durante laboratório; 3 containers e rede própria removidos, processos encerrados. Ensaio inicial sem grupoDocker falhou antes recursos; resolvido com grupo suplementar apenas no processo. Primeiro manual falhou por expectativa de versão default; repetição somente manual PASS. Sem mudança de produto para passar testes.

Evidências: .tmp/NA0222-integration-pty/{summary.private.json,reports/top.json,reports/htop.json,terminal-experience.json,sftp-browser.json,sources-before.json,sources-after.json,sources-stable.json,manual-recheck.json,manual-editorial.json}. Summary geral mantém false pela primeira falha manual; manual-recheck documenta resolução. Não houve reensaio performance32MiB, homologação real, Sonar ou commit. Sonar/TLS acumulado pendente. Root atualizará base RADIUS0142245 e frescor antes fechamento; nenhuma edição nas exceções Gitleaks ou documentos RADIUS.

### 2026-12-16T09:02:18-03:00 — Candidato combinado preparado, sem commit

Pedido: integrar após RADIUS preservando WIP original. Base `5408610d957d8848021b5aff091820070e9ac286`; branch `feature/NA-0222-20261216-sftp-integration`. Patch tracked e 45 arquivos untracked permitidos copiados; original conferido byte a byte (preservation.json true/true). Código combinou sem conflitos; índice e metadata do catálogo conciliados. Nenhuma alteração de código adicional, limite 32 MiB preservado.

Ran: npm ci, Prisma generate, typecheck shared/backend/frontend, ESLint focal de todos os TS/Vue alterados/novos, git diff --check e validatePlan PASS. Vitest combinado: **33 arquivos PASS, 472 testes PASS, 3 arquivos/31 testes opt-in SKIP** (SFTP real, segurança/revogação SSH real e login FreeRADIUS real). Primeira rodada teve 2 falhas de setup por ausência da pasta `.tmp` local; criada a pasta, repetição PASS sem mudar testes/código. Logs em `.tmp/NA0222-integration-evidence/{npm-ci,prisma,typecheck,lint,unit,unit-recheck}.log`; inventário e conflitos brutos no mesmo diretório. Nenhum .env/segredo copiado.

Planned: banco descartável/migrações e fluxos reais, navegador/manual, terminal/PTY, revisão independente e Sonar integral do candidato no fechamento. Sonar antigo interrompido/TLS continua pendente; aprovação RADIUS não cobre SFTP. Performance967155ms/32MiB e homologação seguem limitações aceitas para acompanhamento, não aprovação de capacidade. Roadmap e sincronização documental canônica sob orquestrador. LOCAL_WIP; COMMITTED/PUSHED/PR_OPEN/MERGED/MASTER_SYNCED não realizados nesta tarefa.

### 2026-12-14T18:14:39-03:00 — Pausa SFTP e abertura da frente RADIUS

Usuário pediu registrar a sequência SFTP e iniciar RADIUS. Sequência registrada no
plano e resumo; código preservado no worktree, sem commit/publicação. Nova frente
NA-0223 separada, vinculada à META-049; laboratório solicitado pelo usuário. Nenhum
teste de produto executado nesta transição; 76 PASS pertencem à rodada anterior.
Roadmap consolidado nesta interação; próximo passo SFTP: medição de performance.


### 2026-12-14T17:56:56-03:00 — Retomada e reconciliação das evidências

Pedido: seguir com NA-0222 mantendo Sonar adiado. Branch confirmada
feature/NA-0222-20261204-sftp-reliability-report; base permanece 888474f73.
Correção paused e revisão de 04/12 20:04 já existiam no worktree, mas faltavam no
resumo canônico; entrada recuperada sem atribuir nova implementação. Cinco hashes
em labels-paused-report.json coincidem com as fontes atuais; navegador não reexecutado.
Revisão independente somente leitura confirmou projeção/label/testes e custo quadrático.

Ran no worktree: Vitest auditoria 3 arquivos/32 testes PASS; fila, durable-upload,
motor e admissão 4 arquivos/44 testes PASS. Total 76 testes focais, sem Sonar.
Log da segunda rodada: .tmp/NA-0222/.tmp/resume-20261214-tests.log.
Aviso Vite CommonJS/ESM preservado, sem falha. Falha de montagem .aws contornada por
execução autorizada fora do sandbox sob jeferson. Primeira tentativa de escrita falhou
antes de alterar arquivos por ausência de zoneinfo; registro concluído com timezone -03:00.

Diagnóstico estático: 32 chunks de 1 MiB causam 1024 MiB de releitura pré/pós, mais
32 MiB no finish; não é nova medição de latência. Cada bloco de 64 KiB revalida estado
e autorização. Remover verificações altera garantias de integridade/revogação.
Próximo passo: medir separadamente leitura, estado e autorização antes de otimizar;
manter limite de 32 MiB e regressões de adulteração/cancelamento. TLS integral anterior,
homologação e performance seguem pendentes; Sonar somente no fechamento da versão.

Somente documentos da frente sincronizados entre worktree e canônico; código não
alterado. Sem nova captura/manual/PTY por esta reconciliação documental. Roadmap sem
mudança de escopo/estado de entrega nesta rodada; workbook preservado e pendência
anterior de consolidação META-057 mantida. Sem commit/publicação.


### 2026-12-14 — Sonar adiado para fechamento de versão (America/Sao_Paulo)

Usuário pediu pausar Sonar e seguir registrando o desenvolvimento para validar o código
no fechamento de versão. Atualizados AGENTS.md, ai/quality-context.md e plano/registro
canônicos da NA-0222. Sem mudança de código, escopo ou estado de entrega do roadmap;
planilha preservada. Verificação: leitura das regras e consulta de processos locais,
sem scanner/validate:sonar ativo identificado; serviço SonarQube não interrompido.
Testes e Sonar não executados nesta alteração documental. Falha TLS, revisão do rótulo
paused, performance de D e homologação continuam pendentes. Próximo passo: retomar
pendências funcionais com testes focais e registrar resultados; executar Sonar integral
no candidato da versão. Sem commit/publicação. Documentos canônicos são a referência
da nova decisão; cópias históricas do worktree não devem substituir esta cadência.

### 2026-12-10T20:31:26-03:00 — Exceção temporária de cadência Sonar

Usuário autorizou agrupar atividades relacionadas e adiar validate:sonar integral para o
candidato consolidado, mantendo o gate antes de considerar a frente pronta/integrar.
Vigência até revisão explícita; sem dispensa de testes focais, terminal/PTY aplicáveis,
CI ou evidências finais. AGENTS.md e ai/quality-context.md atualizados pontualmente,
preservando alterações locais anteriores. A falha TLS registrada não foi reclassificada;
Sonar continua pendente de resolução/validação integral. Alteração documental, sem mudança
de código ou de escopo/estado do roadmap; planilha não alterada. Validação: conferência
textual; testes e Sonar não executados por não haver alteração de código. Próximo passo:
aplicar a cadência na retomada, diagnosticar pendências com testes focais e validar o
candidato consolidado. Sem commit ou publicação.

### 2026-12-04T07:38:14.055229-03:00 — Escopo e revisão inicial

Usuário autorizou A–D e acrescentou relatório/UX/Detalhes. Inspeção inicial e referências Carbon/W3C geraram plano; revisão independente inicial em 07:39:39 devolveu GO_WITH_RISKS. Capacidade sem overwrite, cleanup, idempotência, histórico e testes reais foram incorporados ao desenho.

### 2026-12-04T08:08:50-03:00 — Sequência após integração

Usuário confirmou iniciar NA-0222 após integrar NA-0221. Revisão visual sintética confirmou densidade, ações repetidas, resultado ausente como falha e erro ocultando contexto; título claro e teclado Diff funcionaram. Evidência preservada em ux-review; nenhuma implementação desta frente.

### 2026-12-04T08:28:58-03:00 — Desenho e revisão independente

Desenho baseado em 100c950 e templates lifecycle organizados; revisão independente GO_WITH_RISKS registrou condições por incremento. Os pontos vinculantes são estado único, tenant histórico imutável/indexado, quotas desde A, transições versionadas e ausência de takeover por TTL. Testes/capacidade real permanecem gates de implementação.

### 2026-12-04T09:10:51-03:00 — Correção herdada e planejamento atualizado

O download via agente, inicialmente descrito como P, foi deslocado para NA-0221, implementado e validado funcionalmente. Orquestrador informa commit corretivo b8e9a656, Sonar integral em execução e integração pendente. Atualizados somente plan.md, design.md e este registro canônicos; diagnóstico histórico recebeu indicação de escopo resolvido na frente anterior.

P removido de entregas/critérios A–D; NA-0222 consumirá a correção após integração. Condições da revisão incorporadas, diário consolidado e escrita legível. Nenhum código, worktree NA-0221, workbook ou teste foi alterado/executado nesta interação. Próximo passo: aguardar gates/integração autorizada, então fixar baseline e iniciar A.

### 2026-12-04T10:01:45-03:00 — Semântica do download herdado no relatório B

Inspecionados apenas os trechos de auditoria atuais de SessionFileDownloads: payload sem schemaVersion, operationId, started/completed/failed, success e transport session-sftp; conclusão inclui size/hash, completionVerified=true e deliveryVerified=false. Design/plan agora exigem adaptador compatível: started com success=false não é falha; completed confirma leitura remota, não arquivo salvo nem publicação de upload. Detalhes preservam evidências reais, e falha posterior ao completed não é descartada.

Regra enviada a presence_validation para a matriz de B. Apenas documentos canônicos NA-0222 alterados; nenhum app, branch, teste, workbook ou arquivo da NA-0221 modificado. Integração anterior segue pendente conforme orquestrador; não houve nova consulta de CI nem baseline desta frente.

### 2026-12-04T10:12:47-03:00 — Roteiro de validação B canônico

Promovido o roteiro para [validation-plan.md](validation-plan.md), incorporando a matriz session-sftp de início, leitura versus entrega, tamanho/hash e falha posterior, com referência no plano e status PLANNED; nenhum teste, inspeção visual, aplicação, NA-0221 ou workbook alterado.

### 2026-12-04T13:15:22-03:00 — Decisão de handoff
Após auditoria de tempo/tokens, usuário escolheu nova conversa para a NA-0222. Aguardar NA-0221 MERGED+MASTER_SYNCED e preparar resumo com base real, plano/design/validação planejada, escopo A–D e lacunas conhecidas. Nenhuma branch/código/teste de aplicação NA-0222 criado. Nome/data de branch futura deve ser definido na abertura efetiva; referência anterior não é reserva de baseline nem entrega.

### 2026-12-04T15:52:54-03:00 — Handoff após integração
NA-0221 MERGED e MASTER_SYNCED pelo PR114, merge `888474f73ca0e9010fd7697834d71caef47f6ff9`; gates do candidato ad8a833d3 aprovados. Plano e handoff atualizados com a base real; META-057 incluída no roadmap em escrita consolidada com a entrega META-056. Nenhuma implementação ou teste de aplicação NA-0222; próxima ação em nova conversa, conforme decisão do usuário.

### 2026-12-04T16:49:26-03:00 — Retomada e contrato do provedor

Usuário reafirmou autorização A–D após PR114. Conferidos master e origin/master locais em 888474f73ca0e9010fd7697834d71caef47f6ff9; configuração master acompanha origin/master. Nenhum fetch foi executado. Alterações alheias preservadas; criado worktree .tmp/NA-0222, branch feature/NA-0222-20261204-sftp-reliability-report, com cópia dos documentos desta frente e dependências locais compartilhadas por symlink.

Ran: baseline focal própria, 3 suítes/71 testes aprovados (1,75 s), detalhada em provider-contract.md. Revisão independente somente leitura confirmou que REST ignora connectionMode e que AgentRegistry pertence ao gateway, separado da API. sessionId não transporta sessão. Não houve alteração de aplicação, migração, commit ou publicação.

Pergunta pendente ao usuário: limitar A–D a direto/bastion com erro explícito nos modos agente/conector/AUTO, ou incluir agente REST e revisar o transporte API/gateway. Não presumir resposta nem iniciar código dependente. Ambas alternativas e contrato comum concretos em provider-contract.md. Próximo passo: fixar cobertura e implementar provedor, depois motor A. Sonar/manual/homologação permanecem Planned. Roadmap sem alteração de cobertura/entrega nesta interação; nenhuma escrita necessária até decisão.

Sandbox falhou antes de executar comandos (bwrap ao montar .aws); criação/preparação/baseline executadas via runuser e escalação aprovada automaticamente. Não houve rejeição de aprovação. Documentos sincronizados com pasta canônica; código e testes pertencem apenas ao worktree.

### 2026-12-04 — Escolha de cobertura e implementação inicial

Usuário: pode implementar a mais segura e completa. Selecionado suporte ao agente, sem limitar a implantação a gateway único. Proxy simples rejeitado por não resolver propriedade em duas réplicas. Revisão independente delimitou transporte via Redis dedicado, HMAC com domínio específico, geração/expiração, revalidação da sessão e ACL, frames finitos, ACK sem replay, cancelamento/encerramento e quotas locais. Iniciado protótipo isolado; testes e integração ainda em execução. Nenhuma autorização de publicação inferida.


### 2026-12-04T18:09:23.970449-03:00 — Provedor, A e início B

Código apenas no worktree. Migração somente em MySQL descartável; nenhum banco de aplicação/produção alterado. Evidências privadas canônicas em `.tmp/NA0222agent-validation`, `.tmp/NA0222database-validation` e `.tmp/NA0222transfer-validation`; recursos próprios removidos. Identidade/ACL controladas nos labs, sem alegação de implantação completa. Integração A12/12 incluiu vazio/32MiB (79,321s para ready/publicação/cleanup), colisões, symlink/diretório, idempotência, cancelamento, ACK perdido e DB após ACK por injeção. Motor20/20 após correções de quiescência/liberação de reservas; backend typecheck A/B passou. Frontend typecheck apontou nomes incorretos de campos do Diff, correção em andamento. Resultado incerto mantém slots/reservas; inspeção não assume autoria por hash nem abre outro canal enquanto houver efeito incerto.

B: eventos A usam snapshot/tenant imutável; legado somente provider=sftp com tenantId inteiro registrado pelo servidor, sem backfill pelo usuário/host atual. Novo audit REST registra tenantId. Parser mantém leitura remota distinta de entrega/salvamento. View compacta/Detalhes sob demanda/nomes atuais autorizados/cursor/respostas atrasadas em implementação. Teste inicial parser falhou por caminho de importação do teste; correção aplicada, reexecução pendente. C/D sob contrato32MiB/chunks1MiB/paused só após close confirmado; sem takeover ou truncamento automático. Próximo: validar B e implementar C/D; manual, gates/Sonar e revisão final. Roadmap META-057 pendente de escrita única consolidada. Autorização NA-0221 não se estende à publicação NA-0222.

### 2026-12-04T19:07:31-03:00 — Consolidação independente A–D e manual

A–D registrados como implementados LOCAL_WIP, mantendo gates abertos. Conferidas evidências MySQL repository/B, browser B/C, manual, agente, integração A, chunks D e proxy; limites de cada ambiente explicitados. Defeitos de UNION/collation e largura dos modais foram corrigidos pelo principal e revalidados; calendário claro/escuro revalidado após color-scheme. Manual SFTP revisado após testes; capture executado com versão explícita, somente imagem SFTP promovida e quatro imagens não relacionadas restauradas byte a byte. Manifesto ampliado pelo principal e hash editorial SFTP recalculado por loadManual após evidência. Performance D32MiB967155ms/prefixoO(n²) registrada sem aumentar limite. Sem código, workbook, publicação ou sincronização canônica por este revisor. Próximo: orquestrador concluir gates/Sonar/terminal e consolidação final.

Revalidação editorial final: cinco catches da SftpAuditView inspecionados após correção de erro Blob tardio; contexto checado depois do await, sem mudança de procedimento/layout e sem alegar recaptura sobre esse último ajuste. `loadManual()` calculou hash SFTP `7b9393f00fe9a4bbba4bf4060226830fe8a7c1112e4612ccc5e0b53987b74be3`; somente SFTP recebeu reviewedAt/hash. `manual:check-reviewed` PASS5/5, log em `.tmp/NA0222BC-visual/manual-reviewed.log`. Ver registro NA-0222 em docs/OPERATIONS-manual-pilot.md. Alteração posterior de fonte mapeada invalida essa revisão até revalidação.

### 2026-12-04T19:13:30-03:00 — Roteiro e handoff históricos alinhados

validation-plan passou a identificar execução parcial real e a referenciar a matriz Ran/Planned, preservando como planejados os casos sem evidência. ux-review e handoff foram marcados como registros anteriores à implementação, sem reescrever seus achados históricos. Confirmado que labs `.tmp/NA0222…` são relativos ao workspace canônico `/home/jeferson/projects/NodeAccess-current`, não ao worktree. Somente documentos da frente alterados; nenhuma fonte mapeada do manual, workbook ou sincronização canônica. Próximo passo permanece consolidação final/gates pelo orquestrador.

### 2026-12-04T19:24:40-03:00 — Zoom nativo, contraste focal e revalidação editorial

Zoom **nativo Chromium 200%** validado nos temas claro/escuro por extensão local descartável e API `chrome.tabs.setZoom(2)`, com `chrome.tabs.getZoom() = 2`. Medidas antes→depois: janela externa1440×1000 constante; innerWidth1440→720, innerHeight913→456, devicePixelRatio1→2, CSSzoom=1 e visualViewport.scale=1. Não se usou CSSzoom nem deviceScaleFactor para produzir o zoom. Documento scrollWidth720=viewport720, sem overflow horizontal; Detalhes/Diff operáveis por teclado e modalDiff688px/x16 dentro da viewport. Capturas finais via CDP sem clip, inspecionadas; a primeira captura Playwright recortava pixels sob zoom e foi substituída por evidência íntegra.

Contraste calculado **somente do texto do bloco `pre.diff`** nos dois temas: foregroundrgb(15,23,42), backgroundrgb(241,245,249), luminância relativa sRGB, razão**16,295987899750777:1**. Supera4,5:1 para texto normal nesse par de cores; não certifica contraste de toda a interface, estados interativos ou conformidade WCAG global. Leitor de tela e homologação humana continuam pendentes.

Evidência privada canônica: `.tmp/NA0222BC-visual/native-zoom-report.json`, `native-zoom.log`, `B-native200-{light,dark}.png` e `B-native200-diff-{light,dark}.png`; fontes estáveis/zero pageerror. Perfil e extensão sintéticos exclusivos; nenhum código de aplicação alterado. Browser/Vite5193 encerrados e janela liberada ao Sonar.

Correção multipart do relay inspecionada: Content-Type multipart/form-data supera defaultJSON; cinco testes de contrato e browserrelay PASS informados pelo principal antes do avanço editorial. Sem mudança de procedimento/layout; não recapturado o manual por esse ajuste. HashSFTP final `1a9d330ae6ab2dcf709ae9b6fd54612f3e29aa6d3690e052a5098f628d87cc77`, reviewedAt `2026-12-04T22:23:45.366Z`; manual:check-reviewed PASS5/5 (`manual-reviewed-final.log`). Fingerprint candidato `f66afeee6782f38e6cf6b21ce62377bba02fbeb043e7ae299049b3fa94b305f0` informado pelo principal; esta rodada registra seus próprios hashes de fontes no relatório.

### 2026-12-04T19:25:59-03:00 — Candidato consolidado e gate integral iniciado

Base/HEAD `888474f73ca0e9010fd7697834d71caef47f6ff9`, árvore ainda não commitada. Fingerprint de1196fontes `f66afeee6782f38e6cf6b21ce62377bba02fbeb043e7ae299049b3fa94b305f0`, registrado em `.tmp/NA-0222/.tmp/candidate-final.json`. Tipos shared/backend/frontend passaram; lint explícito dos arquivos alterados teve erros corrigidos e rechecados, shared não coberto pelo ESLint atual. `git diff --check` passou. Build frontend final após correção multipart passou em43,85s; shared/backend compilaram na rodada anterior sem alteração produtiva posterior.

Regressão web encontrou serialização indevida de FormData pelo defaultJSON do cliente: header multipart explícito corrigido no relay, cinco testes focais passaram e teste browser confirmou25chamadasduráveis. Terminal-experience passou. SFTP/auditoria passaram nos componentes das rodadas anteriores; não declarar comando agregado integralmente verde, pois suas falhas iniciais estão preservadas. Evidência canônica privada `.tmp/NA0222sftp-web-validation/summary.json`.

Catálogo de segurança recebeu revisão independente e9testeseditoriais passaram. `validate:sonar` iniciado para este fingerprint após preflight de servidor/tokens separados; tooling264pass/0fail/1skip. Gate integral em andamento, sem aprovação inferida. PTY real será executado em laboratório próprio após liberar exclusividade. Cache do worktree isolado sem alterar dependências ou caches do checkout canônico. RoadmapMETA-057 aguarda escrita única consolidada ao fim dos gates. Nenhum commit/publicação.

### 2026-12-04T19:39:31-03:00 — Gate interrompido por falha TLS AAA

Vitest: 5303 testes aprovados, zero falhas, 205 pendentes/ignorados. Node: 1215 aprovados, uma falha, 12 ignorados; `tools/network-access/tls-lab.test.mjs` falhou em recovery com EOFError na requisição que deveria concluir normalmente. Prazo do soak: 200 ms, instrumentação Node/Python ativa. `coverage/tls-lab.json` confirmou cleanup próprio; máximo de authorize inclui atraso injetado e não identifica sozinho a requisição saudável.

Interrompido somente o processo desta validação e seus descendentes antes de concluir cobertura/browser/scanner; nenhuma aprovação Sonar. Evidências preservadas em `.tmp/NA-0222/coverage` e `.tmp/NA-0222/.tmp/sonar-interruption.json`. Diagnóstico/reprodução focal com a mesma instrumentação em `.tmp/NA0222tls-focal`, sem alterar limites, asserções ou fontes TLS. PTY isolado preparado e aguardando liberação. Uma aprovação focal não substituirá o gate integral.

### 2026-12-04T19:41:47-03:00 — TLS focal após gate interrompido

Gate integral anterior falhou em TLS AAA soak/recovery: HEALTHY_REQUEST/EOFError,620accepted/requests,52errors,53timeouts,pendingOperations0; cleanup verificado. Executado somente tools/network-access/tls-lab.test.mjs com NodeV8+nativeTS e Python coverage equivalentes, saída separada em `.tmp/NA0222tls-focal/`:3/3PASS,716requests, live/health/soak/watchdog,191359ms,cleanupVerifiedtrue.7arquivosV8,1prova nativeTS completa,89/102linhasPython. Relatório original preservado byte a byte; sem fonte TLS,timeout200ms,asserção ou threshold alterado e sem repetir gate integral.

Hipótese: fechamento após exceder deadline200ms sob instrumentação/DB; não confirmado por falta de correlação da requisição. Maxauthorize388,9ms inclui falha350ms injetada e não prova latência recovery. Auditoria deprocessos após início focal não encontrou Chromium/Vitest órfão; Vitealheio em/app/apps/web preservado. Um PASSisolado não prova estabilidade nem anula falha anterior. Diagnóstico `.tmp/NA0222tls-focal/diagnosis.json`. Recursos próprios removidos/executor encerrado; orquestrador decide próximo gate/PTY, sem alegação de Sonar aprovado.

### 2026-12-04T19:56:40-03:00 — Consolidação TLS/PTY e bloqueio integral

Preservado diário recente do principal e diagnóstico TLS focal:3/3PASS,716requests,EOF não reproduzido,causa não confirmada; gate integral permanece FAIL/interrompido. PTY independente conferido em `.tmp/NA0222pty-validation/summary.json`:top+htop PASS, cadeia completa de160migrações aplicada somente no MySQL descartável,cleanup de MySQL/Redis/SSH/rede e processos confirmado. Manifesto de fontes fornecido pelo validador/principal `2497b0c410c9a5b0d59cdc552869e7794fea2599c976d299316c1c5475c9eb60`. Escopo SSH direto e identidade de usuárioDB/JWT sintética; não valida login/MFA ou rota agente no PTY.

Sonar DIAGNÓSTICO separado em execução com LCOV real Vitest parcial normalizado pelo padrão e approval=false; sem repetir gate integral para buscar verde. P2 pausedlabel permanece pendente de correção/revisão depois desse diagnóstico. Atualizados somente resumo/matriz/pendências pertinentes e sincronizados plan.md/implementation.md com a pasta canônica; nenhuma aplicação, fonte manual ou workbook alterado. Próximo: principal interpretar diagnóstico, tratar P2 e decidir revalidação do candidato.

### 2026-12-04T20:04:42-03:00 — Revalidação focal pós-diagnóstico Sonar

Novo candidato B: labels host/ator associados a INPUT real por for/id; Origem associado a SELECT nativo com três opções. Browser independente3/3PASS: label.control e clique/foco, tecladoHome/ArrowDown/Tab, filtroqueryhostId10/actorId20/source=transfer, resultado Pausado separado. Mobile390 claro/escuro: altura34px,color-scheme correto,semoverflow. Zoom nativo200% novamente comprovado chrome.tabs.getZoom2,innerWidth1440→720,DPR1→2,CSSzoom1; contraste apenas do texto pre.diff16,296:1. Fontes estáveis/zero pageerror; captura mobile inspecionada, browser/Vite encerrados. Evidência canônica privada `.tmp/NA0222BC-visual/labels-paused-report.json` e screenshots `B-final-select-390-{light,dark}.png`.

Revisão de fontes de caminho preservou recusa NUL/CR/LF e separadores; trim backend por while/slice é linear e mantém validação posterior, sem mudança de procedimento manual. ApósPASS focal, somente SFTP recebeu hash editorial `4782bd8f82ba0c4bbcafd0f0f20cd2f2583d12b1200aaaab71346fba0cea486f` em `2026-12-04T23:04:42.413Z`; manual:check-reviewedPASS5/5 (`manual-reviewed-labels.log`). Captura geral manual anterior preservada; estas capturas focais documentam delta visual, sem recaptura geral ou homologação real. Nenhum app, TLS, gate integral ou workbook alterado/executado por este revisor; Sonar integral anterior permanece FAIL até gate próprio válido.

### 2026-12-16T09:50:43-03:00 — Consolidação independente das evidências de integração

Ran: conferência independente resultSha256, 13 hashes atuais de fontes e igualdade
dos mapas snapshot-before/after do ensaio chunks; 10/10 PASS, cleanup completo.
Leitura dos relatórios top/htop ok=true e manual-recheck com ambos comandos exit0.
O summary PTY geral ok=false foi preservado, pois contém a primeira falha manual.
Atualizados somente plan.md/implementation.md no candidato e canônico, preservando
diário e falhas históricas. Sem teste novo, código, roadmap ou gate nesta revisão.
Planned: consolidar base RADIUS final, reavaliar fontes e validar gate próprio;
desempenho 32 MiB sem otimização permanece limitação explícita, homologação posterior.

### 2026-12-16T10:07:46-03:00 — Roadmap e dependência de integração

META-057 consolidada uma única vez junto à META-049;59 IDs e Original2027 preservados.
Evidência .tmp/integration-roadmap-validation.json. Candidato SFTP continua LOCAL_WIP,
sem commit/merge/sincronização. RADIUS aguarda correções/gates e decisão específica
das duas triagens MySQL; não transportar código antecipadamente. Homologação pendente.

### 2026-12-16T16:35:48-03:00 — Estado de integração e roadmap consolidado

RADIUS4def: gate local e revisão independente aprovados; snapshotCI17PASS/1SKIP. Revisão dos artefatos remotos e merge bloqueados por handshakeTLS GitHub, apesar de DNS/TCP funcionais; probes IPv4/TLS1.2/DNS alternativo e Windows não recuperaram acesso, sem desativar certificados ou alterar rede. SFTP permanece LOCAL_WIP congelado em BCC; delta4def revisado, alinhamento/commit/gates próprios pendentes. Nenhum merge/sync/deploy. Backup NA-0049: primeiro ensaio FAIL, timer retomado; complemento exato aguarda autorização adicional. Roadmap atualizado uma única vez nesta interação: META-049/META-057 e Revisões;59IDs/Original2027/partes restantes preservados e ZIP validado (.tmp/integration-roadmap-merge-backup-20261216-validation.json). Próximo: autorização adicional do backup e recuperação do acesso GitHub para coleta/merge.

### 2026-12-17T08:56:36-03:00 — Alinhamento local à base RADIUS 4def

Executado alinhamento local BCC →4def autorizado em17/12, com backup binário, inventário e cópia dos novos arquivos/docs; stash `e27be073df52ac6dd45348b57ef08fb8799c22c1` retido.75 hashes WIP preservados na aplicação; original `.tmp/NA-0222` intacto. Conferidos13 hashes chunks,202 revisões Sonar,5 capítulos manual e91 ocorrências históricas Gitleaks contra baseline97; nenhum scan novo. Pacote aguarda merge RADIUS com árvore idêntica4def. Evidências `.tmp/NA0222-integration-evidence/alignment-4def/`. Sem commit/push/testes/gates/deploy; homologação humana posterior. Ensaios antigos pertencem às fontes identificadas, não ao SHA limpo da base.

Ran: `npm run quality:context` exit0 no candidato4def+WIP; informa dirty=true, Sonar unverified/evidência ausente e cobertura stale_or_missing, sem aprovação inferida. `git diff --check` exit0; links internos e10 assets dos5 capítulos presentes. Script de consolidação teve sintaxe validada e não foi executado.

### 2026-12-17T09:07:44-03:00 — Consolidação de release e revisão independente do bump

Pedido de17/12: integrar SFTP somente após seus gates, preparar release2.3.0 proposta (consulta remota do coordenador sem colisão encontrada) e realizar deploy VPS autorizado. Pré-upgrade exige backup e restauração isolada verificada; aplicar as duas migrações aditivas SFTP, conferir saúde/fluxos após deploy e preservar reversão da aplicação sem downgrade do banco. Homologação humana é distinta e permanece posterior; produção não foi validada nesta preparação. Agente2.1.2 é correção necessária para o updater reconhecer a nova entrega: somente dois campos version alterados,19 testes focais de artefatos/assinatura PASS e0SKIP reportados e log conferido; artefatos assinados antigos exigem rebuild na release, ainda não realizado. Revisão independente confirmou diferença JSON limitada a apps/agent/package.json.version e package-lock.json packages[apps/agent].version; evidência `.tmp/NA0222-integration-evidence/agent-version/independent-review.json`. Escopo preparado77 caminhos. Nenhuma escrita canônica, commit, assinatura ou gate integral nesta etapa; preflight Gitleaks final será registrado nas evidências privadas.

### 2026-12-17T09:22:28-03:00 — Falhas do candidato08 e correção focal Vite

Atualização 2026-12-17T09:22:28-03:00: candidato commitado `08e08585901d0741d2b80cb93cb3bdc70ae1c345`, sobre o merge RADIUS `fc86acad2bd53b14e87c86d16e85394525693909`, permanece reprovado: CI dependências detectou Vite CRITICAL (GHSA-p4f5-76q4-ffq7/CVE-2026-140097; produção zero, desenvolvimento um); PTY08 falhou no setup apk/htop antes dos testes, com cleanup confirmado, sem aprovação de PTY/terminal/SFTP web nesse ensaio. Falhas preservadas.

Correção necessária autorizada e aplicada somente em `apps/frontend/package.json` e `package-lock.json`: Vite frontend7.3.7→7.3.8 e transitivo do Vitest8.3.4→8.3.7; Rolldown/bindings1.2.13→1.2.18, PostCSS8.5.29→8.5.32 e @oxc-project/types0.153.0→0.156.0, mínimos exigidos. Sem novos overrides/pacotes, sem force ou redução de gates. No snapshot exato de08: npm ci, build shared, typecheck+build frontend e98 testes/10 arquivos SFTP PASS; auditorias completa/produção zero. No WT corrigido: npm ci Node24.22.1/npm11.19.1 e ambas auditorias PASS, hashes dos dois arquivos preservados;13 fontes chunks e202 revisões Sonar válidas, manual:check-reviewed PASS5/5 e91 achados Gitleaks históricos ainda vinculados à baseline97. Evidências privadas `.tmp/NA0222-integration-evidence/ci-dependencies-08e/`. Novo commit/gates próprios, PTY real e release assinada permanecem pendentes; dependências alteradas invalidam o fingerprint anterior dos agentes. Agente2.1.2 mantido; nenhum artefato assinado novo foi produzido nesta correção.

Ran: aplicação conferida pelos SHA256 revisados; reinstalação/auditorias no WT sem alterar fontes SFTP, migrações, baseline ou RADIUS. Build e98 testes pertencem ao snapshot corrigido, não a um gate integral no WT. Manual verificado sem recaptura. Planned: revisão/commit corretivo pelo coordenador, laboratório PTY com htop preparado isoladamente e novos gates próprios; nenhum commit/push/deploy nesta etapa.
