---
change_id: NA-0228
title: Restabelecer o download verificado do SQLite no guacd e no agente TLS
type: fix
status: ready-for-tests
created_at: 2026-12-21T17:30:47-03:00
base_branch: master
base_sha: fc86acad2bd53b14e87c86d16e85394525693909
branch: fix/NA-0228-20261221-sqlite-apk
owner: unassigned
planner: Codex
risk: medium
issue: null
---

# NA-0228 — SQLite nas imagens de apoio

## Contexto e situação anterior

O [build do PR #117](https://github.com/jefersonfq/NodeAccess/actions/runs/50882725895/job/157058259426) recebeu HTML de erro 404 no lugar de sqlite-libs-3.54.1-r0.apk. O agente TLS usa a mesma URL.

## Problema e objetivo

Restaurar a construção das duas imagens mantendo o checksum, a assinatura APK e a ausência do executável sqlite3.

## Escopo

Alterar a referência de sqlite-libs em docker/guacd.Dockerfile e apenas no alvo tls-agent de docker/frontend.Dockerfile. Testar a consistência das referências. Sem alterar políticas, aplicações, bancos ou autenticação.

## Critérios de aceitação

Dois espelhos com os mesmos bytes e assinatura válida. Ambas as imagens devem instalar a revisão selecionada, carregar a biblioteca e manter a CLI ausente. Registrar falhas independentes da CI.

## Estratégia técnica

Manter o pacote isolado do Alpine edge x86_64. Validar a versão 3.55.0-r0 nas bases existentes. Não estender exceções de scanner.

## Riscos e mitigações

A revisão do repositório rotativo pode desaparecer novamente. Fixar o SHA-256 e testar os consumidores reais para detectar incompatibilidades de ABI.

## Matriz de testes e evidências

Conferir assinaturas em contêiner descartável, construir guacd e tls-agent, executar testes de política, consultar versões e exercitar os serviços. Registrar os resultados em implementation.md.

## Baseline

Base e branch no cabeçalho. O hash recebido pelo Docker coincide com o da resposta HTTP 404 do CDN Alpine.

## Rollback ou recuperação

Manter em produção as imagens previamente homologadas. A reversão do código volta a apontar para um pacote removido. Para reconstruir, revisar e verificar outra revisão assinada.

## Mudanças de escopo e decisões

A mesma dependência quebra o alvo tls-agent no mesmo fluxo de CI. Correção em frente isolada da NA-0226 e da NA-0227.

## Aprovação

Continuidade autorizada após diagnóstico no PR #117.

- Decisão: `GO_WITH_RISKS` para implementação e testes locais. Sem merge ou implantação.

- [x] Escopo técnico, commit, push e PR separado autorizados.
- [x] Assinaturas, checksums, builds e testes funcionais locais.
- [ ] CI da frente e revisão dos resultados de segurança.
- [ ] Homologação e decisão de integração.
