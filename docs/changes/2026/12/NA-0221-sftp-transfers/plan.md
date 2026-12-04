---
change_id: NA-0221
title: Transferências SFTP por arraste, clipboard e Enviar para
type: feature
status: in-development
created_at: 2026-12-04T04:21:49.429145-03:00
base_branch: master
base_sha: 311407961f2c67e0708e643b895e9fa091c5e696
branch: feature/NA-0221-20261204-sftp-transfers
owner: Não designado
planner: Codex
risk: medium
issue: null
---

# NA-0221 — Transferências SFTP

## Aprovação
Usuário pediu downloads revisados, arrastar/soltar e copiar/colar nos dois sentidos, Enviar para outro servidor/pasta e levantamento de melhorias. Confirmou alternativa de download para limitações do navegador. GO_WITH_RISKS: reusar APIs/permissões; não prometer clipboard de arquivos universal no sistema. Sem autorização de commit/publicação.

## Contexto e situação anterior
FileManager já recebe arquivos locais por drop; download usa Blob HTTP; Copiar para outro host usa sessões próprias no gateway, limite de2MiB, caminho digitado e criação exclusiva. Harness SFTP simula download mas não compara arquivo salvo. NA-0220 preservada com gate integral falho.

## Critérios de aceitação
- [x] Download pelo navegador: nomes Unicode/espaços, bytes binários/vazios, falha sem falso sucesso.
- [x] Colar arquivos locais no painel ativo e preservar drop/upload; não interceptar terminal/editor/campos.
- [x] Copiar arquivo remoto e colar/arrastar para outro painel/pasta com contexto e confirmação; não interpretar texto arbitrário como autorização.
- [x] Alternativa explícita de download para arraste externo; nunca expor token em drag.
- [x] Enviar para: selecionar host permitido/pasta, conferir origem/destino e testar acesso antes; conflitos sem sobrescrita silenciosa.
- [x] Progresso, erro e conclusão claros; mudança de host/tenant não redireciona transferência.
- [x] Manual/capturas e roadmap com evidências; propostas adicionais separadas.

## Estratégia técnica
Reusar conexão existente. Respeitar limites HTTP/memória atuais; navegador pode intermediar download/upload sem salvar em Downloads. Clipboard/arraste nativo condicionado ao navegador com alternativa. Diretórios recursivos, sincronização, retomada e agendamento ficam como propostas.

## Riscos e mitigações
Destino incorreto, conflito, memória, credencial de sessão e cancelamento com resultado remoto desconhecido. Congelar contexto, validar servidor e preferir criação exclusiva. Pré-teste não garante permissões até a escrita.

## Matriz de testes e evidências
Baseline e pós: serviços/controllers/rotas SFTP e utilitários; frontend/typecheck/lint/build; test:sftp:web com bytes salvos; OpenSSH descartável com2destinos, hashes, conflitos/permissão/desconexão. Regressão terminal-experience para área útil; PTY real se transporte/resize mudar. test:manual, manual:capture, manual:check-reviewed; validate:sonar obrigatório sem dispensar falhas; validador independente.

## Baseline
Fetch confirmou SHA acima. Baseline executada antes da implementação (115 PASS/25 SKIP); resultados posteriores em test-results.md. Worktree .tmp/NA-0221 preserva NA-0220 e documentos canônicos. Sem migração prevista; reverter só arquivos da frente. Laboratório descartável, sem VPS.

## Melhorias propostas
Fila/cancelamento/repetição; conflitos com manter ambos; seleção múltipla; favoritos/recentes; busca; checksum; streaming de arquivos grandes; retomada e pastas recursivas. Avaliar dependências antes de priorizar.


## Correções necessárias após validação integral
IN_PLAN: seis achados de acessibilidade, regex/validação e organização do harness corrigidos sem exclusão de regras. Mock de SFTP atualizado para lstat, com asserções adicionais. Fallback explícito quando paste não oferece arquivos e bloqueio de download nativo após troca de contexto validados.
NECESSARY_CORRECTION: tools/vault-security/frontend-harness.mts respeita TMPDIR curto do executor para permitir seu Chromium em worktree; causa comprovada por Socket path too long. Sem alteração no produto Vault ou nos seus critérios de aprovação.
Estado de gate em docs/sonarqube/NA-0221-validation.md; nenhum commit/publicação autorizado.

## Estado após validação final local
Implementação e cenários funcionais concluídos. Cobertura local83,27% PASS; Sonar GateOK e zero novos achados. Gate integrado ainda FAIL por TLS na rodada integral (isolado posterior3PASS) e REVIEW_CHECKOUT_CHANGED. Próximo passo depende de autorização explícita para commit local e reexecução integral no SHA; sem publicação. Registro/evidências em implementation.md, test-results.md e docs/sonarqube/NA-0221-validation.md.

## Problema e objetivo
Oferecer transferência de arquivos pelo navegador com destino claro, bytes preservados e conflitos sem sobrescrita silenciosa.

## Escopo
Clipboard local/interno, arraste, download, modal de destino, API limitada e exclusiva, testes e manual. Melhorias posteriores pertencem à NA-0222.

## Rollback ou recuperação
Reverter os commits da frente por PR; não há migração. Não apagar arquivos transferidos ou worktrees sem autorização específica.

Decisão: GO_WITH_RISKS. Homologação humana confirmada pelo usuário nesta interação. Publicação/PR/merge após gates explicitamente autorizados. Correção documental de identificação e seções obrigatórias; código do produto preservado.

## Correção necessária — download pela sessão com agente (2026-12-04T08:38:23-03:00)
Classificação: NECESSARY_CORRECTION no escopo de revisão end-to-end de downloads. Usuário relatou navegação funcional com agente conectado seguida de timeout ao baixar; ponto de entrada posteriormente confirmado pelo usuário: menu lateral direito do terminal. Código da base e do head confirma navegação por sessão e download REST direto/bastion; sessionId somenteaudita. A API não possui registry do gateway. Corrigir antes do merge daNA-0221; NA-0222 continua apósintegração. Autorização: pedidooriginal de implementar/testar downloads e relato corretivo atual; não altera autorização de publicação jáconcedida.
Decisão: GO_WITH_RISKS para download iniciado com sessão selecionada pela conexãoSSH existente. Novo canalSFTP dedicado sob mesma conexão, controlesJSON start/next/cancel e64KiB por bloco com um pedidoemvoo, limite32MiB explícito, sem fallbackREST emfalha. Não alterar streambinário do terminal nem copiar credenciais entre processos. Download sem sessão preservaRESTexistente; esta correção não promete roteamentoagente de todasoperaçõesREST. Desenho em download-design.md.
Baseline: head100c950a5992c8c9be8d34fe3be75e26d86b43c7 validate:sonar localPASS,5136Vitest/1159Node/18browser; cenárioagentenãoestavacoberto. CIremotofalhou no harnessVaultfixture-valid; corrigir diagnóstico sanitizado semsuprimirasserções.
- [ ] Download pela sessão usa mesmarota/agente/bastion/credencial efetiva; acesso diretoimpossível e bytes/hashes conferidos em laboratório real.
- [ ] Isolamento por usuário/tenant/sessão/socket, ACL/token revalidados, revogação/cancelamento/fechamento impedem entregatardia. Nenhum lookup apenasporhost.
- [ ] Blocos64KiB, limite real32MiB, arquivo vazio/binário/Unicode, EOFprematuro/metadadosalterados e payloadinválido; estado/timeout/slots/handles sempre liberados. Não acumulararquivo inteiro nobackend.
- [ ] Frontend verifica sequência/tamanho/hash; limite e errodesessão explícitos, sem salvar Blobdeerro; troca decontexto aborta. UI semsessão preservacompatibilidade.
- [ ] Ran apósfontes: testes de unidade/integração/realagente, test:sftp:web, test:terminal-experience:web e test:terminal-pty:real; typecheck/lint/build/manual e validate:sonar integral no novoSHA, revisãoindependente. Sem merge com falha.
Risco: protocoloWS/SSH compartilhado pode afetar responsividade; limitar concorrência, backpressure e timeout, nunca fechar conexãoSSH ao encerrar leitorSFTP. Rollout: backend/gateway antes ou junto do frontend; sem nova migração. Reverter somenteestaadição; destinosremotos nunca sãoescritos por download.

## Correção necessária de diagnóstico do CI — 2026-12-04T10:54:44-03:00

Classificação: NECESSARY_CORRECTION, sem mudança de comportamento da aplicação. O candidato b8e9a656 passou no gate integral local e em onze checks remotos; sonar-real reprovou na tentativa 1 em vault-adoption e na tentativa 2 na suíte Node, com provas TLS/Python não verificadas. Os resumos públicos não permitem identificar a causa específica. Não presumir falha ambiental nem alterar testes para passar.

Escopo restrito: exportar somente metadados allowlisted já produzidos em coverage/tls-lab.json (estado de leitura, checks conhecidos, limpeza, etapa/código/timeout/overflow); reconhecer stacks JSON escapados de harnesses e aplicar a sanitização existente de categoria/linha/coluna. Não publicar mensagens, stdout/stderr, caminhos, identificadores ou stacks livres. Não mudar runtime TLS, asserções, deadlines, thresholds, exclusões ou requisitos de aprovação.

Baseline: SHA b8e9a656 limpo; 32 testes de diagnóstico PASS em .tmp/NA-0221-diagnostics-baseline.log. Aceitação: dados válidos preservam diagnóstico mínimo; ausentes/inválidos/oversized/symlink/valores arbitrários não vazam dados; falhas continuam falhas; aprovação continua dependendo dos gates integrais no novo SHA. Revisão independente antes de publicar. Uma nova execução instrumentada não é prova de correção causal dos laboratórios.

## Diagnóstico necessário do teclado — 2026-12-04T11:43:46-03:00
O CI de 100c e 12add falhou no mesmo recolhimento da pasta corporativa por Enter; reprodução local original mais 20 pares passou sem explicar a causa. Acrescentar somente observação limitada ao bloco, exportada em falha: fase/foco/alvo/aria, contadores saturados 0–8 e comparação de referência do nó. Preservar teclas, esperas, asserções, deadlines e erro original; remover listeners em finally. Parser limitado a 1 KiB/marcador e 64 KiB/log, transporte restrito ao harness terminal, sem textos/HTML/paths/identificadores livres. Não atribuir correção causal.
Baseline local 12add integral PASS, remoto FAIL; testes direcionados da proposta 53 PASS, lint PASS e revisão independente GO_WITH_RISKS em terminal-keyboard-patch-review.md. Aceitação inclui ausência de emissão em sucesso, mesma instância de erro, cleanup em falha do readout, valores inválidos rejeitados, campos alheios descartados e validação integral no novo SHA. Limitações: prevented observado em captura; nodeReplaced compara somente referências inicial/final; eventos transitórios não são reconstruídos. Sem mudança de produto, timeout, threshold, exclusões ou requisitos de gate.

## Dependência de evidência do diagnóstico — renovação individual S1313
Após 2af441bb, testes locais/remotos passaram, mas as revisões SQ-0437/0438/0439 apontavam sourceHash/ranges anteriores ao import do observador. Renovar somente essas entradas após comparação individual de conteúdo/consumidores/fingerprints e revisão independente; preservar outras 198, regras e thresholds. Evidências s1313-review-renewal.json e s1313-review-renewal-independent.md. Preflight offline pelo reconcile existente obrigatório no próximo SHA limpo antes de novo gate integral; aprovação de revisão não equivale a gate aprovado.

## Diagnóstico necessário da assertiva LIVE — 2026-12-04T13:23:27-03:00
Remoto99c falhou LIVE/code1 sem assertiva no artefato. Reprodução focal com prazos originais confirmou baseline EOFError/timeouts3; dois experimentos instrumentados (Nodecoverage off/on) passaram sem reproduzir a falha saudável. Causa indeterminada; hipótese de elevar prazo para default5s rejeitada por revisão independente, pois cliente3s e drain400ms alterariam a prova. Preservar todos esses prazos, quatro clientes,30s e asserções.
Escopo aprovado para correção necessária de tooling: diagnóstico sanitizado somente em falha com fase/motivo/tipo de erro allowlisted, resultado esperado/observado quando conhecido, contadores e tempos limitados de device/authorize/event (incluindo idade de operações ativas), atraso de event loop. Sem args, identificadores, conteúdo/stack livre ou I/O por request; authorize inclui auditoria interna. Mesma instância de erro e cleanup. Transportar prova limitada log→reportTLS→resumoCI com resanitização; jamais ler path arbitrário.
Aceitação: erro original preservado, emissão sófalha, campos inválidos/oversized rejeitados, nenhum vazamento por metadados, fonte de evidência fresca; revisão independente e testes focais antes de commit, preflight de201hashes/fixtures antes dos gates. Nenhuma mudança de produto/timeout/threshold/asserções. Instrumentação não demonstra correção causal nem aprova falhas anteriores.

### Diagnóstico Node após cd45
O gate remoto reprovou NODE_TESTS_FAILED, mas o artefato omite o teste responsável. Antes de nova rodada, preservar identificação limitada e sanitizada de arquivo/linha/categoria, contagens e estado incompleto/truncado; nenhuma alteração de produto, prazos, asserções ou concorrência. Validar com falha real controlada, entradas malformadas/sensíveis e revisão independente.

### Isolamento da prova diagnóstica TLS
A identificação Node permitiu reproduzir dependência de soak-diagnostics.test.mjs em output dist. Remover somente essa dependência por fixture privada e proveniência das cópias, com mesmas assertivas e erro explícito quando o mock não se aplica. Validação em checkout sem dist, com/sem V8 e revisão independente; nenhum prazo ou implementação do produto alterado.
