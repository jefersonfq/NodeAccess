# NA-0237 — Candidata 2.4.0

Base `26a65284ca24f19c4890ae660893230593e65377`. [Plano](plan.md).

## Pedido e objetivo

Solicitadas consolidação, homologação, promoção, retenção segura das árvores e atualização da VPS.

## Implementação

Integração local sobre a master das frentes NA-0232, NA-0234, NA-0235 e NA-0236. O agente passa a 2.1.3. O cofre pelo agente continua opcional e desligado por padrão. Sem nova migração prevista.

Dos 270 caminhos de trabalho visíveis no current, 162 coincidiram com a candidata inicial, 41 com versões do Git e 67 exigiram classificação local. Preservada cópia privada conferida das duas árvores. Mantidos o lock de empacotamento mais recente, a composição da presença no terminal, a regra de design da candidata e os registros históricos separados. Integrados o guia de worktrees, as instruções de qualidade, a política de manutenção e a coleta opcional de 30 dias. Sem agendamento nem remoção.

## Validação

Ran — Revisão dos procedimentos e capturas descrita em [operação do manual](../../../../OPERATIONS-manual-pilot.md). Manual com dados de teste e experiência web do terminal passaram antes do fechamento. Preflight do Sonar local disponível. O lint global anterior falhou fora das alterações (587 erros, 4496 avisos). O CI usa lint dos arquivos alterados. Não houve relaxamento das regras.

## Recuperação

Reverter o PR e usar as imagens anteriores em caso de falha, preservando volumes e dados. Confirmar migrações antes da troca.

## Pendências

Pendências no fechamento incluem o gate local do Sonar, CI, revisão independente, homologação humana, integração e sincronização, verificação de restauração e agentes assinados. Conferir o resultado de cada execução no PR e no diário local. Preservar a versão anterior e adiar a promoção se houver bloqueios.

## Diário de interações

### 2026-12-28T20:15:52-03:00 — Consolidação e preparação para homologação

Autorizado preparar a entrega, integrar após validação e atualizar a VPS. Ran — passaram lint:changed, test:design, test:change-governance, manual:capture, manual:check-reviewed, test:manual e test:terminal-experience:web na preparação da candidata. A validação deve ser conferida contra o SHA de entrega. Manual — homologação humana pendente. Preservar os commits de origem e os registros de monitoramento locais.
