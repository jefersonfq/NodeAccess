# NA-0216 — Registro da implementação

## Pedido e objetivo

Levar a correção do ws (NA-0214) à produção: agentes 2.1.1 regenerados e assinados, nova imagem do backend e deploy na VPS.

## Implementação

Base `341dc147e2e0495b70fe0587321e90b9996876f4`. Versão do agente 2.1.0 → 2.1.1 com o npm 11.21.3 (`package.json` do agente e uma linha do lock).

## Validação

Planned: testes, build assinado, `validate-agents`, CI e deploy.

## Recuperação

Estágio `rollback` do script de deploy (Compose do NA-0210) e reversão do PR.

## Pendências

- Build, validação e deploy.

## Diário de interações

### 2026-12-02T16:47:00-03:00 — Abertura

O usuário pediu para corrigir e atualizar a VPS. A frente foi aberta; o agente sobe para 2.1.1 porque usa o ws diretamente.
