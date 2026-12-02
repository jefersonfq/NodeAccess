# NA-0214 — Registro da implementação

## Pedido e objetivo

Novos alertas altos (ws e minimatch) voltaram a bloquear o `dependencies` logo após o NA-0213.

## Implementação

Base `25fe4258593b5140e2916e95be716dff0a5b30e4`. Override do minimatch passou para 11.0.10. Lock re-resolvido com o npm 11.21.3: ws 8.23.1 e minimatch 11.0.10. Diff: `package.json` com 1 linha; `package-lock.json` com 11+/11-.

## Validação

Ran: `npm audit` 0; `npm ci` PASS, com o patch de compatibilidade do TypeDoc aplicado; `security:check` PASS (runtime/all 0/0, SBOM válido). Vitest completo: 397 arquivos e 5067 testes PASS; 34 arquivos dependentes de MySQL pulados localmente. `npm run test:security -w apps/agent`: 19/19, incluindo a integração WebSocket do agente. Planned: CI.

## Recuperação

Reverter o PR restaura `package.json` e o lock; sem banco, configuração ou artefato afetado.

## Pendências

- Produção roda backend e agentes com ws 8.22.0. Corrigir em produção exige nova imagem e agentes regenerados (o `sourceDigest` inclui o lock), o que pede decisão do responsável.
- O `upgrade-restore` não obrigatório falha por conflito do OpenSSL no Alpine (registrado no NA-0213).

## Diário de interações

### 2026-12-01T15:00:00-03:00 — Abertura

O #100 foi bloqueado por novos alertas. A frente foi aberta seguindo a decisão do NA-0213 e o lock foi atualizado com audit 0. Próximo passo: testes, PR e merge.

### 2026-12-01T22:30:00-03:00 — Merge

Checks obrigatórios do PR #102 passaram. O `sonar-real` falhou uma vez no harness `vault-sites`, que já tinha falhado de forma intermitente no #99, e passou na nova execução sem mudança. Merge `890e9f0fb3243c6e58fb513ce42627cba5561af4`. Os checks não obrigatórios `upgrade-restore` (OpenSSL do Alpine) e `native-agent` macOS (timeout) continuam como no NA-0213. Registro feito na branch do NA-0212.
