---
change_id: NA-0230
title: Consolidar as doze frentes na pasta de desenvolvimento
type: feature
status: in-development
created_at: 2026-12-21T21:01:05-03:00
base_branch: master
base_sha: fc86acad2bd53b14e87c86d16e85394525693909
branch: feature/NA-0230-20261222-consolidated
owner: unassigned
planner: Codex
risk: high
issue: null
---

# NA-0230 — Integração local do NodeAccess

## Contexto e situação anterior

A pasta atual continha a NA-0226 e os commits do master até fc86acad2. Várias entregas estavam em branches e worktrees separados.

## Problema e objetivo

Disponibilizar em NodeAccess-current o código das doze linhas da tabela do usuário e informar o estado efetivo de cada uma.

## Escopo

Preservar NA-0206, NA-0217 a NA-0219, NA-0221, NA-0223 e NA-0226. Integrar NA-0220, NA-0222, NA-0224, NA-0225, NA-0227, NA-0228 e NA-0229. Não fazer merge remoto nem trocar o guacd ativo.

## Critérios de aceitação

- [x] Conferir origens, reconciliar alterações de código e manter trabalhos locais.
- [x] Verificar tipos, regressões focais, terminal, PTY, manual e migrações em ambiente descartável.
- [x] Atualizar a tabela canônica e distinguir código, execução, CI e homologação.

## Estratégia técnica

Compor em worktree descartável sobre 55b831859. Aplicar a composição local à branch de integração na pasta canônica, sem alterar branches de origem. Usar o PR 116 para SFTP e as revisões de imagens da NA-0228 e NA-0229.

## Riscos e mitigações

Concorrência de túneis, vínculo à sessão, permissões, SFTP e posicionamento do terminal requerem regressões. Preservar a migração de dispositivos. Separar revisão dos seis achados Grype. Não reduzir gates.

## Matriz de testes e evidências

Testes de domínio, typecheck, lint, navegador, experiência de terminal e PTY real, manual e conferência das imagens. Resultados no registro da frente.

## Baseline

Base no cabeçalho. Worktrees de origem e arquivos canônicos anteriores preservados.

## Rollback ou recuperação

Reverter apenas o patch da composição após conferir que não houve novas edições. Manter o original da planilha e do índice. Não desfazer migrações em bancos com dados de usuário.

## Mudanças de escopo e decisões

O objetivo é integração local do código. Sem aprovação de produção, troca de serviços ou alterações nas regras de segurança.

## Aprovação

- Decisão: GO_WITH_RISKS por solicitação expressa de integração local das frentes da tabela.

## Extensão de escopo em 21 e 22/12/2026

Backup e migrações locais, revisão individual das imagens, correções de testes e análise consolidada solicitadas. Gate do servidor aprovado. Registro da versão em checkout limpo pendente. Sem autorização para publicação.

### 2026-12-22T14:26:57-03:00 — Consolidação para master

O usuário autorizou o fechamento após a avaliação das três frentes. A candidata c592dee91 sobre NA-0226 foi preservada. O PR direto dessa branch não passa na governança porque contém seis commits de outro Change ID. Consolidar a mesma árvore sobre master fc86acad2 em uma única mudança NA-0230. Homologação humana e CI do novo SHA ainda necessárias.

### 2026-12-22T17:20:47-03:00 — Correções solicitadas no PR #119

Corrigir os três checks com falha sobre 36d67af07. Limitar as mudanças a formatação Vue, tipo do retorno do composable, reconciliação individual de achados e diagnóstico e recuperação de falhas transitórias da prova CSP. Validar com lint sem avisos, typecheck, scanners, testes CSP positivos e negativos, terminal e gates da versão. Não alterar a política do Nginx, o editor do produto, a autorização ou o transporte. Risco de mascarar falha do CDN mitigado por uma única recarga condicionada e pelas mesmas verificações finais. Reversão por commit, sem migração.

### 2026-12-22T18:57:40-03:00 — Dependências do PR #119

Autorizada a atualização após novos alertas no npm audit do GitHub e local. Alterar apenas a resolução permitida pelo manifesto para axios 1.23.0 e postcss-selector-parser 7.2.1. Conferir instalação limpa, auditoria, build, serviços, laboratórios e CI. Reversão pelo lockfile anterior, que voltaria a apresentar os alertas.

### 2026-12-22T19:35:27-03:00 — Paginação no PR #119

Corrigir a sincronização do teste de Todos os hosts com a resposta da segunda página de 25 itens. Preservar a verificação da nova consulta e os limites dos gates. Reversão conjunta do teste e dos três hashes.

### 2026-12-22T23:45:20-03:00 — Desbloquear oidc-admin no PR #119

Reproduzir a falha LDAP e corrigir os dados de teste conforme os contratos públicos das integrações. Exigir os cartões carregados e preservar as verificações de teclado e políticas de autenticação. Validar com Playwright e cobertura, teste negativo, CI e Sonar. Sem mudança na aplicação. Reversão pelo teste anterior.

### 2026-12-23T00:25:41-03:00 — Sincronização do teste de HA no PR #119

Após aprovação do teste OIDC, a CI e a cobertura local pararam em HA. Aguardar os seis resultados assíncronos com os seletores existentes. Preservar as condições, prazos, cenários e contratos. Conferir Playwright desktop e móvel, revisão das quatro impressões e validação integral. Reversão conjunta do teste e impressões.

### 2026-12-23T01:09:14-03:00 — Pré-condição do teclado gráfico no teste local

O canvas existe antes da conexão gráfica simulada. Aguardar o botão exclusivo da sessão conectada antes de enviar Tab. Preservar todas as asserções e a implementação de teclado. Validar o teste focal, rever a posição da evidência NA0157-DOCUMENTATION-IP e repetir os gates. Reversão conjunta do teste e referência.

### 2026-12-23T06:18:35-03:00 — Revogação por sessão da NA-0226

Correção autorizada sobre b32fc547e. GO_WITH_RISKS. Publicar lotes compatíveis com o consumidor e percorrer o índice do tenant para as consultas individuais, preservando identidade, ordenação e sessão atual. Risco de custo de leitura em índices grandes. Verificar 101 referências, mais de 5000 registros, isolamento, Redis descartável, lint, tipos, Sonar e CI. Reversão pelo commit da correção. Sem mudança de contrato, migração ou implantação.

### 2026-12-23T08:22:43-03:00 — Preparação da versão 2.3.0 e VPS

Base bb8dd2b69. Pedido de resolver falhas, fechar a versão e atualizar a VPS. Reproduzir em série o cofre, o diagnóstico e o laboratório TLS. Corrigir causas confirmadas sem alterar os critérios. Atualizar o empacotador do agente dentro da faixa existente para entregar Node 24.24.0 em Linux, macOS e Windows. Verificar lock, hashes, testes do agente e riscos da distribuição. Reverter o lock se houver incompatibilidade. Exigir Sonar local do candidato consolidado, CI, revisão, homologação humana, artefatos assinados, backup e restauração verificados antes da ativação. Preservar a versão ativa para rollback.

### 2026-12-23T09:40:57-03:00 — Seleção de host com clique duplo

Base 62376a23b. Gate local detectou duas abas para um clique duplo. Reproduzir com segundo click de detail 2 processado após 500 ms. Se confirmado, ignorar repetições nativas na lista de sessões sem alterar a proteção temporal existente, teclado, layout nem transporte. Testar a regressão, abertura intencional, manual, terminal web, lint e tipos. Reversão isolada no componente.

### 2026-12-23T09:45:45-03:00 — Validação do navegador e laboratório TLS

Corrigir apenas no componente tocado os avisos e o erro preexistentes exigidos por lint:changed. Avaliar tmpfs para MySQL descartável seguindo o laboratório de auditoria TLS, isolando latência de disco sem mudar clientes, carga, falhas, limites nem provas de recuperação. Descartar a experiência se não resolver. Sem alteração em produção.

### 2026-12-23T10:08:53-03:00 — Navegação no ensaio de cobertura

Após o cofre administrativo passar isolado, o ensaio de diagnóstico ainda ultrapassou 120 s. Validar retorno por histórico após cada destino acionado pelo teclado, conferindo rota e dados do painel. Preservar o primeiro carregamento, destinos, asserções, isolamento do cofre, coleta e prazos. Reverter a alteração se o retorno não produzir estado equivalente.

### 2026-12-23T11:14:18-03:00 — Cobertura do navegador de sessões

Base 0cb9a7197 homologada pelo usuário. O PR falhou na cobertura nova (79,83%). Verificar o componente Vue real com Vitest e renderização no servidor. Exercitar cliques e teclado, permissões, reabertura, paginação, recuperação de erros e busca obsoleta. Sem alteração de produto ou de limites. Revalidar os dois testes locais interrompidos e o candidato completo.
