# NA-0215 — Registro da implementação

## Pedido e objetivo

Terceira leva de alertas npm bloqueou o #100; o usuário escolheu corrigir com override do tar dentro do pkg.

## Implementação

Base `890e9f0fb3243c6e58fb513ce42627cba5561af4`. Override aninhado `@yao-pkg/pkg` → `tar` 8.0.5 e fast-xml-parser 5.12.1, com o lock re-resolvido pelo npm 11.21.3. Diff: `package.json` +3; `package-lock.json` +14/−67, porque o tar 8 dispensa dependências do tar 7.

## Validação

Ran: `npm audit` 0. `npm ci` PASS, com `tar@8.0.5 overridden`. pkg com tar 8 gerou os binários Linux e macOS. Com `PKG_CACHE_PATH` vazio, baixou os binários base (`Fetching base Node.js binaries`) e gerou o Linux, e o executável respondeu `NodeAccess Agent 2.1.0`. Os binários de teste ficaram em `.tmp/NA-0215/pkg/` e não são artefatos de release.
Ran: `security:check` PASS (runtime/all 0/0, SBOM válido); Vitest completo 397 arquivos/5067 testes PASS (34 arquivos dependentes de MySQL pulados localmente); agente `test:security` 19/19. Planned: CI.

## Recuperação

Reverter o PR restaura `package.json` e o lock; nenhum artefato de release foi alterado.

## Pendências

- Remover o override quando o `@yao-pkg/pkg` aceitar o tar 8.
- A produção segue com ws 8.22.0 (NA-0214). Nova imagem e agentes regenerados dependem de decisão do responsável.

## Diário de interações

### 2026-12-02T09:30:00-03:00 — Abertura e validação do pkg

O usuário escolheu o override. O lock foi atualizado com audit 0 e o build real do pkg com tar 8 foi validado. Próximo passo: testes, PR e merge.

### 2026-12-02T12:00:00-03:00 — CI, Sonar e merge

- **`sonar-real` no CI do PR #103:** três execuções no mesmo SHA `748b66a6f`.
  - 1ª: falhou nos testes Node e no laboratório TLS.
  - 2ª: falhou no harness de navegador `terminal` e no pipeline de cobertura.
  - 3ª: PASS.
  - Os testes unitários (5090) e o gate do Sonar estiveram verdes em todas. As falhas mudaram de lugar a cada execução e não envolvem tar nem fast-xml-parser.
- **`validate:sonar` local (wrapper privado, base `890e9f0f`):** falhou por ambiente.
  - O laboratório TLS real deu `TLS_LAB_LIVE_FAILED`, e os coletores Vitest e de navegador ficaram incompletos.
  - O gate local acusou `new_coverage` 71,4%, sobre o período desde 2026-11-03, efeito da coleta incompleta.
  - A cobertura do código novo desta mudança é 100% (0 linhas). Fica registrado como bloqueio do ambiente local, não como aprovação.
- **Merge:** `cc1f2c6488db7593d2b3d11377713d98f99223a6`.
- **Pendência:** investigar a instabilidade dos harnesses `vault-sites`/`terminal` e do laboratório TLS em frente própria.
