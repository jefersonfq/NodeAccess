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
