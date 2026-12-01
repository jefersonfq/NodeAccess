# NA-0213 — Registro da implementação

## Pedido e objetivo

Destravar o merge do PR #100: o check `dependencies` passou a falhar por alertas npm publicados depois do último CI do master.

## Implementação

Base `80c5fd17d31dad51ce36c5e7ec56eb838bc543f3`. O override do glob em `package.json` foi para 14.0.7. O lock foi re-resolvido com o npm portátil 11.21.3 (`install --package-lock-only` e `update glob`) e `npm update cross-spawn`. Diff: `package.json` com 1 linha e `package-lock.json` com 8 linhas.

## Validação

Ran: `npm audit` 0 vulnerabilidades; `npm ci` PASS; `security:check` PASS (runtime/all 0/0, SBOM válido). O npm 11.11 local deixou o glob em 14.0.2 (override não propagado) e não gera SBOM; por isso foi usado o 11.21.3, como no NA-0206.
Ran: Vitest completo 5067 PASS / 0 falhas, depois do `prisma generate` (a primeira execução falhou com `Prisma.sql is not a function` porque o client não tinha sido gerado após o `npm ci` limpo; não teve relação com a mudança). Lint: nada a validar. Planned: CI.

## Recuperação

Reverter o PR restaura `package.json` e `package-lock.json` anteriores; sem banco, configuração ou artefato afetado.

## Pendências

CI remoto do PR; depois, atualizar o PR #100 (NA-0212) com o master e concluir o merge dele.

## Diário de interações

### 2026-12-01T13:30:00-03:00 — Abertura e correção

O usuário escolheu abrir o NA-0213. Os pacotes foram atualizados e a auditoria ficou limpa. Antes do `npm ci`, foi preciso corrigir a posse de `node_modules` com arquivos do root. Próximo passo: testes, PR, merge, e depois atualizar o #100.
