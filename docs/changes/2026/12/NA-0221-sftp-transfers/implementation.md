# NA-0221 — Registro da implementação

## Resumo e estado
COMMITTED local. Gate integral aprovado no SHA ff380134095a72ef562a098c4ac2843a27b1d6f6; testes, cobertura, Sonar e reconciliação PASS. Integração/publicação e homologação humana pendentes.
Base: 311407961f2c67e0708e643b895e9fa091c5e696 (origin/master atualizado por fetch).
Branch: feature/NA-0221-sftp-transfers. Worktree: .tmp/NA-0221; preserva documentos canônicos e NA-0220 não commitada.
Fingerprint final analisado: 163e1b944fc2ccbbd650c1cc41399ee45128cedd97948097f765a39760d1a8a1.

## Pedido e objetivo
Usuário pediu revisão de downloads, arrastar/soltar e copiar/colar nos dois sentidos, Enviar para outro host/pasta e levantamento de melhorias. Confirmou download como alternativa para limitações de arraste/clipboard nativos. Sem solicitação de publicação.
Reusar fluxo existente e separar cópia via sessão (2 MiB) do novo envio pelo navegador (32 MiB), com credenciais cadastradas no Host. Não prometer clipboard de arquivo universal fora do navegador.

## Implementação
- FileManager: colar arquivos locais no painel ativo, copy/paste interno, drag com token opaco, drop sobre pasta, Enviar para e ajuda contextual. Atalhos restritos ao painel; editor/campos/terminal não interceptados. Batches e downloads não avançam/salvam após mudança de usuário/tenant.
- SftpTransferModal + sftp-transfer/sftp-clipboard: host permitido, pasta navegável, conferência sem escrita, confirmação, fases de download/upload, contexto capturado, validação repetida antes da transferência.
- REST: bounded download opcional de 32 MiB, limite multipart SFTP explícito de 32 MiB e criação exclusiva wx/0600 para novos envios. Pré-lstat retorna conflito conhecido; wx protege disputa mesmo após preflight. Endpoint legado continua aceitando o comportamento anterior quando exclusive não é solicitado.
- Downloads: Content-Disposition com fallback seguro/filename* para Unicode e caracteres especiais; nomes ASCII seguros preservados. Blob URL revogada após tempo para o navegador consumir o download.
- PT/EN, testes unitários/reais e harness de navegador com comparação de bytes. Novo cenário obrigatório sftp-transfers no coletor, com prova fresca, captureRunId e 18 verificações obrigatórias.
- Manual atualizado com capturas revisadas; somente capítulo SFTP teve hash/data avançados. Security Center connections revalidado independentemente por alteração em SftpService; claims/estado/testsExecuted:false preservados. Renovação individual de SQ-0100 documentada em review-renewal.md; demais entradas preservadas.
- Roadmap META-056, linha 57; Revisões linha 59. Uma escrita consolidada, células prévias e outras partes/Original2027 preservadas e verificadas. Propostas em improvements.md.

## Validação
- Baseline: 115 PASS/25 SKIP; segurança loopback 19 PASS; navegador SFTP existente PASS.
- Pós-mudança unitários direcionados: 92 PASS na rodada final.
- Tipos backend/frontend:PASS. Lint das fontes e harnesses:PASS nos escopos registrados. git diff --check:PASS.
- Build frontend:PASS após revisão editorial independente; recompilação final com manual revisado também PASS. Aviso de chunk vendor-ui acima de 950 kB preservado.
- test:sftp:web agregado e helper específico:PASS. Downloads binários/vazios/Unicode, falha sem arquivo, colar/drop local, copy/paste e drop em pasta, relay com bytes, conflito/permissão,390px e troca de tenant antes do upload.
- Real: 10 testes de API PASS na última rodada integral; browser dessa rodada falhou porque Vite encerrou com 143. Reexecução somente browser: 1 PASS/10 SKIP. Evidências separadas, não afirmar rodada única integral verde. Dois OpenSSH descartáveis; pins reais, Fastify→ssh2, sessão/JWT/ACL/auditoria fixtures. Contêineres/credencial temporária removidos.
- test:terminal-experience:web:PASS. Não houve mudança de resize, WebSocket ou transporte do terminal; PTY adicional não aplicável a esta frente.
- test:manual:3 Node +18 Vitest PASS; manual:capture dev:PASS, cinco capturas revisadas; manual:check-reviewed:todos os 5 atuais. Screenshot adicional do destino conferido incluído.
- Coletor/diagnóstico: 76 PASS, incluindo falha/timeout do cenário novo e provas ausentes, malformadas, antigas ou parciais. Revisão independente do coletor PASS.
- validate:environment:PASS. Última rodada integral: 5.136 Vitest PASS/0 FAIL/205 pendentes; Node 1.158 PASS/1 FAIL/12 SKIP; 18/18 browser PASS. Repetição TLS isolada:3 PASS/0 FAIL. Vault frontend corrigido:3 PASS dentro da rodada integral. Cobertura local83,2714% PASS; servidor Sonar GateOK, zero novos achados/hotspots. validate:sonar permanece FAIL pelos motivos do resumo.

## Recuperação
Implantação deve atualizar backend antes ou junto do frontend: bounded/exclusive dependem da API nova. O preview de interface ligado à API antiga não demonstra a proteção completa; a validação utilizou fontes novas no laboratório isolado.
Sem migração. Reverter apenas arquivos desta frente; preservar worktree até integração/abandono autorizado. Código/manuais do produto ficam no worktree; documentos da frente e roadmap sincronizados canonicamente.
Transferência depende da janela e pode deixar parcial após interrupção; sem rollback de upload iniciado. Pré-teste valida leitura/nome, não garante escrita futura. Não há diretórios recursivos, streaming/retomada ou fila durável. Download normal mantém buffering existente; não houve ensaio de carga com 300 usuários.
Clipboard/drag foram simulados em Chromium; saída para Explorer/Finder usa Baixar. Clipboard interno não atravessa pop-outs. Não acessada VPS.

## Pendências
Próximo passo: obter autorização explícita para commit local da NA-0221, revisar o conteúdo e executar novamente o gate completo no SHA resultante e checkout limpo. A repetição TLS isolada não substitui a rodada integral falha. Homologação/publicação/integração não estão autorizadas. Estados: LOCAL_WIP active; COMMITTED/PUSHED/MERGED/MASTER_SYNCED pending; PR_OPEN manual. Código não está visível no checkout master canônico. NA-0220 permanece separada e pendente de seu gate, conforme seu próprio registro.
Tentativas iniciais foram descartadas por mudança de fingerprint (revisão editorial e integração de cobertura). SIGTERM deixou coletores síncronos ativos; árvores pertencentes à tarefa foram encerradas por completo antes da rodada limpa, sem reaproveitar resultados. Logs privados .tmp/NA-0221-sonar-* preservam motivo; nunca contam como aprovação.
Um comando longo de typecheck terminou143 sem causa identificada; repetição supervisionada passou. Queda independente do Vite no ensaio real está documentada.

## Diário de interações
### 2026-12-04T04:54:47.905050-03:00 — Implementação e validação funcional
Escopo confirmado com alternativa download. Criada frente isolada, implementados fluxos e proteção de conflito, testes/simulações/laboratório executados. Manual, revisão Security Center e roadmap atualizados após evidências. Validador independente confirmou funcionalidade e coleta; Sonar segue em rodada limpa. Nenhum commit/publicação.


### 2026-12-04T05:23:01.171518-03:00 — Correções após gate
Análise integral encerrada FAIL, com2 testes falhos, browser SFTP incompleto e6 achados novos. Corrigidos mock lstat, socket Chromium do harness Vault e os achados locais; nenhuma baseline reduzida. Reforçados clipboard sem arquivo, download após troca de tenant e sincronização do menu no harness.92 unitários e76 testes de coleta PASS; agregado e isolado browser PASS. Vault opt-in:3 PASS (180,61s), tipos frontend PASS; reanálise integral iniciada. Fingerprint corrigido:2fd86e93549806a029ff5cd8f551396574459cef5bdbf516c52532900dcb0711. Reanálise integral necessária; documentação Sonar por achado registrada.

### 2026-12-04T05:56:23.548798-03:00 — Correção de coleta após segunda análise
Todos os testes integrais passaram (5133Vitest,1156Node,18browser), mas cobertura local56,79% reprovou. Prova controlada encontrou descarte de contexto na captura CDP entre navegações; flush/restart retém cobertura executada e diagnóstico81,89% com mesmo denominador. Guard/regressões adicionados ao harness. Seis achados anteriores removidos; novoS5443 do diretório temporário corrigido usando .tmp canônico derivado de Git. SQ-0100 renovada individualmente após revisão/identidade/regra confirmadas;200 entradas preservadas. Três testes novos de compatibilidade controller PASS. Nova análise integral em execução; sem aprovação de gate/commit/publicação.

### 2026-12-04T06:30:44.782490-03:00 — Fontes finais e limite de encerramento
Análise0283b816-73ef-4a32-b1bc-2fe07269df4d concluiu Quality GateOK, cobertura local83,2714%, zero novos achados e zero hotspots. Todos18browser e5136Vitest passaram. Node:1158PASS/1FAIL(TLS recovery EOFError)/12SKIP; ausência de provaPython foi consequência do encerramento do laboratório. Repetição isolada posterior manteve limites e passou3testes; não prova a causa da falha nem torna o integral aprovado. Reconcile local confirmou REVIEW_CHECKOUT_CHANGED, após renovação individual validada. DiffcheckPASS; estados consultados sem publicação. Solicitação pendente de autorização para commit local e nova validação integral no commit, exigida pelo lifecycle. Roadmap preservado, sem segunda escrita.

### 2026-12-04T06:57:42.953165-03:00 — Commit local autorizado
Usuário autorizou expressamente o commit local da NA-0221 e a repetição integral em checkout limpo. Escopo: código, testes, manual, revisão individual e documentos desta frente. A planilha sincronizada preserva a edição anterior META-042 da NA-0220, conforme regra de planejamento; não representa integração do código NA-0220. Nenhum push/PR/merge/deploy autorizado. Resultado do SHA será registrado em evidência externa ao checkout analisado e no registro canônico, para manter o checkout limpo durante o gate.

### 2026-12-04T07:28:32.629657-03:00 — Commit local e gate integral aprovados
Usuário autorizou commit local. Criado ff380134095a72ef562a098c4ac2843a27b1d6f6 na branch feature/NA-0221-sftp-transfers; checkout limpo. validate:sonar PASS/exit0, análise 700efdb6-253f-473d-b83c-6020b73342dc, sem falhas/avisos/achados novos/hotspots. Vitest5136 PASS/0 FAIL/205 condicionais; Node1159 PASS/0 FAIL/12 SKIP, incluindo laboratório TLS e prova Python; Chromium18/18 PASS. Cobertura local83,2714%. Revisões verificadas:201 unchanged, nenhuma transição proposta/aplicada. Evidência privada: .tmp/NA-0221/.sonar-reports/validation-1796378336926-6026631a-fbdd-46aa-bff4-b1e1a4be997c/validation.json.
Estados: LOCAL_WIP clear; COMMITTED complete; PUSHED/MERGED/MASTER_SYNCED pending; PR_OPEN manual. Código continua apenas no worktree, não no master canônico. Nenhum push/PR/merge/deploy realizado ou autorizado. Roadmap META-056 continua corretamente como validação local/integração pendente; sem mudança de escopo ou nova escrita necessária. Registro pós-gate somente na documentação canônica e evidência externa ao checkout, para preservar o SHA validado; não afirmar que este adendo integra o commit. A revisão automática recusou staging amplo; staging por lista exata dos43 arquivos foi aprovado e executado, sem bloqueio remanescente. Próximo passo de entrega é integração/publicação, mediante autorização própria; NA-0220 permanece separada.

### 2026-12-04T07:38:53.740544-03:00 — Homologação humana e preparação da entrega
Usuário confirmou expressamente ter testado e homologar os fluxosSFTP. Fetch origin confirmou base master311407961f2c67e0708e643b895e9fa091c5e696, branch0behind/1ahead e checkout limpo. ConsultaGitHub não encontrouPR. Preparado corpo em .tmp/NA-0221-pr-body.md. Tentativa de push recusada pela revisão automática: exige autorização explícita de publicação, entendendo a anterior como commitlocal/homologação. Nenhuma publicação ocorreu; perguntaassíncrona específica sobrepush/PR/merge enviada e ainda pendente. Não repetir tentativa até autorização. Melhoriasposteriores e revisão do relatório registradas na NA-0222, sem alterar fonte ou SHAvalidado.

### 2026-12-04T07:41:14-03:00 — Publicação e correção de governança
Push/PR/merge após gates autorizados explicitamente. PR113 aberto no SHAff3801340. Check de governança rejeitou branch sem data; criada feature/NA-0221-20261204-sftp-transfers preservando a anterior. Plano e registro adaptados às seções exigidas, sem alteração do código. Ran: validate:sonar PASS no SHAanterior; Planned: repetir gate completo no novo SHA documental e CI remoto. Manual: homologação humana confirmada. PRsubstituto será vinculado ao anterior; não fazer merge com checks pendentes.

### 2026-12-04T07:49:29-03:00 — Correções dos checks remotos
PR114 aberto na branch corrigida; PR113 fechado com autorização explícita, histórico/branch preservados. CI encontrou require-await em mocks/rotas e any no teste; removido async semawait preservando Promise<void>, mocks usamPromise.resolve e header tipadounknown. Schemas/handlers/guards sem mudança. Ran:54tests controller/reviewPASS, lintchanged completoPASS, manual5capítuloscurrentPASS. Revalidação editorial SFTP sem mudança de procedimento/capturas. Revisão independente renovou somente2 fixtures de placeholdersPEM das traduções, mesmas linhas da base;47demais entradas preservadas. Ran:security:scan PASS,43ocorrênciasrevisadas, Semgrepzero. CSP remoto falhou MONACO_LOAD_FAILED/request-failed(monaco,OTHER); não há causa de produto comprovada echeck continua obrigatório. Nova rodada local foi interrompida por fontes corrigidas, nunca conta comoaprovação. Planned: novo commit de correção, gate completo no SHA e checksremotos; sem merge atéaprovação.
