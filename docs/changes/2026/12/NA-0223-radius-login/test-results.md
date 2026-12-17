# NA-0223 — Resultados de validação

## Resiliência e RadSec — 2026-12-15T23:41:29-03:00
**LOCAL_WIP — recuperação segura, servidor secundário, histórico e RadSec/mTLS implementados e validados localmente.**
Base 888474f73ca0e9010fd7697834d71caef47f6ff9; branch feature/NA-0223-20261214-radius-login;
código isolado em .tmp/NA-0223-radius-worktree, preservando SFTP no projeto principal.
Run 43092f8d6e2fb913: 31 checks navegador + 22 aplicação/infra + 6 protocolo PASS;
FreeRADIUS, MySQL, Redis e Chromium reais; 158 migrations e limpeza confirmada.
Backend: 185/185 em 12 arquivos; depois 18/18 focais do serviço administrativo (com sobreposição).
Frontend: 18/18; lint, typecheck e build PASS. Cinco capturas finais conferidas.
Evidências em resilience-validation.json e revisão independente em resilience-review.md.
Sem commit, publicação ou homologação humana. Sonar pendente somente no fechamento da versão.

- Recuperação exige conta break-glass validada, senha e TOTP de uso único no Redis; configuração
  corrompida mantém login comum bloqueado até ativar configuração válida, inclusive após salvar desativada.
- Secundário compartilha transporte/credenciais e só atende indisponibilidade técnica; Reject, Challenge
  e falhas de segurança não causam failover. Limites de concorrência compartilhados entre login e diagnóstico.
- Histórico operacional por tenant: até 90 tentativas/7 dias, sem usuário, senha, endereço ou PEM;
  Redis best effort, não substitui auditoria durável. Espera de registro limitada a 100 ms por tentativa.
- RadSec com TLS mínimo 1.2, CA/nome do servidor e certificado de cliente validados; material cifrado,
  sem downgrade para UDP. Frames inválidos/truncados e falhas de certificado são recusados.
- UI em Integrações cobre TLS, secundário, recuperação e histórico em PT/EN, desktop/mobile.
  Correções necessárias: porta com rótulo genérico, histórico traduzido, estado de recuperação em aviso.
- Configuração cifrada limitada aos 65535 bytes do campo TEXT antes de gravar/transacionar.
- Limites: destino IPv4 privado/loopback, uma conexão TLS por consulta; sem pooling, TLS-PSK,
  CRL/OCSP configurável, JIT ou accounting. Homologar PKI e operação do ambiente antes de produção.

Falhas intermediárias preservadas: fixture FreeRADIUS precisava proto=tls; CA gerada pelo
OpenSSL local duplicava BasicConstraints. Corrigidos listener e configuração explícita da PKI,
com verificação da cadeia antes do Docker. Sem relaxar validação de certificados.
Rodada direta RadSec 21c56dd6fc1ae7de: 5 TLS + 6 UDP PASS, cleanup=true. Seu campo histórico
nodeAccessLoginIntegrated=true era incorreto (callback de transporte); não prova login integrado.
O run final completo acima prova login real com MFA. Metadado corrigido no runner para futuras rodadas.
Rodada focal 61d44c985399d0b7: 7 checks browser + 6 UDP PASS; substituída para aceitação pelo run final.
Revisão independente executou 36 testes adicionais (sobrepostos). Não somar rodadas como testes únicos.
Sonar não executado; terminal/PTY não aplicáveis (sem mudança no terminal/transporte SSH).
Fluxos alterados não mapeados no manifest do manual; gates de build aplicáveis passaram.


## Incremento administrativo — 2026-12-15

Run completo17c8cbab15f99d47: **23navegador+21infra/app+6protocolo PASS**,158migrations,
cleanupPASS. Configuração cifrada no banco e por arquivo, diagnóstico real, MFA,
permissão administrativa, desativação/revogação e recuperação. Backend: rodadas108/46/11
PASS com sobreposição; frontend9PASS e repetição independente9PASS. Lint/typecheck/buildPASS.
Ver [evidência administrativa](admin-validation.json) e [revisão independente](admin-review.md).
Falhas anteriores de acessibilidade e captura mobile preservadas no implementation.md.
LOCAL_WIP, sem homologação/publicação; Sonar no fechamento. Histórico abaixo pertence
aos incrementos indicados e não substitui a evidência mais recente.

## Laboratório inicial (histórico)

Estado: validação local do laboratório, não da integração de login. Sem commit.
Branch feature/NA-0223-20261214-radius-login, base 888474f73ca0e9010fd7697834d71caef47f6ff9.

| Verificação | Resultado |
| --- | --- |
| Testes Node do harness | 6 PASS |
| Sintaxe Node | 2 arquivos PASS |
| Protocolo real | 6 PASS |
| Rede internal / sem portas publicadas | PASS |
| Cleanup containers/rede/credenciais | PASS |
| Login NodeAccess / MFA / tenant | Não implementado/testado |
| Sonar | Adiado para fechamento de versão |

Run final: ebad86764e2494da, 2026-12-14T21:27:39.568Z até 2026-12-14T21:27:56.243Z. Relatório privado:
`.tmp/NA-0223-radius-worktree/.tmp/radius-lab/ebad86764e2494da.json`.

Fontes validadas:
- lab.mjs: 316d03097052bed59ca3fd977b090ff09c6fa736b2babb3e0da0e0d68b1db815
- lab.test.mjs: be38b6a402af7ecc83c53e9d5f2775e2d1ddf18acdbd249bdaf9925a5d23767b

Comandos no worktree: `node --test tools/radius/lab.test.mjs`, `node --check` para
ambos arquivos, `NODEACCESS_RADIUS_LAB=true node tools/radius/lab.mjs`.
Os resultados pertencem ao worktree; não foram executados no checkout principal.

Falhas anteriores e limites: ver implementation.md. Sem afirmação de latência de
produção, login integrado ou homologação. Imagem e instruções de repetição no
`tools/radius/README.md` do worktree.

## Integração backend — 2026-12-14T18:49:42-03:00

Baseline40PASS. Candidato236/236PASS/17arquivos; Node harness6PASS; ESLint e backend
typecheckPASS; diffcheckPASS. Artefatos privados do worktree: radius-regressions-final.log,
radius-final-static.log e radius-live-login-candidate.log em .tmp/.
Live final0038201ad6d480e3:1testeVitest com6casos protocolo e6verificações aplicação,
HTTP+FreeRADIUS+TOTP reais e persistência/Redis/rate-limit sintéticos. CleanupPASS.
Relatório .tmp/NA-0223-radius-worktree/.tmp/radius-login/0038201ad6d480e3.json.
Hash de fontes e fingerprint: integration-validation.json. Revisor independente examina
escopo/hashes separadamente. Não confundir 1teste live com seis testes unitários adicionais.

Falhas intermediárias preservadas em implementation.md. Login RADIUS agora tem prova
HTTP de laboratório, não homologação de instalação com DB/Redis reais. Sonar pendente.

## Persistência real — 2026-12-14T19:09:53-03:00

Run `d55f3ea408171a3e`: **PASS**,20verificações aplicação/infra+6protocolo,158migrations
em banco vazio. Entradas: server.ts real+Prisma+Redis+FreeRADIUS, HTTP TCP, nenhum mock.
[Relatório sanitizado e hashes](fullstack-validation.json); [revisão independente](fullstack-review.md).
MFA, refresh sem rotação, revogação, bloqueio, inelegibilidade/trial, rate limit e recuperação
com portaRADIUS indisponível passaram. Cleanup confirmou remoção de todos os recursos próprios.
Sintaxe3/ESLint3/typecheck/opt-inPASS; harness6PASS.18hashes aplicação/dependências iguais
à evidência236PASS anterior (não repetir como nova execução). Sonar e homologação pendentes.
Histórico de três falhas do harness e correções no implementation.md; todas comcleanuptrue.

## Navegador real — 2026-12-14T19:40:00-03:00

Run7a585b4bdf266b95: **checksPASS / avaliação com ressalvas**.11checksChromium,20infra/app,
6protocolo e158migrations;cleanuptrue. Build frontendreal+vue-tscPASS,lint/sintaxe3PASS,
catálogo9PASS,guardsproxy6 e estático4PASS.8capturas mascaradas inspecionadas.
[Relatório/hashes](browser-validation.json),[parecer](browser-review.md),
[revisão do catálogo](security-catalog-review.md).
Achado NA-0223-UX-01: aviso de expiração após logout válido; revogação e storagevazio
confirmados. Causa não confirmada; reproduçãofocal pendente. Não declarar UX sem avisos.
Históricos8ace... (capturaMFAprematura) e bab... (anteriorTMPDIRworkspace) preservados.
Sem homologação humana/mobile/produção; Sonar pendente no fechamento.

## NA-0223-UX-01 — 2026-12-15T11:12:22-03:00

Baseline3FAIL/2PASS reproduziu aviso401tardio apóslogout. Correção mínimaapi.ts:
10/10focaisPASS;55adjacentesPASS na rodada anterior62com7focais (não suiteúnica65).
Lintapi/test/worker e buildfrontendvue-tsc+vitePASS. Run218b5399e899e340:
13browser+20infra/app+6protocoloPASS;158migrations;cleanupPASS. Nos2fluxos, GETreal
retido foi liberado apóslogout204/storagevazio/Redisrevogado e retornou401 semevento
ou aviso de expiração.2capturaslogout inspecionadas;9geradas.
[Relatório/hashes](logout-validation.json),[revisão](logout-review.md).
Limite: não resolve refreshjáemcurso nem todas as corridas com novologin.
Sem homologação humana/produção; Sonar permanece pendente para fechamento.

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


## 2026-12-16T03:02:40-03:00 — Gate do commit be856a938
Testes e cobertura PASS; Sonar FAIL. Vitest5471/0falhas/206skip, Node1225/0falhas/12skip,
18harnesses browser PASS; diff87,774%, Sonar85,0%. Evidência sonar-postcommit-20261216.json.
Bloqueios: S3403 do harness e capability de reconciliação MD5. Focal corretivo e novo
gate pendentes; não reclassificar esta execução após correções.

## 2026-12-16T03:06:00-03:00 — Correção S3403 validada e candidato reconsolidado
Lint focal PASS. Laboratório321185860174ddd9 PASS:22checks infra/app,31checks browser
em4fases e6protocolo; cleanupVerified=true. Hash do harness atual coincide com relatório.
Log privado .tmp/NA-0223/browser-status-focal.log. Revisor independente aprovou diff
e helper v2 condicionado: só aplicar revisão MD5 após novo gate com testes/cobertura PASS,
sem achados inesperados e único bloqueio MD5; ator temporário restrito, cleanup finally,
scan fresco e validação de SHA/fingerprint/LCOV imutáveis. Nenhuma mutation executada ainda.
Commit corretivo local dentro da autorização vigente; novo gate integral obrigatório no
SHA resultante. Gate be856a938 permanece FAIL histórico. Sem push/PR/merge/publicação.
