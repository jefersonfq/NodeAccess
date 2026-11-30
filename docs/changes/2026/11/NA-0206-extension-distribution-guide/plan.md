---
change_id: NA-0206
title: Consolidar o cofre e distribuir a extensão na VPS existente
type: release
status: merged
created_at: 2026-11-26T13:50:46-03:00
base_branch: master
base_sha: 29b9304629529f7bec4cdec0350f97c7e99fe9c7
branch: docs/NA-0206-20261130-closure
owner: codex
planner: codex
risk: high
---

# Plano

## Contexto e situação anterior

NA-0204 (gestores visíveis), NA-0205 (popup) e NA-0206 (distribuição) foram implementadas sequencialmente no checkout canônico por solicitação do usuário. São alterações locais relacionadas, ainda sem commit, com testes/cobertura/Quality Gate aprovados e revisão formal impedida pelo checkout alterado. A VPS conserva composições operacionais NA-0081/0080/0069, certificados, volumes e funcionalidades próprias; não equivale ao Compose padrão.

## Problema e objetivo

Usuário pediu consolidar e depois atualizar a VPS em 2026-11-26T15:28:13-03:00. Esta autorização abrange commit local das três frentes e implantação supervisionada com backup/rollback. Não implica publicação GitHub, troca de identidade, certificados, volumes ou aprovação fictícia de gates. A intenção única é entregar o conjunto já revisado do cofre e da extensão na instalação existente.

## Escopo

Consolidar os 49 arquivos inventariados, preservando as três frentes e seus históricos. Guias distinguem instalação e atualização manual; versão/download visíveis e detalhes recolhidos. Pacote público assinado de produção com identidade existente criada nesta frente, origem/ID/versão externos ao código. Inclusão opt-in no release padrão valida quatro arquivos regulares, nomes/schema/hashes/origem/ID e acrescenta mount somente leitura na API do Compose gerado; sem opt-in mantém comportamento anterior.

Atualizar API, gateway e frontend com imagens do SHA aprovado, aplicando somente migrações pendentes após ensaio isolado e backup consistente. Preservar os containers/imagens/volumes de MySQL, Redis e guacd, redes trial, CA, SSH host keys, proxy, TLS e flags existentes. Ativar somente distribuição/autorização da extensão com ID esperado e pasta pública. Manter preenchimento automático de produção desabilitado enquanto o gate de pentest estiver pendente. Não conceder revelar/copiar nem nomear gestores automaticamente.

Fora do escopo: mudança do domínio no código, instalação de extensão no navegador do usuário, Chrome Web Store, rotação de segredos/chaves, agentes antigos apresentados como novos, relaxamento de testes/baselines ou substituição cega da stack. Chaves privadas nunca entram no Git, imagens ou pacote público.

## Critérios de aceitação

- [x] UI e guias PT/EN, teclado/mobile e estados de falha validados; políticas e permissões preservadas.
- [x] Pacote candidato real com assinatura/ID/origem/CRC/hashes verificados independentemente; configuração externa persistida.
- [x] Manual atualizado e revisado, testes e segurança pré-commit aprovados.
- [x] Commit com conteúdo revisado, governança válida e checkout limpo; validação Sonar formal no SHA final.
- [x] Release padrão com agentes assinados atuais, imagens verificadas, proveniência limpa e checksums; sem reutilização de artefatos obsoletos.
- [ ] Backup consistente e cópia offserver com ensaio de restauração; compatibilidade de migrations/rollback comprovada.
- [ ] Cutover revisado com drenagem, serviços explícitos, mounts/identidades preservados e saúde pós-troca.
- [ ] Origem pública entrega versão/pacote corretos; registros e roadmap distinguem execução técnica e homologação humana.

## Estratégia técnica

Usar branch de consolidação derivada do HEAD atual, sem reset/stash de alterações. Um commit rastreável referencia NA-0204/0205 como frentes relacionadas. Repetir validate:sonar no SHA limpo, sem alterar baseline ou guardas de revisão. Regenerar extensão com a mesma chave externa e SHA aprovado. Empacotar por scripts oficiais, incluindo agentes Windows/Linux/macOS e artefatos públicos da extensão; não contornar guardas de assinatura/proveniência.

Antes de operar produção, derivar Compose operacional do ativo e comparar allowlist de mudanças (imagens API/gateway/frontend, pasta/ID da extensão e metadados de versão). Revisar comandos concretos independentemente. Aplicar migrações uma vez com serviços de aplicação drenados e backups certificados; não recriar serviços de estado. Publicar apenas depois dos gates técnicos.

## Riscos e mitigações

DDL MySQL não é transacional: oito migrations pendentes precisam de ensaio isolado, checksums e plano de retorno. Compatibilidade do código antigo com schema expandido deve ser comprovada, não presumida. Exigir restore em volume novo se o guard antigo não aceitar migrations futuras; não restaurar snapshot sobre gravações novas sem reconciliação.

Assinaturas de agentes e da extensão são identidades diferentes; manter chaves existentes e rejeitar artefatos de outra árvore. Recriação de gateway pode interromper sessões: bloquear novas conexões, drenar e comunicar a janela. Preparar volumes/configuração privada e verificar espaço antes de backup/cópias. Ausência de homologação humana Windows e pentest não é suprida por ensaios sintéticos.

## Matriz de testes e evidências

Ran pré-commit: UI9, Playwright91, release24, CRX12, manual3Node+18Vitest/5capturas/60geometrias, security43/43+Semgrep0/0. Integração anterior: tooling254, Vitest5072, Node1060 e browser17/17 PASS; local85,5054%, remoto84,3%, zero novas violações/hotspots. Evidências em `.tmp/NA-0206` e analysis58908000-19ec-431b-b42b-9f8c90be383e. Esses resultados não aprovam um SHA futuro.

Planned: governança e Sonar no commit consolidado; build/proveniência, auditoria de dependências/SBOM/imagens; restauração isolada e migrations; health/readiness, integridade do pacote e assets, autorização negativa, comparação de mounts/imagens e verificações funcionais permitidas. Manual: homologação humana do navegador/Windows e fluxos autenticados quando não houver identidade de teste autorizada.

## Baseline

HEAD/base0ff5c1f9a8cf87c2b4715728ef7d91f96c37cf6e; 35 arquivos modificados e 14 novos revisados, sem arquivos secretos/gerados indevidos. Backup do diff e hashes em `.tmp/NA-0206/consolidation`. VPS em consulta inicial saudável, sem sessões SSH ativas, 150 migrations aplicadas/158 locais, zero divergência de checksum/incompletas; a situação deve ser reconferida na janela. Artefatos Windows locais antigos não correspondem às fontes atuais e não serão usados.

## Rollback ou recuperação

Preservar imagens por ID, Compose/env/ACTIVE, certificados/CA/hostkeys/proxy, dump SQL, Redis, auditorias e avatares; copiar e verificar fora da VPS. Ensaiar restauração em ambiente descartável antes da troca. Antes de liberar gravações, falha mantém manutenção e recupera configuração/imagens compatíveis; se necessário restaurar snapshot em volume novo e manter volume original intacto. Após gravações novas, avaliar reconciliação: nunca downgrade destrutivo automático. Chave da extensão preservada para futuras atualizações.

## Aprovação

- Decisão: `GO_WITH_RISKS`
- Usuário autorizou explicitamente consolidar e atualizar a VPS nesta interação.
- Revisão seletiva pré-commit sem P1/P2; deploy condicionado aos gates e revisão dos comandos concretos.
- Não criar push/PR/merge nem afirmar homologação sem autorização/evidência correspondente.

## Retomada 2026-11-26T19:19:39-03:00

Candidato6f956b2a0 aprovado no Sonar/release; preparação seletiva VPS concluída sem DDL/ativação. Deploy BLOCKED pela segurança do helper de restauração (37ocorrências;5High sem triagem, além de OpenSSL fora do escopo de aceites). Detalhes e recibos em implementation.md. Não repetir gates já comprovados no candidato.

## Exceção expressa 2026-11-26T19:27:15-03:00

Usuário autorizou publicação para testes apesar do bloqueio. Dispensado ensaio isolado/restauração prévia nesta janela; não equivale a aprovação dos achados do helper. Mantidos backup consistente e cópia offserver, hashes, migrações controladas, preservação dos serviços de dados e saúde pós-atualização. Revisão operacional independente GO_WITH_RISKS; sem novos testes gerais.

## Resultado 2026-11-26T19:37:57-03:00

VPS atualizada para2.2.0-na0206.1/SHA6f956b2a0. Backup consistente e offserver verificados;158migrações; healthchecks e smoke público PASS. Ensaio isolado dispensado pelo usuário e permanece pendência explícita; não marcar esse critério original como cumprido. Homologação humana pendente. Detalhes no implementation.md.

## Configuração inicial pós-deploy — 2026-11-26T19:42:09-03:00

Usuário autorizou explicitamente as duas contas gestoras após a atualização; bootstrap oficial validado em dry-run e aplicado com auditoria. Esta autorização pontual substitui a restrição de não nomear gestores automaticamente durante o deploy. Nenhuma concessão automática de revelar/copiar ou elegibilidade.

## Consolidação para o master — 2026-11-29

Os PRs empilhados #94 (NA-0207) e #93 (NA-0206) foram integrados pelo responsável na branch do NA-0203 (#92). O #92 passou em todos os checks técnicos no SHA `4383b726f` (Sonar real: cobertura nova 86,2%, duplicação 0,05%, 0 violações, 17 harnesses), mas não satisfaz `change-governance`, exigido pelo ruleset do master, por conter commits de três Change IDs e merges do GitHub. Por decisão do usuário, esta branch parte do `master` (`9d2fc71`) com um único commit NA-0206 cuja árvore é idêntica à do `4383b726f`, mais este registro. Consolida NA-0203 (`docs/changes/2026/11/NA-0203-extension-sequence/plan.md`), NA-0204, NA-0205 e NA-0207 (`docs/changes/2026/11/NA-0207-extension-manifest-description/plan.md`). Histórico detalhado preservado em `feature/NA-0203-20261124-vault-diagnostics`. Sem bypass de ruleset; base e branch acima atualizadas para esta consolidação.

## Encerramento — 2026-11-30

Integrada ao `master` pelo PR #95 (merge `29b930462`), consolidação de NA-0203, NA-0204, NA-0205, NA-0206 e NA-0207 com árvore idêntica à validada no `4383b726f` (todos os checks obrigatórios PASS; Sonar real: cobertura nova 86,2%, duplicação 0,05%, 0 violações, 17 harnesses). PRs #92 (fechado, substituído), #93 e #94 (merge empilhado). `master` local sincronizado. Merge antes da homologação humana por decisão do responsável; homologação (roteiro NA-0207), pentest do preenchimento e ensaio de restauração continuam pendentes. `upgrade-restore` (não obrigatório) falha por rotação de pacotes do Alpine no guacd, sem relação com esta entrega; tratado em NA-0209.
