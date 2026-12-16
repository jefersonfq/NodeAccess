# NA-0223 — Sonar reprovado em 2026-12-16

Estado: **ADIADO PARA FECHAMENTO DE VERSÃO**, por decisão do usuário de14/12.
Incremento15/12: UI administrativa, configuração cifrada em Integration, endpoints,
fonte dinâmica e invalidação transacional de sessão adicionados à revisão acumulada.
23checksUI+21infra/app+6protocolo PASS no laboratório17c8cbab15f99d47; testes focais,
lint/typecheck/build executados. Não substituem Sonar/cobertura integral do candidato final.
`npm run validate:sonar` não executado nesta frente. Nenhum gate/cobertura integral aprovado.
Código piloto e validações locais descritos em ../changes/2026/12/NA-0223-radius-login/implementation.md.
Candidato/fingerprint em integration-validation.json da frente; análises anteriores não validam este código.
Antes de fechar versão: consolidar candidato, revisar evidências/hash, resolver falhas aplicáveis
e executar Sonar integral preservando regras/thresholds e revisão independente.

2026-12-14T19:09:53-03:00: laboratório com persistência real PASS (20checks+6protocolo,158migrations,cleanup). Novo tooling no worktree; nenhuma alteração adicional runtime. Sonar permanece PENDENTE no fechamento da versão; evidência em NA-0223/fullstack-validation.json.

2026-12-14T19:40:00-03:00: Chromium real11checksPASS+20infra/app+6protocolo;build/lint/guards/catalogPASS. Novo tooling/browser e renovação de revisãoidentity. AchadoUX NA-0223-UX-01 aberto; causa pendente. Sonar não executado/aprovado: manter pendência de versão.

2026-12-15T11:12:22-03:00: correção api.ts para401tardio semtokens apóslogout. Baseline3FAIL/2PASS→10focaisPASS;55adjacentes préviosPASS;13browser+20infra/app+6protocoloPASS. Lint/buildPASS. Sonar não executado: revisão acumulada obrigatória no candidato de fechamento.

2026-12-15T23:41:29-03:00: RadSec/mTLS, failover, recuperação e histórico implementados no worktree. 31 browser + 22 infra/app + 6 protocolo PASS; backend 185 e rodada focal 18 sobreposta; frontend 18 PASS; lint/typecheck/build PASS. Revisar acumulado no candidato de versão. Sonar PENDENTE, não executado/aprovado. Evidência: NA-0223/resilience-validation.json.

## Validação Sonar solicitada — 2026-12-16T01:03:51-03:00
Usuário autorizou executar agora, verificando disponibilidade e economizando contexto.
API local confirmou UP antes do gate. Uma execução integral no worktree da NA-0223,
base/HEAD 888474f73ca0e9010fd7697834d71caef47f6ff9, árvore com alterações locais;
fingerprint 2bb94e82c323b4e0f5b49e31490d5546ab18882e07f89b04e3877110df78b7f7.
Resultado FAIL, análise verificada 2e1a08bb-63c9-4a7f-bbe7-b693bc04593b; Quality Gate ERROR.
Sonar new_coverage 78,7% (mínimo 80%), 8 achados não revisados e REVIEW_SOURCE_CHANGED.
Cobertura local do diff 39,3% com coleta incompleta; comparação relativa à base Git,
distinta do período PREVIOUS_VERSION do Sonar. Não tratar os percentuais como equivalentes.
Vitest: 5373 PASS, 0 FAIL, 206 skipped. Node/V8: 1220 PASS, 2 FAIL, 12 skipped.
Falhas: TypeDoc/minimatch (mini.matchOne ausente; postinstall compatível ainda não aplicado
neste node_modules), timeout da fixture tools/frontend/sonar-baseline.test.mjs e
terminal Vault: imagem de teste sem pacote radius, impedindo iniciar a API.
Diagnóstico focal posterior: TypeDoc reproduziu falha; fixture frontend passou isoladamente.
Essa repetição focal não aprova a suíte integral nem apaga o timeout original.
Tooling Sonar PASS; demais 15 harnesses browser retornaram saída zero; terminal Vault FAIL.
Sem mudança no código, baseline, thresholds ou regras; sem nova execução integral.
Evidências: sonar-validation-20261216.json e docs/sonarqube/NA-0223-validation.md;
logs privados .tmp/NA-0223/sonar-20261216.log e sonar-focal-*.log no projeto canônico,
relatórios privados .sonar-reports/validation-1797391561736-d0247a26-e056-486e-89bd-323d55c6db66 no worktree.
Próximo: corrigir ambiente/dependências da imagem, diagnosticar cobertura e revisar individualmente
os 8 achados e evidências invalidadas; testes focais antes de novo gate consolidado.
Estado LOCAL_WIP com bloqueios de qualidade; homologação humana/publicação continuam pendentes.

### Achados desta análise — decisão pendente

| Chave | Regra | Arquivo:linha | Mensagem | Estado |
|---|---|---|---|---|
| 7f329fa3-9dc7-491e-b0ea-6aa6082f3fa8 | typescript:S4790 | apps/backend/src/modules/auth/radius-client.ts:32 | Make sure this weak hash algorithm is not used in a sensitive context here. | Contexto TLS revisado; reconciliação pendente |
| 939ffd3f-99cc-477b-834c-e4f00613d3a7 | javascript:S3403 | tools/radius/browser-cases.mjs:182 | Remove this "===" check; it will always be false. Did you mean to use "=="? | Corrigido no candidato; reanálise pendente |
| 97dffe2f-5367-4038-afb3-531a616d98ff | javascript:S8786 | tools/radius/fullstack-lab.mjs:122 | Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking. | Corrigido no candidato; reanálise pendente |
| 48fa8f9c-aecc-4dd1-998a-b93490259b3e | javascript:S5443 | tools/radius/fullstack-lab.mjs:148 | Make sure publicly writable directories are used safely here. | Corrigido no candidato; reanálise pendente |
| d613181b-ea77-4676-ac41-4e169775a2eb | javascript:S5443 | tools/radius/fullstack-lab.mjs:148 | Make sure publicly writable directories are used safely here. | Corrigido no candidato; reanálise pendente |
| 8982cb34-ba26-475d-92bd-31c8c7e39ac4 | javascript:S4036 | tools/radius/lab.mjs:27 | Make sure the "PATH" variable only contains fixed, unwriteable directories. | Corrigido no candidato; reanálise pendente |
| a82c1fc9-327c-4cea-816b-4ca6495775ca | javascript:S4036 | tools/radius/lab.mjs:60 | Make sure the "PATH" variable only contains fixed, unwriteable directories. | Corrigido no candidato; reanálise pendente |
| 1909f732-7dd9-44fd-ad29-6f96385c569f | javascript:S4036 | tools/radius/tls-fixture.mjs:8 | Make sure the "PATH" variable only contains fixed, unwriteable directories. | Corrigido no candidato; reanálise pendente |

Evidência por achado (chave, linha, sourceHash, mensagem): [sonar-validation-20261216.json](../changes/2026/12/NA-0223-radius-login/sonar-validation-20261216.json). Baseline accepted-findings.json não alterada.

## 2026-12-16T01:48:25-03:00 — Correções de qualidade e TLS operacional autorizados
Pedido: resolver bloqueios para finalizar a frente. Usuário aprovou explicitamente TLS
operacional obrigatório e UDP exclusivamente laboratorial após revisão independente S4790.

**LOCAL_WIP — correções preparadas; Sonar final ainda não aprovado.**
Por decisão explícita de16/12, operação exige RadSec/mTLS; UDP existe só em laboratório
NODE_ENV=test com ativação explícita e lista limitada de endpoints próprios, sem curingas.
Legacy UDP permanece ativo/bloqueado até migração; nunca libera fallback local/LDAP.
Backend151focais PASS, coleta focal180PASS/1liveopt-inSKIP, UI60PASS, revisão independente62PASS
(rodadas sobrepostas). Lint/typecheck/build PASS. Laboratório 2b3dbf67064fbbef: 31UI+22infra/app+
6protocoloPASS; TLSdireto5PASS; Vault13PASS com fonte inalterada/cleanup.
Projeção de cobertura do diff87,79% é diagnóstica, não gate. Último Sonar integral segue FAIL.
Preparadas somente renovação individual SQ-0165 e revisão contextual MD5; nada aplicado no servidor.
Próximo: autorização para commit local do candidato, conferência exata/reconciliação das revisões
e um gate consolidado no SHA final. Reconcile exige checkout rastreado limpo; não contornar.
Código somente no worktree .tmp/NA-0223-radius-worktree, base888474f73ca0e9010fd7697834d71caef47f6ff9.
Sem commit/push/PR/merge/publicação ou homologação humana até este registro.

Correções: postinstall TypeDoc existente aplicado somente ao node_modules; overlay radius
no harness Vault com lockfile verificado/read-only; PATH resolvido por helper confiável,
regex limitada, tmpfs privado e espera assíncrona correta nos runners RADIUS. Coletor passa
a executar laboratório real opt-in, obrigatório no gate, com builds atuais, V8 de URLs reais
e persistência do relatório completo. Nenhuma cobertura dist foi reatribuída a TypeScript.
Novo radius-transport-policy bloqueia UDP antes de encode/socket fora do perfil sintético;
admin save/test também validam endpoints; parser mantém leitura segura do legado. UI TLS/2083
por padrão, aviso de migração e diagnóstico UDP operacional bloqueado. Atualizados PT/EN,
testes e procedimento operacional; sem mudança no terminal/SSH de produto.
Revisões individuais em sonar-source-review-20261216.md, sonar-md5-review-20261216.md
e sonar-fixes-review-20261216.md. Baselines preparadas somente no worktree, sem alterar
regras, exclusões, thresholds ou estado do servidor. MD5 não foi declarado seguro em geral.
Falhas preservadas: primeiro Vault com overlay passou13checks mas foi invalidado por mudança
simultânea de testes; repetição final run-3suL1n PASS/cleanup/fingerprintigual. Primeiro liveV8
foi cancelado antesDocker após decisãoTLS; execução ae1d33d49916387d passou, mas só persistiu
resumo. A persistência foi corrigida e relatório completo renovado no run 2b3dbf67064fbbef.
Timeout frontend anterior passou isoladamente, sem aumento de prazo. Não repetimos gate integral
durante o diagnóstico. Testes opt-in ignorados em rodadas focais não são apresentados como execução live.
Limites: laboratório com perfilNODE_ENV=test; TLS real também testado em modo production nos testes
focais; PKI e homologação humana do ambiente de destino continuam pendentes. Não instalar operação
em modo de teste para contornar TLS. Logs/evidências privados ficam em .tmp; nenhum segredo nos docs.


Sete achados de tooling corrigidos no candidato, aguardando reanálise. S4790 revisado individualmente após TLS obrigatório: proposta count=1, sem aplicação no servidor. O gate anterior FAIL permanece histórico válido; não confundir projeção de cobertura com aprovação.
