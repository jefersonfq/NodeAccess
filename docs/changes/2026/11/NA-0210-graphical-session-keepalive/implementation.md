# NA-0210 — Registro da implementação

## Pedido e objetivo

Usuário testou RDP/VNC em produção contra alvo descartável: VNC caía após alguns segundos parado, RDP sem tela, aviso de teclado sobre a imagem e ausência do campo de usuário RDP. Aprovou a frente de correção em 2026-11-30.

## Implementação

Base `903beac02`. Keep-alive `nop` (5 s) e mapa de status em `apps/frontend/src/services/graphical-guacd-client.ts`; integração em `apps/frontend/src/views/GraphicalSessionView.vue` (início ao conectar; parada em `closeSocket`, `onclose` e desmontagem); aviso de teclado temporário (6 s, depois `sr-only`). Campo **Usuário RDP** em `HostsView.vue`; payload e `host.service.ts` preservam o usuário RDP com regra explícita. Locales PT/EN; capítulo Hosts do manual.

## Validação

Ran: baseline 22 PASS; prova de protocolo com imagem guacd de produção (60 s parado aborta com 776 sem keep-alive; estável com `nop` a cada 5 s); Vitest 66 PASS nos arquivos alterados e 941 PASS em hosts/graphical/services; `npm run typecheck` e `lint:changed` PASS; `test:manual` 3+18 PASS. Skipped: `manual:capture` (as cinco capturas demonstrativas não mostram o formulário RDP alterado). Revisão do capítulo Hosts aprovada pelo usuário; `reviewedAt`/`reviewedSourceHash` atualizados e `manual:check-reviewed` PASS; registro em `docs/OPERATIONS-manual-pilot.md`. Pendente: `validate:sonar`.

## Recuperação

Reverter o PR; sem migração.

## Pendências

Reteste do usuário em produção e remoção do container de teste NA-0209. Colar com botão direito fica como proposta separada.

## Diário de interações

### 2026-11-30T11:50:00-03:00 — Abertura e implementação

Diagnóstico a partir dos logs do teste do usuário e reprodução local. Implementação e testes acima. Tentativa de atualizar `reviewedSourceHash` do manual pelo implementador foi bloqueada pela política de permissões; decisão do usuário.

### 2026-11-30T12:00:00-03:00 — Manual aprovado e publicação autorizada

Usuário aprovou o texto do manual e autorizou atualizar a revisão e encaminhar a atualização da VPS. Hash de revisão atualizado só após essa aprovação.

### 2026-11-30T13:10:00-03:00 — Travas de revisão revalidadas

CI do #98 e Sonar local falharam por revisão desatualizada do controle `connections` (fonte `host.service.ts`), que quebra o build do frontend, e por três fixtures do Gitleaks (hash de `host.service.test.ts`; linhas dos exemplos PEM deslocadas +3 nos locales). Revisão independente: A PASS (mudança não toca verificação de chave, bastion, SFTP nem túneis) e B PASS (conteúdo marcado idêntico). Atualizados só hash/linha/nota das fixtures e `sourceHash`/`sourceRevision`/`reviewedAt` do controle. Ran: `build.test.cjs` 9 PASS, catálogo carrega, `scan-local` Gitleaks 43/43 e Semgrep 0, build do frontend e `manual:check-reviewed` PASS.

### 2026-11-30T13:00:00-03:00 — Cobertura de código novo

Sonar local: cobertura nova 37,5% (views sem teste) e scanner bloqueado por cache do Grype com dono root (corrigido). Lógica nova extraída para peças testáveis: `useGuacdKeepAlive` (para sozinho ao desmontar), `useTransientVisibility`, `resolveGuacdErrorMessage`, componente `HostRdpUserField.vue` e `graphicalHostUser`; as views só chamam. Testes novos: composables 4, componente/helper 3, serviço +2. Ran: typecheck, `lint:changed`, Vitest 1165 PASS (hosts, graphical, services, composables, components), build do frontend; capítulo Hosts revalidado sem mudança de procedimento.

### 2026-11-30T13:40:00-03:00 — Gate Sonar

Sonar local: gate com cobertura nova 84,4% no servidor, mas 77,7% no diff e 1 violação (`typescript:S7737`, objeto literal como padrão de parâmetro). Temporizadores padrão viraram constante do módulo; o keep-alive passa a seguir o estado `connected` sozinho (sem chamadas espalhadas na view); mensagem de erro em uma chamada (`formatGuacdError`). Ran: 37 testes dos arquivos afetados, typecheck e `lint:changed` PASS.

### 2026-11-30T14:20:00-03:00 — Falsos positivos revisados realinhados

Gate OK (84,5%, 0 violações), mas `REVIEW_SOURCE_CHANGED`: SQ-0246 (HostsView) e SQ-0240 (GraphicalSessionView) presos ao hash dos arquivos. Sonar confirma mesmo hash de trecho; revisão independente PASS_WITH_WARNINGS (texto idêntico, deslocamento só por inserções, justificativas válidas). Atualizados faixa e `sourceSha256`; justificativa em `docs/sonarqube/validation-NA-0210.md`. Pausa de escrita da sessão NA-0208 no checkout coordenada e encerrada.

### 2026-11-30T15:30:00-03:00 — Merge e bloqueio do deploy completo

CI do PR #98 verde em `9670bc9a9`; merge commit `f85f63554b54a9806ac6d91ed2f125e45a05fc0d` (MERGED, MASTER_SYNCED). Build do backend recusado por `validate-agents` (artefatos Windows desatualizados desde NA-0206); imagem do frontend `2.2.0-na0210.1` construída localmente. Material de assinatura não localizado; padrão e decisão tratados no NA-0211. Deploy pendente.

### 2026-12-01T12:12:00-03:00 — Publicado na VPS

Agentes regenerados com a identidade nova (NA-0212). Imagens `nodeaccess-backend:2.2.0-na0210.1`
(`sha256:be37888f…`, código do master `80c5fd17`) e `nodeaccess-frontend:2.2.0-na0210.1` (`sha256:919a87b8…`)
transferidas com hash conferido. Sessão NA-0208 avisada e de acordo. `update.py` em `/opt/nodeaccess/maintenance/NA-0210-deploy-202612011205`:
preflight PASS, backup PASS (dump 2,9 MB, `gzip -t`), apply PASS; api/ssh-gateway/frontend com as novas
imagens; mysql/redis/guacd não recriados; descritor ativo atualizado. Smoke: `/health/ready` interno
`ok` versão `2.2.0-na0210.1` (mysql, redis e storage ok), sem erros no log da api; MSI embutido com
SHA-256 `74e34bd0…` (o assinado no NA-0212); feed da extensão público 200 com versão 0.1.1; portal 200.
Rollback disponível: `update.py rollback` (Compose e descritor antigos no backup).
Próximo passo: reteste RDP/VNC pelo usuário e remoção do container de teste NA-0209.
