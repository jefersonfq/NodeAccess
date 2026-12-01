---
change_id: NA-0212
title: Rotação do material de assinatura dos agentes (nova CA privada, editor e chave de release)
type: chore
status: in-development
created_at: 2026-12-01T09:00:00-03:00
base_branch: master
base_sha: 80c5fd17d31dad51ce36c5e7ec56eb838bc543f3
branch: chore/NA-0212-20261201-agent-signing-rotation
owner: Jeferson Quintana
planner: claude-code
risk: high
issue: null
---

# NA-0212 — Rotação do material de assinatura dos agentes

## Contexto e situação anterior

O NA-0211 definiu o padrão de assinatura. O material privado do NA-0206 (PFX, senha e chave
de release) não foi localizado: as cópias temporárias foram removidas depois do build. O deploy
completo do NA-0210 depende de reassinar os agentes, porque as fontes do instalador mudaram.

## Problema e objetivo

Emitir material novo dentro do padrão do NA-0211, guardá-lo numa pasta protegida fora do Git,
publicar somente os certificados públicos e regenerar os agentes Windows, Linux e macOS assinados.
Decisão do responsável (2026-12-01): "Podemos emitir novos, só temos os agentes de teste mesmo.
Pode salvar em uma pasta do projeto."

## Escopo

- Nova raiz privada `NodeAccess Private Code Signing Root R2` (RSA 4096, CA, só assinatura de
  código), novo editor `NodeAccess Private Publisher` (RSA 3072, EKU codeSigning) em PFX com senha
  aleatória, e nova chave RSA de release 3072.
- Material privado em `/home/jeferson/projects/NodeAccess-signing/` (fora do repositório, da imagem
  Docker e do contexto de build), permissão só do usuário; a chave da raiz é cifrada com senha própria.
- `docs/certificates/`: novos `.cer` públicos e fingerprints; README e padrão do NA-0211 com o
  novo thumbprint e o registro da rotação.
- Raiz nova confiada no repositório do usuário Windows de build (exige confirmação na tela do Windows).
- Agentes 2.1.0 regenerados (mesma versão, nova identidade) a partir do master `80c5fd17`.

Fora do escopo: mudança de código do build/updater, novo número de versão do agente, deploy (segue
pelo NA-0210), lista de editores aceitos.

## Critérios de aceitação

- [x] Nenhum material privado no Git, no chat, em log ou na imagem.
- [x] `Get-AuthenticodeSignature` `Valid` no EXE, bandeja e MSI com o novo thumbprint.
- [x] `node scripts/release/validate-agents.mjs` aprovado com a nova chave pública.
- [x] Certificados públicos e fingerprints em `docs/certificates/` conferem com o material.
- [x] Agentes de teste já instalados documentados como exigindo reinstalação manual.

## Estratégia técnica

OpenSSL no WSL para emitir o material; build Windows isolado com as mesmas ferramentas fixadas do
NA-0206 (Node 24.21.0, SDK BuildTools 10.0.26100, WiX), em cópia nova das fontes e com cópia temporária
do material privado, apagada ao final; importação no WSL por `AGENT_WINDOWS_ARTIFACTS_DIR`.

## Riscos e mitigações

- Agentes instalados (somente de teste) recusam a atualização por editor diferente: reinstalação manual.
- Vazamento do material: pasta fora do repositório com permissão 700, senhas em arquivo 600,
  nenhum valor impresso; mover raiz e senhas para backup offline cifrado (pendência do responsável).

## Matriz de testes e evidências

| Verificação | Estado |
| --- | --- |
| Assinatura Authenticode dos artefatos | Ran: Valid (3/3) |
| `validate-agents` | Ran: PASS (nova) / FAIL (antiga, esperado) |
| `validate:change` e CI do PR | Planned |
| Sonar | Skipped (sem código) |

## Baseline

`master` `80c5fd17`: `validate-agents` recusa os artefatos Windows de 26/11 (fontes do instalador mudaram).

## Rollback ou recuperação

Reverter o PR restaura os certificados públicos antigos; os artefatos antigos já não servem para as
fontes atuais. O material novo pode ser descartado sem efeito em produção enquanto não houver deploy.

## Mudanças de escopo e decisões

Pasta escolhida fora do repositório (vizinha do projeto) para não entrar em Git, Gitleaks ou contexto Docker.

## Aprovação

- Decisão: `GO_WITH_RISKS`.
- Usuário autorizou emitir material novo em 2026-12-01.
