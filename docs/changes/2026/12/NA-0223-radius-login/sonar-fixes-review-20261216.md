# NA-0223 — Revisão independente das correções de qualidade

Data: 2026-12-16, America/Sao_Paulo. Base: `888474f73ca0e9010fd7697834d71caef47f6ff9`.
Estado: candidato local sem commit; nenhuma transição de ocorrência Sonar realizada pelo revisor.

## Parecer

**GO condicionado para consolidação; fechamento de qualidade ainda pendente.** As
correções inspecionadas mantêm regras e thresholds. TLS é obrigatório na operação;
UDP está restrito ao laboratório explícito. A revisão individual dos manifestos e
os 62 testes focais independentes estão em `sonar-md5-review-20261216.md`. A revisão
de SQ-0165 e das correções de tooling está em `sonar-source-review-20261216.md`.

O perfil laboratorial exige NODE_ENV=test, opt-in e allowlist exata. Isso não equivale
a proteção contra um operador que configura deliberadamente uma implantação como
laboratório. Produção/desenvolvimento recusam UDP mesmo com flags habilitadas; testes
independentes confirmaram recusa antes de datagrama e configuração herdada mantendo
o bloqueio de login. O laboratório integrado usa NODE_ENV=test: sua aprovação não
deve ser descrita como implantação de produção. A justificativa S4790 vale para o
contrato operacional TLS autenticado, sem declarar MD5 seguro genericamente.

## Evidência examinada

- Execução `.tmp/radius-v8-final-IunBJF/execution.json`: exit 0, início
  2026-12-16T04:27:39.890Z e término 04:39:12.744Z; fingerprint registrado antes/depois
  idêntico `1bef11a2817ac86ec02a76edd03609ab90c86242bb785078fa756959b5625615`.
- `live.log`: três testes Node aprovados, sem skips; laboratório fullstack
  `ae1d33d49916387d` com resumo passed=true e cleanupVerified=true. O teste exige
  fases normal/outage/admin/resilience aprovadas, além do transporte TLS separado.
- Leitura independente dos 16 arquivos V8 brutos confirmou execução dos workers
  reais `tools/radius/*` e dos módulos compilados radius-client, resilient-client e
  transport-policy sob suas URLs `dist/*.js`, sem reatribuição artificial a TypeScript.
- `full-inventory-conversion.json`: projeção reporta sucesso para inventário de 1197
  arquivos, sem anomalias ou URLs TypeScript atribuídas. Isso não é o percentual
  agregado de cobertura nem aprovação de gate.
- `.tmp/radius-tls/8c6d35c32a443821.json`: passed/cleanupVerified verdadeiros, cinco
  verificações TLS e seis verificações de protocolo aprovadas. Hashes registrados
  de lab.mjs/lab.test.mjs conferidos com fontes atuais. Transporte mTLS aceita e
  rejeita credenciais, recusa hostname incorreto, permite secundário após falha
  técnica e não tenta secundário após Reject. O relatório declara corretamente
  nodeAccessLoginIntegrated=false: teste direto do transporte não prova MFA/login.

## Lacuna encontrada e condições para encerramento

O objeto fullstack completo de `ae1d33d49916387d` não foi persistido: o teste importa
runFullstackLab, enquanto a escrita de JSON estava somente no ramo CLI. A busca no
worktree e no checkout canônico não encontrou o arquivo informado inicialmente.
Portanto não foi possível conferir seus 24 hashes diretos, inventário fonte/build
ou detalhes de cada check. Não reconstruir esse relatório retrospectivamente nem
atribuir à execução atual os hashes do relatório histórico `43092f8d6e2fb913`.

### Lacuna encerrada por nova execução — 2026-12-16, após 01:46:35-03:00

Nova execução CLI persistiu o relatório completo
`.tmp/radius-fullstack/2b3dbf67064fbbef.json`: PASS, 22 verificações de aplicação/infra,
31 Chromium (7 normal, 8 outage, 8 admin, 8 resilience), 6 protocolo UDP, 158 migrações
e cleanupVerified=true. Todos os browsers foram fechados. Não se trata de reconstrução
do relatório perdido: é uma execução posterior, de 04:43:06 a 04:46:35Z.

Recalculados independentemente sobre os arquivos atuais: 24/24 hashes diretos iguais;
inventário de 1507 fontes igual a
`0be05bec079b6b2c65bb106012eb4c50387f39a20f7eab3df8d2499523065484`;
218 arquivos de build frontend iguais a
`13f9854f438dc7c026400d582d4169581502756f4749961249fbc1630b5d2dbe`.
O executor `.tmp/radius-fullstack-final-zSmseW/execution.json` registra fonte e os três
builds (shared/backend/frontend) inalterados antes/depois. Inspecionada também a nova
persistência do objeto retornado em fullstack-lab.test.mjs, antes das asserções, com
arquivo modo 0600. Sua integração será reexecutada pelo collector no gate final.

Vault `.tmp/NA-0203/site-terminal-real/run-3suL1n/result.json`: status passed, 13
verificações, sourceChanged=false, cleanup=true e fingerprint antes/depois idêntico
`61586a3f86b9986774952ee9b47a1f7db95fc2c1c0ce1e7cf52966db453ae60e`.
Preservam-se os limites do próprio harness: dependências JS montadas com lockfile
verificado, sem certificar imagem empacotada; TLS de fixture aceito pelo browser;
enrollment/Windows Hello e gesto físico não certificados por esse teste.

**Candidato concreto apto à solicitação de autorização de commit local**, sem afirmar
fechamento da frente. Permanecem pendentes cobertura agregada aplicável, autorização
de commit, reconciliação individual com nova análise exata/checkout limpo e
validate:sonar completo. Nenhum desses itens foi aprovado implicitamente por este
parecer. O gate anterior continua falho até renovação; a aprovação humana de produto
e qualquer publicação permanecem separadas.
