# NA-0211 — Registro da implementação

## Pedido e objetivo

O responsável perguntou se a assinatura do agente usa "um certificado tipo o do site" e pediu um
plano documentado do padrão de assinatura, com merge completo se couber.

## Implementação

Base `f85f63554b54a9806ac6d91ed2f125e45a05fc0d` (merge do NA-0210). Criados `plan.md` e
`docs/OPERATIONS-agent-signing-standard.md`; referências cruzadas no guia do instalador Windows e em
`docs/certificates/README.md`; NA-0210 registra merge e bloqueio do deploy completo.

## Validação

Ran: verificação da assinatura do MSI de 26/11 (`Valid`, editor/emissor privados, validade 2027-10-24);
leitura de `release-signing.mjs` e `AgentUpdates.ps1` para o efeito de rotação. `validate:change` e CI no PR.
Skipped: Sonar (somente documentação).

## Recuperação

Reverter o PR. Nada em produção, chaves ou artefatos foi alterado.

## Pendências

- Responsável: localizar PFX + senha + chave privada de release do NA-0206 **ou** decidir reemissão
  (com reinstalação manual dos agentes já instalados).
- Após o material: build assinado no Windows → `validate-agents` → imagem backend `2.2.0-na0210.1` →
  deploy NA-0210 na VPS.
- Melhoria futura (outro Change ID): `publisherThumbprint` como lista, para rotação sem reinstalação.

## Diário de interações

### 2026-11-30T15:30:00-03:00 — Plano e padrão documentados

Pedido: plano e documentação do padrão de assinatura; merge completo se couber. Ação: PR #98 (NA-0210)
mergeado após CI verde (`f85f6355`), master sincronizado, frente NA-0211 aberta com plano e guia
operacional. Próximo passo: responsável confirma a decisão e informa se localizou o material.

### 2026-11-30T16:10:00-03:00 — Validação independente

Validador independente: PASS_WITH_WARNINGS (afirmações conferem com `build-msi.ps1`, `release-signing.mjs`, `AgentUpdates.ps1`, `prepare-agents.mjs` e com os `.cer` públicos; sem segredos; escopo conforme plano). Avisos corrigidos: nome `release-trust.json`, thumbprint esperado fixado a partir do certificado público (não do PFX), senha removida em `finally`, padrão marcado como proposto até a confirmação, comando `validate-agents` explícito, chave de release descrita como assinatura do manifesto. Corpo do PR ajustado ao modelo de governança.
