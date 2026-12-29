# NA-0235 — Registro da implementação

## Resumo atual

Correção pronta e validada localmente no Windows. Commit e PR autorizados pelo usuário em 2026-12-27; SHA e checks ficam no PR. Falta gerar o instalador em nova versão, instalar e homologar.

## Pedido e objetivo

Corrigir a janela do agente no Windows: conteúdo piscando, rolagem subindo sozinha e ícone que não é o do NodeAccess.

## Implementação

- `AgentSetup.ps1`: escreve o status só quando muda e de uma vez, preserva a rolagem, tolera leitura parcial e define a identidade `NodeAccess.Agent`.
- `setup-ui.test.ps1`: casos novos para cada ponto.

## Validação

Ran no Windows PowerShell; itens Skipped indicados como não executados.

- `setup-ui.test.ps1` no Windows PowerShell: PASS, com casos novos de rolagem, leitura parcial e identidade.
- `setup.test.ps1`: PASS. `installer-contract.test.js`: 2 de 2.
- Medição antes e depois: 30 para 0 mudanças de tamanho; rolagem parada.
- Não executado: geração e instalação do MSI, `desktop.test.ps1`, atualização a partir da 1.1.1, aparência na barra de tarefas com o pacote instalado, Sonar.

## Recuperação

Worktree `.tmp/NA-0235`, base `3d7bd8d6f`. Sem banco nem configuração.

## Pendências

- Gerar nova versão do agente e instalador, instalar e homologar o ícone.

## Diário de interações

### 2026-12-27T17:53:02-03:00 — Merge e versão 2.1.3

- Pedido: usuário autorizou o merge do PR #123 e a geração da nova versão do agente.
- Feito: agente em 2.1.3 (`package.json` e `package-lock.json`, uma linha cada). O merge anterior foi recusado pela regra da master: havia uma rodada antiga de governança reprovada no mesmo commit.
- Limite: a versão assinada é gerada pelo responsável, conforme `docs/OPERATIONS-agent-signing-standard.md`. O pacote do CI é sem assinatura e serve só para teste.
- Próximo passo: merge com os checks aprovados, geração assinada, `validate-agents.mjs`, instalação e homologação do ícone.

### 2026-12-27T01:15:00-03:00 — Interação

- Pedido: ícone fora do padrão e janela com conteúdo piscando e rolagem subindo.
- Feito: causa reproduzida com dados de teste, correção e testes. O agente instalado do usuário não foi alterado.
- Próximo passo: versão nova do agente, instalador e homologação.
