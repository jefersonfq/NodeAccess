# NA-0223 — Registro da implementação

## Resumo atual

**Diagnóstico dos harnesses consolidado; focais PASS, novo gate integral pendente.**
O candidato BCC teve CI aprovado (17 PASS/1 SKIP), mas gate local FAIL por um
cenário Vault e pela fase administrativa RADIUS. Scanner/gate Sonar e 18 harnesses
browser passaram; isso não anula as falhas dos coletores Vitest/Node.
A causa original não foi estabelecida nem reproduzida isoladamente. A alteração
atual acrescenta somente diagnóstico sanitizado: cenário/etapa, estados booleanos,
categorias permitidas de erros e status HTTP, sem corpos, tokens, URLs ou mensagens
arbitrárias. Nenhum código de produto, assertion ou prazo de operação foi alterado;
sem retry ou warmup adicional. Diagnóstico não é apresentado como correção causal.
Focais: Vault 3 PASS/19 cenários, 165,054 s; RADIUS admin 8 checks PASS, 211,3 s;
cleanup confirmado e fontes estáveis. Cinco testes de sanitização PASS. Revisão
independente permite consolidar e executar o gate completo instrumentado.
Novo candidato exige validação integral própria; manter os FAIL históricos. Os
limites de concorrência local1/CI4 e coletaCI40min permanecem. Homologação humana
adiada pelo usuário; MERGED/MASTER_SYNCED pendentes, nenhum deploy. SFTP permanece
separado, aguardando integração RADIUS e gates próprios.
Ver [revisão dos diagnósticos](local-browser-diagnostics-review-20261216.md) e
[CI BCC](ci-bcc694340-review-20261216.md).

## Pedido e objetivo
Usuário autorizou seguir com provedor/configuração por tenant/MFA após laboratório.
Plano revisado GO_WITH_RISKS; primeiro piloto foi gerenciado no servidor, sem UI/migração/JIT.
Em15/12 usuário autorizou telas administrativas em Integrações. Reutiliza tabela Integration,
sem migration/dependência adicional; configuração dinâmica cifrada por organização.
Arquivo privado opcional AUTH_RADIUS_CONFIG_FILE, IP literal privado/loopback, startup
fail-closed em configuração inválida. RADIUS exclusivo, recuperação break-glass validada,
SSO preservado e sem fallback LDAP/local. Trial público e Vault/extensão fora do piloto.

## Implementação
- RadiusAdminService/routes: GET/PUT e diagnóstico protegido por admin/tenant; DTO público
  allowlisted, segredo cifrado, arquivo prevalece somente leitura. Redis limita diagnóstico;
  nenhum token NodeAccess ou credencial de teste é persistido pelo diagnóstico.
- Gravação Serializable de configuração/política/sessionVersion; ativação exige recuperação
  válida, rejeita SSO obrigatório e desliga login local. Alteração ativa invalida sessões,
  exceto recuperação validada; desativação não restaura login local automaticamente.
- RadiusIntegrationCard/service/PT/EN: carregar/erro/salvar/confirmação/teste, segredo
  preservado por omissão, campos temporários limpos, labels nos inputs nativos, responsivo.
- Fonte RADIUS get/has assíncrona; leitura do usuário/version antes da configuração e
  rechecagem após UDP impedem aceitar autenticação com configuração anterior à revogação.
- radius-config: JSON estrito limitado, tenant único, O_NOFOLLOW/descriptor/fstat,
  owner root/euid e permissões privadas, erro sem segredos; configuração por restart.
- radius-client: radius1.1.4 somente encode PAP/MA; UDP conectado com prazo, concorrência
  limitada e sem retry. Validação binária própria de ID/código/TLV/tamanho, MA único,
  sem Proxy-State, RA e MA comparados por timingSafeEqual. NUL e excesso bytes recusados.
- radius-identity.provider: usuário pré-cadastrado/ativo/tenant/bloqueio/trial antes
  e depois da rede; Reject conta tentativa, erro técnico/Challenge não bloqueia contas.
- AuthService/política/unions/container/env: método radius próprio, Accept só inicia MFA,
  política revalidada após rede/MFA/emissão/refresh. Token MFA RADIUS captura sessionVersion;
  revogação antes/durante MFA impede emissão. Conta break-glass local independente.
- Testes unitários/HTTP/UDP reais, harness descartável e procedimento pilot-operations.md.
  Código somente no worktree; documentos desta frente sincronizados ao canônico.

## Dependência e segurança
Avaliação radius1.1.4, wrappers antigos e smartradius não encontrou cliente pronto que
satisfizesse RA/MA/origem. radius1.1.4 foi fixado somente codec, sem dependências runtime
adicionais; verify_response/decode não usados por comparação UTF8 insegura. Verificador
protocolar Node próprio é decisão explícita, revisada, não alegação de biblioteca íntegra.
RadSec implementado nesta rodada; produção ainda requer homologação da PKI/operação. Dependência antiga permanece limitação.

## Validação
- Ran baseline:40testes próprios de autenticação PASS antes das mudanças.
- Ran candidato:236/236PASS em17arquivos (auth/policy/MFA/sessões/local/LDAP/OIDC,
  client/config/provider e recusa Vault); Node harness6/6PASS; ESLint focal zero avisos;
  backend typecheckPASS; git diff --checkPASS.
- Ran live0038201ad6d480e3:6casos protocoloPASS e6checks aplicaçãoPASS, HTTP Fastify,
  FreeRADIUS3.2.11 e TOTP reais; sem tokens definitivos antes MFA, método radius,
  Reject, ausência de fallback, tenant errado, segredo errado e desabilitação MFA/refresh.
  Rede internal sem portas publicadas; containers/rede/credenciais removidos,cleanuptrue.
- Hashes live6/6conferidos. Manifesto/fingerprint do candidato em integration-validation.json.
- Revisão independente dos contratos/crypto identificou e corrigiu revogação MFA e NUL.
  [Parecer final independente](integration-review.md): PASS_WITH_WARNINGS,
  relatório final e6/6hashes conferidos, sem homologação ou gate integral.
- Skipped: navegador/manualcapturas/terminalPTY (sem UI/área útil/transporteSSH alterados;
  fontes alteradas não mapeadas em docs/manual/manifest.json). Lint/typecheck aplicáveis executados.
- Pendências daquele piloto foram cobertas por rodadas posteriores; permanecem homologação humana, produção e Sonar no fechamento.

## Falhas preservadas
Regressão ampliada inicial235PASS/1FAIL: substituição de condição atingiu logoutAll;
restaurada condição original, rodada final236PASS. Live inicial60809973d7c4eb11 falhou
no payload de MFA do teste (tempToken em vez do contrato setupToken); corrigido o harness,
sem alterar API. Live1c2c6a123b1a1b97 passou, mas substituído por prova final com hashes
atuais após correção logoutAll. ESLint inicial apontou apenas casts/async nos testes,
corrigidos sem desativar regras. Logs privados .tmp do worktree preservados.
Falhas do primeiro laboratório VERSION_FAILED/PROTOCOL_EXPECTATION_FAILED continuam
históricas no diário e artefatos, sem reclassificação. Sonar não executado nesta rodada.

## Recuperação

Preservar histórico e evidências ao reverter a integração por mudança rastreada.
Configuração ativa inválida ou indisponível deve continuar fail-closed; não restaurar
login local automaticamente. Usar conta break-glass validada e procedimento
pilot-operations.md; recuperação administrativa exige senha e TOTP fresco.

## Pendências
Instalação descartável com DB/Redis validada automaticamente. Próximo passo: homologação
humana do login/MFA/recuperação na interface e decisão de transporte para produção.
O navegador Chromium desktop foi validado automaticamente; homologação humana,
mobile/outros navegadores, deploy e compatibilidade com servidor externo seguem pendentes.
NA-0223-UX-01 validado para401 recebido após limpeza dos tokens. Refresh já em curso
anteslogout e corridas com novo login não são cobertos por esta correção mínima. Sem UI RADIUS, Challenge
interativo, JIT, mapeamento de grupo, accounting, HA, RadSec/NPS ou produção.
Config estática exige restart; troca servidor/segredo exige revogação explícita de sessões.
Desabilitar bloqueia MFA/refresh RADIUS; accessJWT existente segue revogação/expiração normal.
UI pode exibir localLoginEnabled=true enquanto arquivo impõe radius_only: alinhar política
existente e seguir pilot-operations.md. Trial e Vault recusam RADIUS no piloto.
Sonar pendente no fechamento de versão; sem autorização de commit/publicação.

## Incremento com persistência real
- tools/radius/fullstack-lab.mjs: MySQL/Redis/FreeRADIUS na rede internal, nenhuma porta
  publicada; host acessa somente IPs privados inspecionados. API executa server.ts em
  runtime Docker local fixado, com fontes/dependências/migrations readonly do worktree.
  Ambiente explícito, dotenv vazio e dados sintéticos; nenhuma instalação existente usada.
- tools/radius/fullstack-cases.mjs: Prisma, Redis e HTTP reais, sem mocks; Accept sóMFA,
  TOTP inválido/válido, JWT/refresh/sessões+TTL, contrato refresh sem rotação, revogação
  por sessionVersion, Reject→contador/bloqueioMySQL, conta/tenant/trial inelegíveis,
  429+TTLRedis e recuperação break-glass com RADIUS indisponível sem fallback local.
-158migrations aplicadas em banco vazio;20checks aplicação/infra e6protocoloPASS.
  Não afirmar timeout específico na fase de indisponibilidade: portaUDP sem servidor.
  Evidência sanitizada e hashes em fullstack-validation.json; revisão em fullstack-review.md.
- Sintaxe3scripts, ESLint focal zeroavisos, backendtypecheck e opt-inPASS; testes harness6PASS.
  Aplicação/dependências18/18hashes iguais à rodada236PASS anterior; sem alteração runtime
  neste incremento. Testes anteriores preservados como históricos, não nova execução236.
- Falhas de harness preservadas:4f91e9be821f8885 MYSQL_PORT_FAILED (Docker28internal não
  publica portas);ba0078ce8d68f225 API_READINESS_FAILED (migrations não montadas);
  cd68f83bd7c63b23 CONTAINER_START_FAILED (logslocal requermax-file>=2 com compressão).
  Causas corrigidas após diagnósticos focais; cleanuptrue nas três e na rodada final.
- Arquivos privados, containers, logs e volumeMySQL removidos. LogsAPI bounded sódurante
  execução; relatório inclui códigos sanitizados. SIGKILL/queda do daemon exigem inspeção
  por labels. Runtime local é pré-requisito do harness, não artefato portátil de entrega.
- Qualitycontext confirmou árvore suja/evidênciaSonar ausente; PATH inicial do usuário
  continha wrapperroot inacessível, corrigido sóno processo. Sonar não executado/aprovado.

## Incremento navegador
- tools/radius/browser-server.mjs serve build real em127.0.0.1/portaaleatória, proxyfixo
  para API própria, valida Host/destino/traversal/realpath. browser-cases.mjs percorre
  email→senha→MFA→Hosts→logout pela UI; também recuperação break-glass em indisponibilidade.
  JWT/Redis conferidos sem injetar tokens, sem mock de respostas, HAR/storageState/traces.
- fullstack-lab estendido por opt-in browser; fontes/build/catálogo identificados por
  hashes. TMPDIR privado do workspace para migrations/perfis Chromium; guard no worker
  exige esse diretório. Contextos/perfis/navegador/servidor/containers/segredos limpos.
- Build real frontend (vue-tsc+vite)PASS, ESLint/sintaxe3scriptsPASS, guardsproxy6 e
  estático4PASS. Catálogo9/9PASS. Backend18/18inputs coincidem com evidência236anterior.
  Run final7a585b4bdf266b95:11checks browser+20infra/app+6protocoloPASS,158migrations,
  Chromium156.0.8078.4,zero requests externas,zero pageerrors,cleanuptrue.8imagens
  mascaradas inspecionadas; não equivale a homologação humana ou teste mobile.
- Build inicial bloqueado por revisão identity stale na Central de Segurança.
  Revisão independente renovou somente identity e metadados globais, mantendo claims
  públicos e testsExecuted=false; outros5controles intactos. Catálogo fica apenas no
  worktree com as fontes correspondentes; evidência security-catalog-review.md sincronizada.
  Avisos de bundlevendor950kB/comentáriosZod preservados, sem reduzir thresholds.
- Histórico:8acee71ad796ef6f funcionalPASS, mas2capturasMFA ainda mostravam transição
  do login; corrigidos waitsDOM/loading/layout. bab4027e34eb617bPASS com capturasMFA
  corretas; substituído após explicitar TMPDIRworkspace. Não houve alteração na UI,
  backendauth ou arquivos de produto mapeados no manual nesta interação. Manual/PTY
  não aplicáveis a tooling; nenhuma aprovação editorial do manual foi inventada.
- Achado histórico NA-0223-UX-01 (ver correção de15dez abaixo): normal-logged-out.png mostra aviso de sessão expirada
  após logout voluntário. HTTP204, storagevazio e remoção Redis passaram. Hipótese:
  resposta401 tardia → services/api.ts→handleExpiredSession; sem evidência de timing
  para confirmar causa. Registrar e reproduzir separadamente; não afirmar logout sem
  avisos nem corrigir autenticação global sem diagnóstico. A captura permanece íntegra.
- [Relatório/hashes](browser-validation.json), [parecer](browser-review.md).
  Sonar PENDENTE fechamento da versão. Nenhuma publicação/commit/homologação humana.

## Correção do feedback de logout — 2026-12-15
- Reprodução focal anterior ao patch:3falhas esperadas/2controlesPASS. Interceptor,
  store e handler reais; mocks apenas transporte/UI/dependências externas. Apóslogout
  limpar tokens,401tardio chama refresh()→false→handleExpiredSession, gerando aviso.
- api.ts:+7linhas, guard exclusivo401 com AMBOS accessToken/refreshToken ausentes na
  entrada. Rejeita errooriginal semrefresh/aviso. Não colocado no handler global:
  refreshfalho pode limpar tokens antes da expiração legítima. Store/handler preservados.
- api-logout-race.test.ts:10/10PASS. Controles401protegido/refresh tardios, expiryreal,
  refreshválido, accessonly, refreshonly,503/network e logoutbest-effortfalho.55testes
  adjacentesPASS na rodada62queincluía7focaisanteriores; não declarar suiteúnica65.
  Logoutfalho testa limpeza local, sem afirmar revogação de servidor nesse caso.
- Browserworker pausa GETreal/settings/manual iniciado pelo frontend e só o libera
  depoislogout204,storagevazio e sidRedisrevogado. Resposta real401, corpo finalizado,
  eventoexpired0/toastausente confirmados no login RADIUS e recuperação break-glass.
  Sem resposta simulada ou injeção de token; metadados sanitizados no relatório.
- Run218b5399e899e340:13checksChromium+20infra/app+6protocoloPASS,158migrations,cleanuptrue;
  Chrome156.0.8078.4 fechado nos2fluxos,temporáriosworkspace.9capturas geradas,2de logout
  inspecionadas visualmente: camposmascarados/avisoausente. Demais7não reinspecionadas
  visualmente nesta rodada. Fontes/build identificados em logout-validation.json.
- ESLintapi/test/workerPASS; buildfrontendvue-tsc+vitePASS; diffcheckPASS. Nenhum arquivo
  mapeado no manual/área útil/resize/SSHtransporte alterado. Sonar pendente para versão.
- Escopo limitado:401 que chega com tokens jáausentes. Não promete resolver refresh
  jáemcurso anteslogout ou todas as corridas com novo login. Nenhuma refatoração ampla.
  [Evidência](logout-validation.json),[revisão independente](logout-review.md).

## Diário de interações
### 2026-12-15T22:21:13-03:00 — Administração em Integrações

Pedido explícito do usuário amplia o piloto para UI administrativa; plano independente
GO_WITH_RISKS. Implementados frontend, endpoints, persistência cifrada e seleção dinâmica,
preservando arquivo legado. Sem alterações de terminal/SSH ou fontes mapeadas no manual;
testes terminal/PTY e captura do manual não se aplicam a este incremento.

Baseline backend64PASS e frontend1PASS antes das edições. Rodadas backend108PASS/7arquivos,
46PASS/3arquivos e11PASS/1arquivo (há sobreposição; não apresentar como165 testes únicos).
Frontend final9PASS, reexecutado independentemente com log; lint/typecheck backend/frontend,
build e lint do harness PASS. Logs privados em .tmp/admin-*.log e .tmp/radius-admin-*.log.
Laboratório completo17c8cbab15f99d47 PASS:23navegador,21infra/app,6protocolo,158migrations.
Sem respostas simuladas, credenciais efêmeras, rede internal sem portas publicadas; cleanupPASS.

Falhas preservadas: runs1e19fdcdb1c9a245 e diagnóstico focald158ab57d51f28c7 revelaram labels
no wrapper NaiveUI, não no input nativo. Corrigido com input-props e regressão de associação
nos6campos; nenhum enfraquecimento de teste. Captura mobile longa do run completo teve
clipping pelo container rolável: evidência complementar usa duas capturas do viewport.
Suplemento4f23e269c21526b7 passou funcionalmente, mas máscaras de inputs ocultos da página
prejudicaram a legibilidade; limitado o mascaramento aos inputs visíveis do cartão.
Suplementof9b394874b218cd0:8checksPASS, cleanupPASS e duas capturas mobile legíveis revisadas.
Desktop e fonte por arquivo revisados no run17c8cbab15f99d47.1499fontes de aplicação e218
arquivos de build mantêm fingerprints idênticos; somente harness de captura mudou.

Roadmap META-049 e Revisões atualizados uma única vez;59IDs únicos e Original2027 preservados,
ZIP validado. Documentos desta frente sincronizados ao canônico; código só no worktree.
Limitações: segredo cifrado corrompido exige recuperação operacional; sem JIT/RadSec,
homologação humana/publicação. Sonar continua pendente para fechamento da versão.
Próximo passo: homologar a experiência administrativa e decidir transporte de produção.

### 2026-12-15T11:12:22-03:00 — Correção focal do aviso póslogout
Usuário autorizou seguir após achadoUX. Causa reproduzida antes do patch; guard mínimo
e testes implementados no worktree.13checks browser com401real controlado passaram,
além de10focais e55adjacentes emexecuções distintas. Documentos/roadmap atualizados;
sem commit/publicação. Roadmap atualizado uma vez:59IDs únicos, Original2027 intacta;
backup/validação .tmp/NA-0223/roadmap-before-logout-fix.xlsx e roadmap-logout-validation.json.
Revisão independente PASS_WITH_WARNINGS:19hashes diretos,1481fontes e218arquivos do
build coincidem;2capturaslogout semaviso conferidas. Próximo: homologação humana do piloto e decisão de transporte
para produção; Sonar acumulado somente no fechamento de versão.

### 2026-12-14T19:40:00-03:00 — Validação automatizada pela interface
Pedido de seguir executado com frontendcompilado/Chromium e serviços reais.
Incremento em tooling/catálogo/evidências;8capturas revisadas.11checksUI passaram,
com achadoUX de feedback após logout registrado para diagnóstico separado.
Roadmap META-049 atualizado uma vez nesta interação:59IDs únicos, Original2027 intacta;
somente Roadmap/Revisões alteradas. Backup/validação .tmp/NA-0223/roadmap-before-browser.xlsx
e roadmap-browser-validation.json. Revisão independente PASS_WITH_WARNINGS conferiu
19hashes diretos,1481fontes e218arquivos do build;2capturasMFA e avisoUX examinados.
Próximo passo: reproduzir NA-0223-UX-01; homologação humana e transporte de produção
continuam pendentes. Sonar sóno fechamento. Código/catálogo somente no worktree;
documentos da frente sincronizados ao projeto canônico.

### 2026-12-14T19:09:53-03:00 — Laboratório com persistência real
Usuário autorizou seguir. Plano atualizado e matriz executada com entrada real da API;
nenhuma mudança adicional na autenticação runtime. Documentos/evidências da frente
sincronizados ao canônico. Roadmap META-049 atualizado uma vez nesta interação: piloto
com validação automática real; homologação humana/produção/publicação continuam pendentes.
Próximo passo: homologar interface/login/recuperação e revisar transporte de produção;
Sonar acumulado somente no fechamento da versão. Sem commit/push/PR/merge.
Roadmap validado:59IDs únicos, Original2027 intacta; somente Roadmap/Revisões alteradas.
Backup/validação em .tmp/NA-0223/roadmap-before-fullstack.xlsx e roadmap-fullstack-validation.json.
Revisão independente PASS_WITH_WARNINGS:16/16hashes diretos e agregado959arquivos
recalculados e coincidentes; sem bloqueador restante do laboratório.

### 2026-12-14T18:49:42-03:00 — Integração backend e validação local
Pedido de seguir executado conforme contrato acima. Atualizados código/testes no worktree,
plano, registro, evidências, instruções operacionais e índice. Roadmap META-049 consolidado
em uma escrita: piloto backend com validação local, sem homologação/publicação. Original2027,
IDs e partes não relacionadas preservados. Nenhum prazo/responsável inventado.
Próximo passo: homologação com persistência real e revisão do transporte antes de produção.

### 2026-12-14T18:29:58-03:00 — Laboratório inicial
Plano revisado, worktree isolado criado, imagem baixada, harness implementado e validado
com correções acima. Somente documentos da frente sincronizados com a pasta canônica;
código permanece no worktree. Roadmap META-049 atualizado em uma escrita consolidada,
com decisão em Revisões; Original 2027/IDs e partes não editadas preservados. Sem
prazo/responsável inventado. Publicação não autorizada; nenhuma validação no checkout
principal atribuída. Próximo incremento descrito acima.

### 2026-12-14T18:14:39-03:00 — Abertura (consolidada)
Escopo cliente RADIUS escolhido; laboratório solicitado; META-049 vinculada à NA-0223,
META-058/059 como ideias. SFTP preservado. Planejamento documental, sem testes RADIUS
naquela rodada. Evidência estrutural do roadmap: .tmp/NA-0223/roadmap-validation.json.

### 2026-12-15T23:41:29-03:00 — Resiliência e RadSec autorizados
Usuário autorizou as três melhorias e RadSec/TLS. Plano revisado; implementação no worktree.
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

**LOCAL_WIP — recuperação segura, servidor secundário, histórico e RadSec/mTLS implementados e validados localmente.**
Base 888474f73ca0e9010fd7697834d71caef47f6ff9; branch feature/NA-0223-20261214-radius-login;
código isolado em .tmp/NA-0223-radius-worktree, preservando SFTP no projeto principal.
Run 43092f8d6e2fb913: 31 checks navegador + 22 aplicação/infra + 6 protocolo PASS;
FreeRADIUS, MySQL, Redis e Chromium reais; 158 migrations e limpeza confirmada.
Backend: 185/185 em 12 arquivos; depois 18/18 focais do serviço administrativo (com sobreposição).
Frontend: 18/18; lint, typecheck e build PASS. Cinco capturas finais conferidas.
Evidências em resilience-validation.json e revisão independente em resilience-review.md.
Sem commit, publicação ou homologação humana. Sonar executado por solicitação em 16/12: FAIL;
8 achados não revisados, cobertura insuficiente/incompleta e falhas de testes. Ver registro abaixo.
Roadmap META-049 atualizado uma única vez: 59 IDs únicos, Original 2027 preservada;
validação em .tmp/NA-0223/roadmap-radius-resilience-validation.json. Documentos sincronizados ao canônico, sem código.
Próximo passo: homologação humana das telas e PKI do ambiente; consolidar Sonar ao fechar versão.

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
Commit local autorizado pelo usuário em16/12. Próximo: registrar candidato e conferir/reconciliar revisões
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


## 2026-12-16T01:59:17-03:00 — Commit local autorizado
Usuário respondeu “autorizado” ao pedido explícito de commit local da NA-0223.
Escopo: consolidar o candidato revisado na branch própria e executar o gate final;
sem push, PR, merge ou publicação autorizados. Conteúdo herdado de SFTP será preservado
no projeto canônico e excluído do commit RADIUS. SHA final e resultado do gate serão
registrados na evidência posterior; o último gate FAIL não é reclassificado antecipadamente.

## 2026-12-16T02:08:50-03:00 — Candidato consolidado e gate iniciado
COMMITTED: be856a9384e1b53e141c7d6db3e909a9e72d0692, branch feature/NA-0223-20261214-radius-login;
84arquivos, base888474f73ca0e9010fd7697834d71caef47f6ff9. LOCAL_WIP clear no worktree; PUSHED,
MERGED e MASTER_SYNCED pendentes; PR_OPEN não consultado/criado. Código visível apenas no worktree.
Índice/planilha foram saneados para excluir heranças NA-0220/0221/0222 do commit sem alterar
as respectivas frentes no canônico. Prova .tmp/NA-0223/commit-docs-scope-validation.json.
Staging corrigiu apenas EOF vazio em test-results.md e resilience-browser-cases.mjs; o gate
recoleta a evidência do SHA final. Sonar API UP conferida antes de executar npm run validate:sonar.
Log privado .tmp/NA-0223/sonar-final-be856a938.log; Vitest5471PASS/0FAIL/206SKIP, demais etapas
ainda em execução. Nenhum resultado final presumido. Documentos póscommit registrados somente
no canônico para manter o checkout testado limpo e evitar commit recursivo de evidência.

## 2026-12-16T02:24:31-03:00 — Recuperação da validação interrompida
A sessão executora 7741 terminou com exit143 durante Browser/flows; não foi produzido
validation.json final. Vitest5471PASS/0FAIL/206SKIP e Node1225PASS/0FAIL/12SKIP são resultados
parciais, sem aprovação do gate. Cobertura e lock originais preservados em
.tmp/NA-0223/interrupted-be856a938; processo original confirmado zumbi (sem execução).
Sonar UP, quality:context confirmou HEAD be856a938 limpo e evidência incompleta.
O validador não oferece retomada parcial: nova execução integral autorizada no mesmo SHA,
com processo desacoplado da sessão e monitor único; log .tmp/NA-0223/sonar-restarted-be856a938.log.
Revisor independente confirmou recuperação e condições estritas do helper de reconciliação MD5.
Nenhum achado alterado no servidor; sem mudança de código, regras, cobertura ou thresholds.
A planilha permanece no registro pré-gate desta interação; resultado final será registrado aqui.

## 2026-12-16T03:02:40-03:00 — Gate completo e correção focal adicional
Gate integral no SHA be856a938 concluído: FAIL. Análise93465434-dbc1-4479-8a29-66bc9efc5916,
Vitest5471PASS/0FAIL/206SKIP; Node1225PASS/0FAIL/12SKIP;18harnesses browser PASS.
Cobertura agregada PASS, diff87,774%; Sonar new_coverage85,0% e duplicação0,32081%;
zero hotspots pendentes. Fonte e commit verificados; evidência sonar-postcommit-20261216.json.
Restam2violações: MD5 contextual revisado e novo S3403 no registro late.status do harness.
S3403 corrigido preservando asserção HTTP401 em variável local numérica antes da consulta
ao objeto de evidência inicialmente null; nenhuma alteração de comportamento do produto.
REVIEW_DECISION_CONFLICT diagnosticado por revisão independente: token permanente de
leitura oferece apenas confirm, sem falsepositive. Não ampliar permissões permanentes.
Helper anterior não foi usado porque suas precondições falharam. Novo procedimento deve
exigir novo SHA limpo/testes/cobertura PASS, nenhuma violação inesperada e somente MD5;
dry-run/aplicação exata com ator temporário issueadmin, cleanup e scan fresco no mesmo SHA.
Focal lint/laboratório em execução antes de novo commit corretivo e gate integral; nenhum
resultado futuro presumido. Sonar anterior permanece FAIL; sem publicação/homologação.

## 2026-12-16T03:06:00-03:00 — Correção S3403 validada e candidato reconsolidado
Lint focal PASS. Laboratório321185860174ddd9 PASS:22checks infra/app,31checks browser
em4fases e6protocolo; cleanupVerified=true. Hash do harness atual coincide com relatório.
Log privado .tmp/NA-0223/browser-status-focal.log. Revisor independente aprovou diff
e helper v2 condicionado: só aplicar revisão MD5 após novo gate com testes/cobertura PASS,
sem achados inesperados e único bloqueio MD5; ator temporário restrito, cleanup finally,
scan fresco e validação de SHA/fingerprint/LCOV imutáveis. Nenhuma mutation executada ainda.
Commit corretivo local dentro da autorização vigente; novo gate integral obrigatório no
SHA resultante. Gate be856a938 permanece FAIL histórico. Sem push/PR/merge/publicação.

## 2026-12-16T03:45:20-03:00 — Validação final após reconciliação revisada
Commit corretivo7145d9b476be8d8cd331310031ffc384861504ea, checkout limpo. Gate integral
com testes/cobertura PASS e única pendência MD5: análise7f7421fb-7f7c-4b68-94df-3de0ce3ee409,
erroREVIEW_DECISION_CONFLICT (token somente leitura sem capability de transição).
Helperv2 revisado independentemente validou SHA/fingerprint/LCOV e ausência de achados
inesperados; ator temporário com issueadmin restrito propôs/aplicou exatamente1ocorrência
MD5 e foi desativado em finally. Tokens permanentes e demais201revisões permaneceram iguais.
Novo sonar:analyze no mesmo SHA e LCOV imutável: exit0, análise
c2fcdfc8-21c1-4f40-8ba1-391220935984, QualityGateOK,85,0%newcoverage,0,3208%duplicação,
zero violações novas, zero inesperados/hotspots; reconcile final proposed0/unchanged202.
API confirmou7achadosFIXED e1MD5FALSE_POSITIVE contextual, servidorUP. Relatórios anteriores
FAIL/interrompido preservados sem reclassificação. Suplemento final separado PASS.
Revisão independente de metadados comprovou1197/1197fontes,754hashesTS sem divergência,
laboratório1a575...22infra+31browser+6protocolo e TLS0c2e...5checks PASS/cleanup no SHA final.
Documentos pós-gate somente no canônico; sem commit recursivo de evidências.
Estado: LOCAL_WIPclear, COMMITTEDcomplete, PUSHEDpending, PR_OPENnão criado/consultado,
MERGEDpending, MASTER_SYNCEDpending, código visível somente no worktree. Sem publicação.
Próximo: homologação humana do login/admin/recuperação/failover com PKI de destino e
atualização consolidada do roadmap (já houve uma escrita nesta interação).

### 2026-12-16T08:50:25-03:00 — Integração autorizada e adequação documental

Usuário autorizou integrar RADIUS à master antes da homologação humana. Cabeçalhos e
critérios foram adequados à governança, preservando o histórico canônico e a distinção
entre gate original FAIL e suplemento PASS no SHA 7145d9b476be8d8cd331310031ffc384861504ea.
Nenhum código, baseline ou schema alterado nesta etapa documental. Ran: validação do
esquema documental em memória, com metadados sintéticos válidos para isolar o formato.
Planned: revisão do implementador, correção dos metadados do commit e CI no novo SHA;
não atribuir ao novo SHA a análise local anterior. Homologação humana permanece pendente.

### 2026-12-16T09:10:21-03:00 — CI diagnosticado e aprovação Gitleaks recebida
Usuário respondeu “Aprovar as51exceções exatas revisadas”. Aplicação conferiu baseline
anterior, fontes atuais e delta exato48novas/3renovações, preservando46entradas anteriores.
Parecer independente GO precommit; não constitui CI aprovado. Correções mínimas de
fixtures limpas, dependências corrigidas e CDN com checksum/assinatura preservados.
Focais55backend/60UI/50políticas PASS e audit0; detalhes em ci-integration-fixes-20261216.md.
Novo commit normal na branch publicada; novoSHA e todoschecksremotos pendentes.
Sem mudança no WIPSFTPoriginal; candidato222 estáisolado com testes próprios.

### 2026-12-16T11:07:30-03:00 — Correções CI consolidadas e laboratório focal concluído

Usuário autorizou correções dos gates e aprovou duas renovações MySQL, aplicadas sem
ampliar validade. Go1.26.12/build, provisionamento portátil e helpers compartilhados
validados focalmente. Rodada V8 final3 PASS/0 SKIP em678223,539ms, fontes estáveis e
cleanup completo; FAIL anterior por timeout908879,336ms preservado. Orçamento agregado
15→30min, workflow60min e assertions mantidos. PreflightGitleaks91/91baseline97 e202
hashesSonar válidos; políticaMySQL após aplicação3 PASS/0 SKIP.

[Registro consolidado](ci-final-corrections-20261216.md) preserva causas, decisões,
falhas, resultados, revisão condicional e caminhos de evidências desde09:36:58.
CI0142245 continua histórico15 PASS/2 FAIL; novo CI/Sonar/scan integral pendentes.
Roadmap já consolidado anteriormente, sem nova escrita. Homologação humana adiada,
nenhum deploy/merge. Próximo passo: commit autorizado do candidato e gates do SHA final.

### 2026-12-16T11:13:18-03:00 — Candidato consolidado publicado e gates iniciados

COMMITTED/PUSHED: 6b2380c38234cbf639a607a215e259ace439c718; PR_OPEN115. Governança local e remota PASS.
Worktree limpo; Sonar local confirmou UP e iniciou validate:sonar, em paralelo à CI remota.
Execução única e durável em .tmp/NA-0223/final-sonar-6b2380c38234; monitor combinado
monitor-final-gates.py. Resultados integrais ainda pendentes. MERGED/MASTER_SYNCED não
concluídos; nenhuma migração de banco existente, homologação humana ou deploy.
As duas renovações MySQL aprovadas estão neste commit; GnuTLS e validade preservados.
Próximo passo: recolher gates, tratar falha concreta se houver e integrar após aprovação
efetiva dos checks. Candidato SFTP permanece separado e depende desta integração.

### 2026-12-16T12:27:57-03:00 — Limite de paralelismo validado focalmente

Gate local 6b2380c38 FAIL por dois timeouts Vault, apesar do CI remoto PASS.
Focais V8 dos dois arquivos: padrão4 e opção1 worker, ambos5/5 PASS, fontes estáveis,
mesmos limites15s. Oito probes da configuração PASS. Causa não comprovada; nenhum
aumento de timeout, remoção de teste ou redução de cobertura. Revisão independente
GO condicionado ao gate integral. Hashes51Gitleaks/202Sonar válidos.
Correção necessária vitest.config.ts aceita NODEACCESS_TEST_MAX_WORKERS1..4, padrão4.
Novo candidato será validado integralmente com1 worker local e4 no CI. Evidências
em .tmp/NA-0223/vault-focal-6b e .tmp/NA-0223/vault-worker-config.
MERGED/MASTER_SYNCED pendentes; homologação humana adiada, sem deploy.

### 2026-12-16T12:33:45-03:00 — Novo candidato local; publicação bloqueada por TLS externo

COMMITTED:58fbb94d16280e5a221cfb0e051f2d799f689d19, checkout limpo, governança PASS.
PUSHED: pendente neste SHA; duas tentativas gh pr edit falharam em TLS handshake
timeout antes do push. PR115 permanece no candidato anterior6b2380c38 (CI17 PASS,
1 SKIP previsto). Probes públicos: GitHub/API timeout TLS, TCP443 conecta; npmHTTP200,
sem override GitHub no hosts. Sem desabilitar certificados ou alterar rede.
Sonar confirmou UP; gate único do novo SHA em execução com1worker, PID3430825,
.tmp/NA-0223/final-sonar-58fbb94d1628. Resultados finais ainda pendentes; nunca
reutilizar gate anterior nem iniciar duplicata. Monitor:monitor-final-gates.py
--local-only enquanto PR ainda não aponta para novoHEAD. Execução durável preserva
result.json e validation.log mesmo após a interação.
SFTP alinhado ao novoHEAD sem conflitos, original/WIP/stashes preservados;13hashes
chunks e202revisões conferidos. Nenhum merge, sincronização de master ou migração.
Próximo: resolver acesso GitHub, atualizar corpo PR antes de push normal; coletar
gate local e CI do novoSHA. Integrar RADIUS somente após PASS e depois consolidar
SFTP com PTY e Sonar próprios. Homologação humana continua pendente.

### 2026-12-16T13:57:41-03:00 — Retomada autorizada: GitHub recuperado, gate local aprovado
Usuário pediu nova tentativa GitHub, merge/sincronização SFTP e validação paralela do
backupOneDrive. Gate58fb final exit0, revisão independente PASS; nenhum gate repetido.
GitHub inicialmente manteve timeout; depois TLS padrão e socket diagnóstico passaram,
sem alteração de rede/certificados. PR115 atualizado e push normal58fb concluído.
CI em execução, monitor único watch-current-ci.py; não inferir aprovação de resultado
anterior. Localreview canônico, worktree segue limpo. SFTP aguarda mergeSHA RADIUS.
Backup validado separadamente em NA-0049: falha operacional e proposta testada; aplicação
operacional depende de autorização específica pedida ao usuário. Roadmap consolidar
uma única vez ao fim desta interação. Próximo: gate remoto/merge e candidato SFTP.

### 2026-12-16T14:24:32-03:00 — CI recusou LCOV ausente após orçamento agregado
CI58fb:16PASS/1SKIP/1FAIL; upgrade7imagens/9checks revisados PASS. Sonarremote
interrompeu fasecoverage em20min exatos, sem scanner; código confirmou limite1200000ms
e ausência do diagnóstico error/signal. Artefato/falha preservados em ci-58fbb94d-final.
Correção ci-run.mjs/test: sócoverage2400000ms, callbacktimeout explícito/summary,
retorno numérico/default20min demaiscomandos preservados.31/31 testes focais PASS.
Nenhuma revisão exata Sonar/Gitleaks vinculada aos dois arquivos. Sem enfraquecimento
de gates; ainda exige novo candidato limpo e validação integral, local1worker/CI4.
SFTP preflight91/91Gitleaks válido baseline97,13hasheschunks/202revisões preservados;
não foi integrado. Backup validado em NA-0049; correção operacional aguarda decisão.
Próximo: revisão independente/consolidação, publicar e coletar gates do novo SHA.

### 2026-12-16T14:28:37-03:00 — Correção de orçamento publicada e gates únicos iniciados
COMMITTED/PUSHEDbcc69434013bdb573947c577a1c7fd24ae1edcbe; PR115 atualizado,
governançaPASS, checkoutlimpo.31focaisPASS/revisãoindependenteGOcondicionado.
PreflightGitleaks91/91válido baseline97,202hashesSonarválidos. Única ocorrência
documental nova era SHA público após expressãoAPI; redação corrigida preservando
SHAs/fatos, nenhumabaseline/exceçãoadicionada; primeira rodada preservada.
Sonarlocalúnico .tmp/NA-0223/final-sonar-bcc69434013b, PID4193301,1worker,
CI4workers. Monitorcombinado watch-final-candidate.py, loggates-bcc69434013b.log.
Resultadosaindapendentes, nãoaprovarpelosSHAsanteriores. SFTP realinhando paiBCC
sem alterar fontesfuncionais, aguardamergeRADIUS/gatespróprios.
MERGED/MASTER_SYNCEDpendentes; semmigração/deploy. Próximo: recolhergates,
revisãofinal/mergeRADIUS e executar pacoteSFTPguardado.

### 2026-12-16T15:22:04-03:00 — BCC: CI aprovado, gate local reprovado por dois ensaios

CI do BCC: 17 PASS e um SKIP esperado. macOS primeira tentativa CANCELLED sem
runner (runner_id0/steps vazios, capacidade ARM64); somente esse job foi repetido
e passou. Sonar remoto e revisão independente PASS: 5471 Vitest, 1230 Node,
18 browser, inventário1199/1199, 202 revisões, sem violações novas.
Gate local BCC exit1, TESTS_OR_COVERAGE_FAILED: Vitest5470 PASS/1FAIL/206SKIP;
Node1229 PASS/1FAIL/12SKIP. Os18harnessesbrowser, scanner/gate e revisões passaram,
mas não anulam as falhas. Relatórios preservados em
.tmp/NA-0223/final-sonar-bcc69434013b/diagnosis.
Vault frontend-AO8zoS: painel não apareceu no setup do cenário11, após10cenários
PASS; navegação já concluída, timeout15s. RADIUS ccd4014218bfc6c2: fase admin,
subetapa disable agrupa operações; normal/outage e6checksadmin PASS, cleanuptrue.
Causa exata não foi preservada pelos harnesses; não atribuir a cache/contenção ou
mudar produto sem evidência. Implementação de diagnóstico sanitizado somente nos
harnesses em andamento, mantendo assertions/timeouts e sem retry. Focais reais
serão serializados após congelar os dois patches; nenhum novo gate integral iniciado.
MERGED/MASTER_SYNCED pendentes; SFTP congelado sobre BCC, pacote final aguardando
base RADIUS aprovada. Backup42/42 hashes válidos, último snapshot18/11; proposta
operacional com7testesPASS ainda não aplicada, aguardando autorização.

### 2026-12-16T15:38:26-03:00 — Diagnósticos sanitizados e focais concluídos

Alterações necessárias nos harnesses, sem código de produto: frontend-flow.cjs e
frontend-diagnostics.cjs preservam setup do cenário, readiness e categorias/status
seguros; admin-browser-cases.mjs/browser-case-helpers.mjs preservam subetapas de
desativação. Testes de sanitização:3 Vault e2 RADIUS PASS. Revisão estática confirma
assertions, timeouts, máscaras e cleanup preservados. Não existe vínculo dessas
fontes às202revisões Sonar, baselineGitleaks ou capítulos do manual.
Vault focal:3 PASS/0FAIL/0SKIP,19cenários,165,054s,1347fontes estáveis/cleanuptrue.
RADIUS focaladmin060aa301ee9e5e41:8checksPASS,211,3s,3805fontes estáveis,24hashes
de relatório conferidos ecleanuptrue. Ambos com instrumentação real; nenhuma
repetição automática. Falhas não reproduzidas, causa ainda não comprovada.
Parecer independente GO somente para candidato/gate instrumentado. Próximo gate
local também registrará métricas numéricas de pressão de CPU/IO/memória em arquivo
privado para contextualizar eventual falha; métricas não comprovam causalidade.
Evidências: .tmp/NA-0223/vault-focal-bcc-diagnostics e
.tmp/NA-0223/admin-disable-diagnostics/focal. Não atribuir ensaios locais sujos a um
SHA limpo futuro; o novo commit exige validação final. Integração continua pendente.
