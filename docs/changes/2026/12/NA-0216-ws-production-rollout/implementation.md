# NA-0216 — Registro da implementação

## Pedido e objetivo

Levar a correção do ws (NA-0214) à produção: agentes 2.1.1 regenerados e assinados, nova imagem do backend e deploy na VPS.

## Implementação

Base `341dc147e2e0495b70fe0587321e90b9996876f4`. Versão do agente 2.1.0 → 2.1.1 com o npm 11.21.3 (`package.json` do agente e uma linha do lock). Commit `4ddab68a7`.

Build Windows isolado a partir de `git archive 4ddab68a7` (`sourceDigest` `10ed8d84…edea7`, igual ao do WSL), mesmo script aprovado do NA-0212 com staging `agent-build-NA0216`; cópias privadas apagadas ao final. MSI SHA-256 `E2A61924391D7DFB534853829A1FC159A4555DE746271FE5AE6643CACC4E48EC`. `prepare-agents` importou o Windows e reconstruiu Linux/macOS (2.1.1, ws 8.23.1 embutido).

## Validação

Ran: `npm audit` 0; agente `test:security` 19/19; Vitest 397 arquivos e 5067 testes PASS (34 arquivos MySQL pulados). `Get-AuthenticodeSignature` `Valid` no EXE, bandeja e MSI com o editor `96F033F1E4ABC769E7B3FBEA6F2687281633A8D8` e carimbo de tempo. `validate-agents` PASS com a chave de release atual. CI do PR #104: obrigatórios PASS; validação independente PASS em `439fb3463`. Merge `e92068a04caf7b418bbe6b419b0423d75e8d2818`; árvore idêntica à HEAD testada.

Deploy em 2026-12-02 (operação `/opt/nodeaccess/maintenance/NA-0216-deploy-202612021655`): imagem `nodeaccess-backend:2.2.0-na0216.1` `sha256:f79b855e5d9d0d7e90f844a854e0edc44104ef26570abbc17acd18ed7646d6a1` (agente 2.1.1, ws 8.23.1). Preflight, backup (dump 2,9 MB) e apply PASS; só `api` e `ssh-gateway` trocados; frontend, mysql, redis e guacd não recriados. `/health/ready` público `ok` com a versão `2.2.0-na0216.1`; `/api/v1/agents/downloads` e o manifesto de atualização Windows anunciam 2.1.1 com o SHA-256 do MSI acima.

## Recuperação

Estágio `rollback` do script de deploy (Compose do NA-0210) e reversão do PR.

## Pendências

- Homologação: confirmar que um agente de teste instalado (pacote do NA-0212) atualiza sozinho para 2.1.1.
- Imagem anterior `2.2.0-na0210.1` mantida na VPS para rollback.
- Sonar local não executado: só muda a versão do agente; `sonar-real` roda no CI.

## Diário de interações

### 2026-12-02T16:47:00-03:00 — Abertura

O usuário pediu para corrigir e atualizar a VPS. A frente foi aberta; o agente sobe para 2.1.1 porque usa o ws diretamente.

### 2026-12-02T17:20:00-03:00 — Agentes 2.1.1

Testes passaram; build assinado e importação concluídos com assinatura e manifesto válidos. Próximo passo: PR, merge e deploy.

### 2026-12-02T17:25:00-03:00 — Merge e deploy

PR #104 mergeado; deploy na VPS concluído com health ok e manifesto 2.1.1. Registro neste PR de documentação, junto com o status do plano do NA-0212.
