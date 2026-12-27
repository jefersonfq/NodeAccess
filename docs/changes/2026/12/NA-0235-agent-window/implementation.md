# NA-0235 — Registro da implementação

## Resumo atual

Correção pronta e validada localmente no Windows. Commit e PR autorizados pelo usuário em 2026-12-27; SHA e checks ficam no PR. Falta gerar o instalador em nova versão, instalar e homologar.

## Validação

- `setup-ui.test.ps1` no Windows PowerShell: PASS, com casos novos de rolagem, leitura parcial e identidade.
- `setup.test.ps1`: PASS. `installer-contract.test.js`: 2 de 2.
- Medição antes e depois: 30 para 0 mudanças de tamanho; rolagem parada.
- Não executado: geração e instalação do MSI, `desktop.test.ps1`, atualização a partir da 1.1.1, aparência na barra de tarefas com o pacote instalado, Sonar.

## Recuperação

Worktree `.tmp/NA-0235`, base `3d7bd8d6f`. Sem banco nem configuração.

## Diário de interações

### 2026-12-27 01:15 -03:00

- Pedido: ícone fora do padrão e janela com conteúdo piscando e rolagem subindo.
- Feito: causa reproduzida com dados de teste, correção e testes. O agente instalado do usuário não foi alterado.
- Próximo passo: versão nova do agente, instalador e homologação.
