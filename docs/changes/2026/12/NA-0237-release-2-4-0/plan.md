---
change_id: NA-0237
title: Versão 2.4.0 com Hosts, padrão visual, agente Windows e cofre pelo agente
type: feature
status: in-review
created_at: 2026-12-28T10:23:38-03:00
base_branch: master
base_sha: 26a65284ca24f19c4890ae660893230593e65377
branch: release/NA-0237-20261228-release-2-4-0
owner: jeferson
planner: Claude Code
risk: high
issue: null
---

# NA-0237 — Versão 2.4.0

## Contexto e situação anterior

A VPS está na 2.3.0. Quatro frentes prontas estavam em PRs separados, e a master aceita só branch atualizada: quatro ciclos completos de verificação, um por vez. O usuário precisa da VPS para homologar.

## Problema e objetivo

Reunir as frentes em um candidato único, verificado uma vez, e publicar a 2.4.0 na VPS.

## Escopo

- NA-0232 (PR #121): cartões de Hosts e menu de pessoas.
- NA-0234 (PR #124): padrão visual, telas de trabalho, largura e posição.
- NA-0235 (PR #123): janela do agente no Windows; agente 2.1.3.
- NA-0236 (PR #125): cofre pelo agente pessoal, desligado por padrão.
- NA-0233 (PR #122) já está na master.

Fora: PRs #116, #117 e #118, antigos e em conflito.

## Critérios de aceitação

- [x] Código das quatro frentes presente, sem conflito de código.
- [x] Manual revisado sobre o conjunto.
- [ ] CI e Sonar local do candidato aprovados.
- [ ] Agentes assinados, pacote conferido, backup e restauração testados antes da troca.
- [ ] VPS em 2.4.0 e homologação do usuário.

## Estratégia técnica

Composição por squash sobre a master, como na NA-0230. Cada frente mantém plano, registro e PR como histórico; os PRs de origem são encerrados com referência a este.

## Riscos e mitigações

Mudança visual ampla e rota nova do cofre. A rota do cofre só aparece com configuração no servidor; a 2.4.0 sobe com ela desligada. A versão anterior é preservada para reversão.

## Matriz de testes e evidências

Tipos, lint, unidade, agente, ferramentas, roteiros de tela, manual, CI completo e Sonar local. Resultados no registro.

## Baseline

VPS 2.3.0, agente 2.1.2, 161 migrações. Esta versão não acrescenta migração.

## Rollback ou recuperação

Reverter o PR; na VPS, voltar às imagens 2.3.0 preservadas. Sem mudança de banco.

## Aprovação

Decisão: `GO_WITH_RISKS`. Em 2026-12-28 o usuário autorizou merge das frentes, release e atualização da VPS, e depois a inclusão da NA-0236.

## Complemento aprovado em 2026-12-28T20:14:31-03:00

Preservar as diferenças locais antes de promover o current. Incluir orientação de worktrees, qualidade, backup e acompanhamento manual de espaço. Manter os documentos privados e o histórico de outras frentes fora da publicação. Executar os gates e obter homologação humana antes de integrar e promover. Arquivar apenas árvores encerradas e verificadas. Atualizar a VPS após validar o pacote, o backup e a restauração. O canal do cofre permanece desligado por padrão.

## Sequência de homologação confirmada em 2026-12-28T20:29:38-03:00

Depois das validações técnicas, disponibilizar a candidata na VPS para homologação. Manter o current, as worktrees e a master até aprovação humana. Conferir a origem exata do pacote e preservar a reversão. A correção das evidências de segurança restringe-se à revisão dos exemplos de tradução com hash alterado pela integração.

## Atualização de escopo em 2026-12-29T06:18:48-03:00

O responsável autorizou prosseguir com o arquivamento verificado dos três pacotes 2.1.0 e com a revisão temporária de quatro alertas já identificados do MySQL até 04/01/2027 às 00h UTC. Ver [revisão](image-review.md). Exigir nova varredura, testes da política e evidência de restauração antes de implantar. Preservar a versão ativa e as alternativas de retorno. A promoção segue condicionada à homologação.

## 2026-12-29T07:31:52-03:00 — Redis para a homologação

Solicitada a correção do Redis e implantação da 2.4.0. O alerta CVE-2026-156562 afeta o módulo Vector Sets presente na imagem anterior. Preparar Redis 8.2.13 sem esse módulo por opção da distribuição, com fonte conferida e sem alterar os alertas brutos. Testar ausência de comandos vetoriais, leitura e retorno de RDB, fluxos dependentes, varredura, CI e Sonar. Bloquear a troca se houver dados de tipo não suportado, sessões ativas, divergência do inventário ou falha na restauração. Manter o banco MySQL intacto. Preservar imagens e backups anteriores para reversão. Sem merge até homologação humana.
