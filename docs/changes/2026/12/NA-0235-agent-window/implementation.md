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

### 2026-12-27T01:15:00-03:00 — Interação

- Pedido: ícone fora do padrão e janela com conteúdo piscando e rolagem subindo.
- Feito: causa reproduzida com dados de teste, correção e testes. O agente instalado do usuário não foi alterado.
- Próximo passo: versão nova do agente, instalador e homologação.
