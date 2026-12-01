---
change_id: NA-0211
title: Padrão de assinatura do agente Windows (Authenticode + chave de release)
type: docs
status: planned
created_at: 2026-11-30T15:30:00-03:00
base_branch: master
base_sha: f85f63554b54a9806ac6d91ed2f125e45a05fc0d
branch: docs/NA-0211-20261130-agent-signing-standard
owner: Jeferson Quintana
planner: claude-code
risk: high
issue: null
---

# NA-0211 — Padrão de assinatura do agente Windows

## Contexto e situação anterior

O deploy completo do NA-0210 (backend + frontend) ficou bloqueado: a imagem do backend
embute os agentes assinados, e `validate-agents` acusou artefatos Windows desatualizados
porque `apps/agent/installer` mudou no NA-0206. Regenerar o MSI exige o material privado de
assinatura, que não está nesta máquina. A pergunta do responsável ("preciso de um certificado,
tipo o do site?") mostrou que o padrão não está documentado de forma operacional.

Estado verificado em 2026-11-30:

- MSI publicado em 26/11: Authenticode `Valid`, editor `CN=NodeAccess Private Publisher,
  O=Clavinci Tecnologia`, emissor `CN=NodeAccess Private Code Signing Root` (CA privada),
  validade até 2027-10-24. Certificados públicos em `docs/certificates/`.
- Chave pública de release disponível fora do Git (`~/.config/nodeaccess/agent-build-NA0206/`).
  PFX, senha e chave privada de release: localização não registrada; `C:\secure` não existe.
- Agentes instalados fixam a identidade em `trust.json` (`release-signing.mjs trust`):
  `publisherThumbprint` (um único SHA-1) e `keys` (lista de chaves RSA públicas).
  `AgentUpdates.ps1` recusa atualização com editor diferente ou chave não listada.

## Problema e objetivo

Definir e documentar um padrão único, repetível e seguro para assinar o agente Windows:
quais materiais existem, onde ficam, quem assina, como rodar o build, como rotacionar e o que
fazer se o material privado tiver sido perdido, sem que segredos passem por chat, Git, imagem ou VPS.

## Decisão proposta (a confirmar pelo responsável)

1. **Manter a CA privada** "NodeAccess Private Code Signing Root" como padrão atual
   (custo zero, já distribuída aos usuários que confiaram nela). Reavaliar certificado público
   (assinatura em nuvem, ex. Azure Trusted Signing) quando o agente for distribuído a clientes
   externos ou o aviso de editor desconhecido se tornar impeditivo. Essa troca vira outro Change ID.
2. **Dois materiais privados, separados**: PFX Authenticode do editor (com senha) e chave RSA
   de release (≥ 3072 bits). Nenhum deles é o certificado TLS do site.
3. **Guarda**: pasta protegida fora do Git na estação Windows do responsável
   (`%USERPROFILE%\NodeAccessSigning\`, ACL só do usuário), senha do PFX no cofre de senhas do
   responsável, e backup cifrado offline (mesmo padrão do backup da chave da extensão).
   A raiz privada (chave da CA) fica **somente offline**, nunca na estação de build.
4. **Quem assina**: o responsável executa `build-msi.ps1` na própria sessão, carregando a senha
   do cofre; o assistente prepara o checkout, valida os artefatos gerados e importa no WSL com
   `AGENT_WINDOWS_ARTIFACTS_DIR`. O assistente não recebe senha nem chave privada.
5. **Rotação**: chave de release nova entra *adicionada* à lista `keys` numa release assinada
   pela chave antiga antes de trocar; editor novo exige reinstalação manual dos agentes,
   porque o thumbprint é único (melhoria futura: aceitar lista de editores — outro Change ID).

## Escopo

- `docs/OPERATIONS-agent-signing-standard.md`: padrão, inventário, guarda, passo a passo,
  rotação, recuperação de perda e checklist de release.
- Referência cruzada em `docs/OPERATIONS-agent-windows-installer.md` e `docs/certificates/README.md`.
- Registro do merge do NA-0210 e do bloqueio do deploy em `NA-0210/implementation.md`.

Fora do escopo: alterar código de build/updater, emitir certificados, gerar chaves, assinar o MSI,
deploy na VPS (continua no NA-0210 após o material ser localizado).

## Critérios de aceitação

- [ ] Documento diferencia TLS do site, Authenticode e chave de release, com finalidade de cada um.
- [ ] Inventário público (editor, emissor, validade, fingerprints) confere com `docs/certificates/README.md`.
- [ ] Passo a passo de build assinado executável sem que segredo passe pelo chat/Git/VPS.
- [ ] Impacto de rotação/perda nos agentes instalados descrito conforme `AgentUpdates.ps1`.
- [ ] Decisão do responsável (manter CA privada / localizar material / reemitir) registrada.
- [ ] CI do PR verde e `validate:change` aprovado.

## Estratégia técnica

Somente documentação: guia operacional novo e referências cruzadas, derivados do código atual
(`build-msi.ps1`, `release-signing.mjs`, `AgentUpdates.ps1`, `prepare-agents.mjs`), sem alterá-lo.

## Riscos e mitigações

- **Perda do material privado**: sem o PFX/chave antigos, agentes instalados não aceitam
  atualização automática; mitigação: procedimento de perda documentado (reemissão + reinstalação).
- **Vazamento por documentação**: só nomes, caminhos e valores públicos; nenhum segredo escrito.

## Matriz de testes e evidências

| Verificação | Estado |
| --- | --- |
| `validate:change` | Ran |
| Validação independente (subagente) | Ran: PASS_WITH_WARNINGS; 6 avisos corrigidos |
| CI do PR (governança, segredos, manual) | Planned |
| Sonar | Skipped (sem código) |
| Assinatura do MSI de 26/11 conferida (`Valid`, editor/emissor/validade) | Ran |

## Baseline

`master` `f85f63554`: build do backend recusado por `validate-agents` (artefatos Windows
desatualizados); MSI publicado com assinatura `Valid`.

## Rollback ou recuperação

Reverter o PR; nenhum artefato, chave ou configuração de produção é alterado.

## Mudanças de escopo e decisões

Nenhuma até o momento. Decisão 1–5 acima aguarda confirmação do responsável.

## Aprovação

- Decisão: `GO_WITH_RISKS` (documentação; risco está no material privado ausente, não na mudança).
- Usuário pediu o plano e a documentação em 2026-11-30 ("Pode emitir um plano e documentar isso").
