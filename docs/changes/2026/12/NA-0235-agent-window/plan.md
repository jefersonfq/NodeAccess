# NA-0235 — Janela do agente no Windows estável e com identidade própria

- Data: 2026-12-27 · Base: `3d7bd8d6f` (master) · Branch: `fix/NA-0235-20261227-agent-window`

## Problema

Relato do usuário: no agente instalado no Windows, o ícone não é o do NodeAccess, o conteúdo aparece e desaparece e a rolagem sobe sozinha.

## Causa

- A cada segundo, `Update-AgentStatus` escrevia o status em partes. Cada parte mudava a altura do texto e a área rolável se reposicionava. Medido no Windows: 30 mudanças de tamanho em cinco atualizações iguais e rolagem de -198 para -145.
- Uma leitura do arquivo de status durante a gravação trocava tudo por "Agente iniciando...".
- A janela pertence ao processo do PowerShell, sem identidade própria na barra de tarefas. No computador conferido, o agente instalado é o 1.1.1, cujos atalhos apontam para o PowerShell sem ícone.

## Solução

- Montar o texto inteiro e só escrever quando mudar, mantendo a posição da rolagem.
- Manter o último estado em falha isolada de leitura; após cinco seguidas, voltar a "Agente iniciando...".
- Definir a identidade `NodeAccess.Agent` para a janela.

## Escopo

`AgentSetup.ps1` e seu teste. Fora: comunicação do agente, token, atualização, instalador e número de versão.

## Riscos e reversão

A identidade usa uma função do Windows carregada na abertura; se indisponível, a janela abre como antes. Reverter o commit restaura o comportamento.

## Aceitação

Status igual não redimensiona nem move a rolagem; status novo aparece sem mover a rolagem; `setup-ui.test.ps1` e `setup.test.ps1` passam no Windows.
