---
change_id: NA-0215
title: Correção dos alertas npm de tar (alto, via @yao-pkg/pkg) e fast-xml-parser (moderado)
type: fix
status: merged
created_at: 2026-12-02T09:30:00-03:00
base_branch: master
base_sha: 890e9f0fb3243c6e58fb513ce42627cba5561af4
branch: fix/NA-0215-20261202-tar-fast-xml-parser-advisories
owner: Jeferson Quintana
planner: claude-code
risk: medium
issue: null
---

# NA-0215 — Alertas npm de tar e fast-xml-parser

## Contexto e situação anterior

Uma terceira leva de alertas bloqueou o check `dependencies` (e o PR #100) depois do NA-0214:
- `tar` 7.5.22: cerca de 20 alertas, altos, todos corrigidos só no tar 8. Ex.: GHSA-mhqm-9wj8-w7r4 (fuga por symlink) e GHSA-7c32-79xj-j3jp (esgotamento de recursos). O tar é usado só pelo `@yao-pkg/pkg`, ferramenta de build dos binários Linux/macOS do agente. Até o pkg 6.26.1, a versão mais nova, exige `tar ^7.5.7`.
- `fast-xml-parser` 5.12.0: moderado, GHSA-7cfw-w2rf-f3jc (ReDoS). É dependência direta do frontend (`^5.10.1`).

A política de auditoria exige zero vulnerabilidades e não tem mecanismo de exceção.

## Problema e objetivo

Zerar a auditoria com a menor mudança possível: `fast-xml-parser` 5.12.1, dentro da faixa, e override `@yao-pkg/pkg` → `tar` 8.0.5, restrito ao pkg.

## Escopo

- `package.json`: override aninhado `"@yao-pkg/pkg": { "tar": "8.0.5" }`.
- `package-lock.json`: tar 8.0.5, que dispensa dependências antigas do tar 7, e fast-xml-parser 5.12.1.

Fora do escopo: trocar ou atualizar o pkg, mudar código e regenerar os agentes da release.

## Critérios de aceitação

- [x] `npm audit` e `security:check` (com SBOM) sem vulnerabilidades.
- [x] pkg com tar 8 gera os binários Linux e macOS do agente, também com cache vazio, e o binário Linux executa.
- [x] Vitest e testes do agente sem regressão; CI verde.

## Estratégia técnica

Lock re-resolvido com o npm portátil 11.21.3. O pkg é validado gerando os binários com o cache existente e com `PKG_CACHE_PATH` vazio, o que força o download dos binários base do Node.

## Riscos e mitigações

- O override força uma versão major fora da faixa declarada pelo pkg (`^7.5.7`). Mitigação: build real nos dois alvos e com cache vazio. Se um build futuro do pkg falhar, o sintoma é falha de build, sem afetar o runtime. O override deve ser removido quando o pkg aceitar o tar 8.
- fast-xml-parser: atualização patch/minor na mesma major. Mitigação: testes do frontend.

## Matriz de testes e evidências

| Verificação | Estado |
| --- | --- |
| `npm audit` (11.21.3) | Ran: 0 |
| pkg com tar 8: Linux e macOS com cache; Linux com cache vazio, `--version` | Ran: PASS |
| `security:check` 0/0 com SBOM, Vitest 5067 PASS, agente `test:security` 19/19 | Ran |
| CI do PR | Ran: obrigatórios PASS na 3ª execução do `sonar-real` |
| `validate:sonar` local | Ran: BLOCKED pelo ambiente local (TLS lab real `TLS_LAB_LIVE_FAILED`, coletores incompletos); cobertura nova da mudança 100% (0 linhas) |
| Sonar local | Skipped (sem código de aplicação; `sonar-real` no CI) |

## Baseline

`master` `890e9f0f`: `security:check` FAIL (1 alto e 1 moderado).

## Rollback ou recuperação

Reverter o PR.

## Mudanças de escopo e decisões

O usuário escolheu "NA-0215 com override" em 2026-12-02, em vez de exceção revisada ou pausa.

## Aprovação

- Decisão: `GO_WITH_RISKS` (override major em ferramenta de build).
- Aprovado pelo usuário em 2026-12-02.
