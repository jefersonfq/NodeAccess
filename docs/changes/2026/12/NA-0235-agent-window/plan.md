---
change_id: NA-0235
title: Janela do agente no Windows estável e com identidade própria
type: fix
status: in-review
created_at: 2026-12-27T00:31:31-03:00
base_branch: master
base_sha: 3d7bd8d6f3e152b02a5b3040589412b9f02554dd
branch: fix/NA-0235-20261227-agent-window
owner: jeferson
planner: Claude Code
risk: low
issue: null
---

# NA-0235 — Janela do agente no Windows estável e com identidade própria

- Data: 2026-12-27 · Base: `3d7bd8d6f` (master) · Branch: `fix/NA-0235-20261227-agent-window`

## Contexto e situação anterior

Relato do usuário: no agente instalado no Windows, o ícone não é o do NodeAccess, o conteúdo aparece e desaparece e a rolagem sobe sozinha.

## Problema e objetivo

Objetivo: janela estável e reconhecível como NodeAccess. Causa:

- A cada segundo, `Update-AgentStatus` escrevia o status em partes. Cada parte mudava a altura do texto e a área rolável se reposicionava. Medido no Windows: 30 mudanças de tamanho em cinco atualizações iguais e rolagem de -198 para -145.
- Uma leitura do arquivo de status durante a gravação trocava tudo por "Agente iniciando...".
- A janela pertence ao processo do PowerShell, sem identidade própria na barra de tarefas. No computador conferido, o agente instalado é o 1.1.1, cujos atalhos apontam para o PowerShell sem ícone.

## Estratégia técnica

- Montar o texto inteiro e só escrever quando mudar, mantendo a posição da rolagem.
- Manter o último estado em falha isolada de leitura; após cinco seguidas, voltar a "Agente iniciando...".
- Definir a identidade `NodeAccess.Agent` para a janela.

## Escopo

`AgentSetup.ps1` e seu teste. Fora: comunicação do agente, token, atualização e instalador. Versão do agente sobe de 2.1.2 para 2.1.3, para os agentes instalados receberem a correção.

## Riscos e mitigações

A identidade usa uma função do Windows carregada na abertura; se indisponível, a janela abre como antes.

## Critérios de aceitação

- [x] Status igual não redimensiona nem move a rolagem.
- [x] Status novo aparece sem mover a rolagem.
- [x] `setup-ui.test.ps1` e `setup.test.ps1` passam no Windows.
- [ ] Ícone conferido na barra de tarefas com o pacote instalado.

## Matriz de testes e evidências

| Item | Verificação |
| --- | --- |
| Rolagem, leitura parcial e identidade | `setup-ui.test.ps1` no Windows |
| Configuração do agente | `setup.test.ps1` no Windows |
| Contrato do instalador | `installer-contract.test.js` |

## Baseline

`3d7bd8d6f`: 30 redimensionamentos em cinco atualizações iguais; rolagem de -198 para -145.

## Rollback ou recuperação

Reverter o commit restaura o comportamento anterior. Sem banco nem configuração.

## Aprovação

Decisão: GO, pelo relato do usuário em 2026-12-27 e autorização de commit e PR na mesma data. Homologação do pacote instalado pendente.
