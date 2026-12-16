---
change_id: NA-0223
title: Login no NodeAccess via servidor RADIUS existente
type: feature
status: ready-for-tests
created_at: 2026-12-14T18:14:39-03:00
base_branch: master
base_sha: 888474f73ca0e9010fd7697834d71caef47f6ff9
branch: feature/NA-0223-20261214-radius-login
owner: unassigned
planner: Codex
risk: high
issue: null
---

# NA-0223 — Login via RADIUS

## Estado da integração em 2026-12-16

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

## Contexto e situação anterior

O NodeAccess não oferecia login por servidor RADIUS existente. A frente começou com
laboratório FreeRADIUS e evoluiu para administração por tenant, preservando MFA e recuperação.

## Problema e objetivo

Permitir autenticação externa RADIUS com limites operacionais explícitos, sem fallback
silencioso ou emissão de sessão antes do MFA, com configuração administrativa segura.

## Escopo

Cliente RadSec/mTLS operacional, UDP somente laboratório, configuração cifrada por tenant,
diagnóstico, recuperação segura, servidor secundário e histórico. Servidor RADIUS próprio,
accounting e administração do servidor externo ficam fora deste incremento.

## Critérios de aceitação

- [x] TLS obrigatório operacional e UDP restrito a perfil laboratorial explícito.
- [x] MFA, isolamento por tenant, recuperação e revogação preservados nos ensaios registrados.
- [x] Administração, failover e histórico validados localmente no candidato 7145d9b476be8d8cd331310031ffc384861504ea.
- [x] Qualidade local desse candidato aprovada com relatório original e suplemento preservados.
- [ ] CI e governança aprovados no novo SHA de publicação após ajuste documental/metadados.
- [ ] Homologação humana e PKI do ambiente produtivo realizadas.

## Estratégia técnica

Reutilizar Integration e Redis, sem migração de schema. Transporte TLS autenticado,
verificação protocolar limitada, failover somente por indisponibilidade e configuração
herdada fail-closed. Detalhes e evolução constam nas seções históricas abaixo.

## Riscos e mitigações

Login é fluxo crítico: manter conta de recuperação validada e testar PKI antes de uso
produtivo. A revisão MD5 depende do canal TLS obrigatório; não autoriza UDP produtivo.
Dependência de codec antiga e limites funcionais estão documentados em pilot-operations.md.

## Matriz de testes e evidências

Evidência local: sonar-final-validation-20261216.json e sonar-final-review-20261216.md
no projeto canônico, referentes exclusivamente ao SHA 7145d9b476be8d8cd331310031ffc384861504ea.
Vitest 5471 PASS, Node 1225 PASS, 18 harnesses browser PASS; cobertura diferencial
87,7781%, Sonar 85,0%, gate final OK por suplemento após revisão exata. Não atribuir
essa análise ao novo SHA documental; CI/publicação devem registrar sua própria revisão.

## Baseline

Base integrada: 888474f73ca0e9010fd7697834d71caef47f6ff9. Falhas e tentativas anteriores
permanecem registradas; o validate:sonar original FAIL não foi substituído por PASS.

## Rollback ou recuperação

Reverter a integração por mudança rastreada, preservando registros e configuração
cifrada. Não habilitar login local automaticamente nem remover configuração ativa
para contornar indisponibilidade. Usar recuperação validada e procedimento pilot-operations.md.

## Aprovação

Decisão: GO_WITH_RISKS. Usuário autorizou integrar RADIUS à master antes da homologação
humana: “Pode integrar sem problemas. Depois vamos ajustando caso precise”. A autorização
permite publicação da frente via PR/CI/merge; não declara homologação realizada nem
dispensa checks obrigatórios no candidato de publicação. Integração SFTP tem auditoria separada.

## Fechamento de qualidade — autorizado em 2026-12-16

### Decisão explícita: TLS operacional obrigatório

Usuário autorizou exigir RadSec/TLS e manter UDP somente no laboratório. Parecer
independente **GO_WITH_RISKS** para enforcement central, migração explícita e revisão
posterior de S4790. Esta decisão substitui disponibilidade operacional UDP do piloto;
não equivale a aceitação de risco MD5 nem autoriza falso positivo antes da revisão.

- Guard no ponto de I/O UDP, antes de encode/socket, e nas ações administrativas de
  salvar/testar. Perfil permitido exige simultaneamente NODE_ENV=test, opt-in explícito
  AUTH_RADIUS_UDP_LAB=true e allowlist estrita de endereços/portas do laboratório.
  Produção e development recusam UDP mesmo com flag e allowlist. Falta/invalidade nega.
- Allowlist limitada, IPv4 literal privado e porta inteira válida; correspondência
  exata de endpoint primário/secundário. Runner deriva valores apenas de recursos
  descartáveis inspecionados, sem autorizar toda RFC1918/loopback automaticamente.
- Parser consegue ler configuração UDP herdada para diagnóstico/migração. Configuração
  ativa bloqueada mantém has=true: não remover/ignorar linha nem liberar fallback
  local/LDAP. Recuperação break-glass continua disponível. GET público distingue
  necessidade de TLS de corrupção; não abrir reset de corrupção para config válida.
- UI operacional oferece TLS; configuração UDP persistida pode ser convertida para
  TLS com validação normal e revogação atômica. Configuração por arquivo permanece
  somente leitura e orienta atualização pelo operador. Histórico UDP anterior permanece
  visível como histórico, sem autorizar nova conexão.
- Testes comprovam negação antes de encode/socket em produção com flag forçada,
  allowlist ausente/inválida/endpoint ou porta diferente, secundário não permitido,
  diagnóstico operacional e config herdada sem fallback. Laboratório positivo mantém
  credenciais sintéticas, isolamento e limpeza; TLS real/MFA/regressões permanecem.
- Revisão S4790 final deve verificar todos os chamadores e que MD5 operacional ocorre
  somente no formato de protocolo dentro de TLS autenticado. Perfil de teste explícito
  não é uma promessa de ausência de risco se operador implantar produção como teste;
  essa configuração é incompatível com operação suportada e deve ser documentada.

Usuário autorizou corrigir os bloqueios encontrados no Sonar para finalizar a frente.
Parecer independente **GO_WITH_RISKS** para correções focais; esta autorização permite
reexecutar o gate consolidado após diagnóstico, sem alterar thresholds/exclusões/regras,
sem inferir homologação humana nem autorização de commit/publicação.

Baseline falha preservada em sonar-validation-20261216.json: testes/coleta incompletos,
new_coverage78,7%, diff local39,3%,8achados e REVIEW_SOURCE_CHANGED. Os dois percentuais
têm bases distintas e não podem ser substituídos um pelo outro.

Escopo: aplicar compatibilidade TypeDoc já existente no postinstall ao node_modules;
incluir radius no overlay de dependências JS do harness terminal com validação do lock;
não aumentar timeout da fixture frontend sem causa demonstrada (passou isoladamente);
ampliar testes comportamentais e coleta real de cobertura com provenance por candidato;
corrigir achados de comparação, regex e execução de binários; revisar individualmente
MD5 exigido pelo protocolo e tmpfs privados descartáveis, sem esconder algoritmo/caminho.
Renovar somente a ocorrência SQ-0165 comprovadamente stale, após evidência independente.

Aceite: testes focais das correções, lint/typecheck aplicáveis, cobertura completa sem
instrumentação/exclusão que omita fontes tocadas, revisão individual dos8achados e de
SQ-0165, evidência correspondente ao candidato e uma execução integral consolidada
com testes/cobertura/scanner/reviews/gate realmente aprovados. Uma falha mantém frente
aberta; não repetir gate integral automaticamente antes do diagnóstico focal.
Manter documentação/roadmap e estado LOCAL_WIP corretos; código permanece no worktree.

## Resiliência, recuperação e RadSec — autorizado em 2026-12-15

Usuário aprovou as três melhorias propostas (recuperação segura de configuração
corrompida, servidor secundário/failover, histórico operacional) e implementação
RadSec/TLS se viável. Planejamento independente: **GO_WITH_RISKS**. Escopo permanece
NA-0223/LOCAL_WIP, sem commit/publicação/Sonar durante desenvolvimento. Reutilizar
Integration JSON e Redis existentes; sem migration/dependência nova prevista.

Critérios observáveis:
- Transporte UDP legado continua compatível; RadSec usa TLS nativo com TLS1.2 mínimo,
  verificação de cadeia/validade/nome e autenticação mútua por certificado. Nenhuma
  opção para ignorar verificação. Destino IPv4 privado permanece separado do nome
  esperado no certificado; portas explícitas,2083 padrão TLS. Segredo interno RadSec
  fixo conforme RFC6614, sem tratar esse valor público como mecanismo de segurança.
- Certificados/chave limitados em tamanho e validados; material sensível cifrado no
  banco, nunca devolvido em GET/histórico/log. Campos omitidos preservam material
  salvo somente quando configuração anterior íntegra. Arquivo legado prevalece
  somente leitura; mudança ativa invalida versões de sessão atomicamente.
- Servidor secundário opcional usa mesmo transporte e credenciais de confiança.
  Apenas indisponibilidade técnica permite uma tentativa no secundário; Reject,
  Challenge, certificado/nome inválido e resposta adulterada não permitem contornar
  a decisão. Nunca reduzir TLS para UDP. Prazo total, conexões, buffers e concorrência
  limitados; tratar frames TLS fragmentados/coalescidos e fechar sockets em falha.
- GET administrativo distingue configuração ausente, íntegra e corrompida sem
  revelar conteúdo inválido. Corrupção ativa mantém login comum bloqueado; não
  transformar erro de descriptografia em ausência de RADIUS.
- Recuperação exige sessão da própria conta break-glass validada, senha local e
  TOTP atual verificados no servidor, limitação de tentativas e auditoria sanitizada.
  Operação transacional invalida sessões afetadas preservando recuperação. Não
  simplesmente remover config se isso reativar LDAP: usar marcador explícito de
  recuperação bloqueada até substituição integral, ou política de bloqueio equivalente
  revisada. Configuração inválida não pode preservar segredo por omissão.
- Histórico administrativo por tenant limitado a90entradas e7dias, com data,
  origem login/teste, resultado, transporte, servidor primário/secundário e duração.
  Categorias fechadas; nenhum usuário, senha, token, endereço, PEM ou erro bruto.
  Falha de telemetria não deve transformar autenticação rejeitada em aceita nem
  derrubar autenticação válida; indisponibilidade da consulta deve ser explícita.
- UI mantém estados de erro/carregamento/salvar, campos sensíveis vazios após uso,
  labels nativos, confirmação de impacto, recuperação com aviso e histórico legível.
  O teste de autenticação continua sem criar sessão e não substitui MFA NodeAccess.

Contrato a consolidar entre implementadores: GET/PUT existentes estendidos com
transport, secondary e tls; GET público retorna somente flags de material TLS salvo.
POST /recover recebe password/token; GET /history retorna entradas sanitizadas.
DTOs finais e comportamento do marcador de recuperação devem constar da evidência.
Decisão consolidada: recuperação grava marcador recoveryRequired com linha enabled=true;
has mantém bloqueio e get recusa autenticação. Público apresenta estado recovery e
enabled=false. Salvar substituição íntegra ainda desativada preserva marcador, permitindo
diagnóstico mas mantendo bloqueio; somente ativação validada remove marcador. canRecover
é verdadeiro apenas para corrupção e sessão da conta de recuperação válida.

Validação: baseline focal antes de edição; TLS local e FreeRADIUS real com mTLS,
certificado desconhecido/expirado/nome incorreto, recusa sem cliente autorizado,
framing e prazo; failover técnico versus Reject/Challenge e ausência de downgrade;
recuperação autorizada/negada/replay/tenant/corrupção, isolamento e limite do histórico;
regressões UDP/login/MFA/revogação, navegador e revisão independente. Homologação
humana/produção seguem separadas. Sonar somente no fechamento da versão.

Referências verificadas: RFC6614 https://www.rfc-editor.org/info/rfc6614/ e guia
FreeRADIUS3.2 https://www.freeradius.org/documentation/freeradius-server/3.2.7/howto/protocols/proxy/enable_radsec.html.
Rollback requer recuperação administrativa e tratamento explícito das configurações
TLS/recuperação persistidas; versão antiga não pode ignorá-las e habilitar fallback.

## Incremento administrativo — autorizado em 2026-12-15

Pedido: telas administrativas RADIUS em Integrações. Revisão independente de planejamento:
GO_WITH_RISKS. Amplia explicitamente o piloto anterior sem UI; reutiliza Integration
(provider string radius, JSON por tenant), crypto existente e guards administrativos,
sem migration nem nova dependência. Código permanece no worktree LOCAL_WIP.

Critérios de aceite:
- Cartão RADIUS junto às integrações de identidade; carregar, salvar, erro, sucesso,
  segredo ausente/preservado/substituído e configuração legada somente leitura.
- GET/PUT /api/v1/integrations/radius, tenant obtido da sessão administrativa.
  DTO público: enabled, source (database/file/none), readOnly, address nullable,
  port, timeoutMs, hasSecret, recoveryReady, localLoginEnabled, ssoRequired, updatedAt nullable.
  PUT recebe enabled/address/port/timeoutMs/secret opcional; nunca retorna segredo.
- Configuração persistida cifrada, validação idêntica ao piloto (IPv4 privado,
  segredo ASCII32..128, timeout500..5000), fonte dinâmica sem cache obsoleto.
  Arquivo legado prevalece e bloqueia gravação da UI; erro de config/DB nunca habilita fallback.
- Habilitar exige recuperação validada; gravação define localLoginEnabled=false
  atomicamente. Desabilitar não restaura login local automaticamente. SSO obrigatório
  impede ativação RADIUS; continua restringindo senha comum. Trial não pode gravar nem testar.
- Mudança efetiva de configuração ativa/ativação/desativação invalida sessionVersion
  de usuários afetados na mesma transação; preservar conta break-glass validada.
  Confirmar impacto na UI. Não alegar revogação imediata de acesso sem evidência dos guards.
- POST /test-authentication recebe username/password efêmeros para a configuração
  salva (inclusive desabilitada); responde status accepted/rejected/unavailable e checkedAt.
  Usa cliente RADIUS validado, rate limit e limites existentes; sem criar sessão NodeAccess,
  sem persistir credenciais, sem confundir envio UDP com teste bem sucedido.
- Auditar mudanças sem segredo; revisar endpoints genéricos de integrações para impedir
  exposição/bypass de configuração e isolamento entre tenants. Sem inventar entitlement novo.
- Testes focais backend (permissões/tenant/segredos/política/revogação/diagnóstico),
  frontend e navegador com API/FreeRADIUS reais, lint/typecheck/build, revisão independente.
  Sonar pendente para fechamento. Manual manifest não mapeia IntegrationsView nesta base;
  reavaliar caso novos arquivos alterados sejam mapeados. Terminal/SSH fora do incremento.

Rollback: remover wiring/UI do incremento preservando arquivo piloto; não habilitar
fallback silencioso ao ignorar uma integração persistida ativa. Antes de rollback operacional,
desabilitar a configuração sob recuperação administrativa e revisar política/sessões.


## Correção NA-0223-UX-01 — autorizada em 2026-12-15

Continuação após achado do navegador: reproduzir e corrigir aviso de expiração após
logout voluntário. Baseline focal com interceptor/store/handler reais reproduziu
401 tardio→refresh sem token retorna false→aviso indevido. Revisão GO_WITH_RISKS:
guard mínimo em services/api.ts, somente401 quando accessToken e refreshToken estão
ambos ausentes, antes do ramo de refresh. Rejeitar o erro original, sem reautenticar
nem disparar aviso/limpeza global. Handler de expiração e store permanecem preservados.
Critérios:401 tardio protegido e refresh tardio apóslogout sem aviso; expiry com sessão
ativa continua notificando/limpando; refreshválido e falhastransitórias preservados;
logoutbest-effort falho não se apresenta como revogação de servidor. Navegador real
com resposta401 tardia controlada, sem mock de autenticação, confirma feedback e Redis.
Escopo api.ts/testes/harness/evidências. Não cobre refreshjáemcurso anteslogout nem
reimplementa coordenação de sessões. Sem alteração de arquivo mapeado no manual, área
útil do terminal ou transporteSSH; Sonar acumulado no fechamento. Estado LOCAL_WIP.

## Incremento navegador — autorizado em 2026-12-14

Usuário autorizou seguir após a validação com persistência real. Ensaiar frontend
compilado em Chromium, API/DB/Redis/FreeRADIUS descartáveis e chamadas reais sem mocks.
Cobrir senha recusada→correção, MFA inválido/válido, sessão autenticada, logout e
recuperação local com RADIUS indisponível. Servidor estático de teste somente loopback,
proxy fixo para API própria; nenhuma instalação existente. Capturas com campos e
identidades mascarados, sem traces/storage/token/senhas. Relatório sanitizado e hashes.
Escopo previsto: tooling/evidências; sem redesenho da UI nem painel de configuração.
Falhas funcionais que impeçam login existente serão tratadas como correções necessárias,
com regressão focal e revalidação do manual se arquivo mapeado for alterado.
Ensaio automatizado não equivale a homologação humana; Sonar segue no fechamento.
Correção necessária de evidência: build detectou revisão identity desatualizada no
catálogo da Central de Segurança após auth.service/guards. Revalidar individualmente
as afirmações e renovar somente o controle afetado, sem desabilitar gate ou afirmar
RADIUS em produção. Catálogo fica no worktree junto às fontes correspondentes.

## Incremento com persistência real — autorizado em 2026-12-14

Continuação solicitada pelo usuário: laboratório automatizado descartável com migrations
MySQL, Redis, FreeRADIUS e entrada real server.ts do backend. Revisão GO_WITH_RISKS:
API em contêiner/rede internal sem portas publicadas, ambiente explícito e dotenv
vazio; runner no host acessa IPs privados obtidos da inspeção dos contêineres próprios.
Docker28 não publica portas em rede internal (diagnóstico local). Nenhum banco/configuração
existente. Seed exclusivamente sintético, credenciais
privadas removidas no cleanup. Validar MFA→sessão Redis, Reject→MySQL, indisponibilidade
sem bloquear senha, recuperação local, revogação e rate limit real. Não implica navegador,
homologação humana ou produção. Sem alteração planejada de runtime; harness e evidências.

## Incremento de integração — autorizado em 2026-12-14

Usuário autorizou seguir após o laboratório. Desenho revisado independentemente:
GO_WITH_RISKS para piloto server-managed, sem UI/migração/JIT. Configuração opcional
AUTH_RADIUS_CONFIG_FILE, JSON bounded por tenant, arquivo regular sem symlink, owner
root/euid e sem permissões grupo/outros; inválido falha startup. IPv4 literal privado
ou loopback, segredo forte, PAP/UDP e timeout limitado. Config estática exige restart;
rotação de servidor/segredo exige revogação explícita das sessões existentes, não
prometer que restart revoga JWTs. Desabilitação bloqueia MFA/refresh RADIUS.

Seleção radius_only antes de login standard, com conta break-glass validada primeiro;
ausência de recuperação válida bloqueia o piloto. SSO obrigatório continua restringindo
senha comum. Configurar também localLoginEnabled=false na política existente para
alinhar sua apresentação; arquivo é override operacional explícito do piloto.
Usuário pré-cadastrado/ativo/tenant/bloqueio verificado antes e depois da rede; modo
revalidado depois e antes de ações MFA/emissão/refresh. AuthMethod e IdentityProvider
próprios radius. Reject conta senha incorreta; falhas técnicas/Challenge não incrementam
bloqueio por senha. Trials recusados antes de rede. Vault/extensão permanecem fail-closed.

Dependência necessária: radius@1.1.4 fixado somente como codec de requisição PAP/MA.
Avaliação constatou comparação UTF8 inadequada em verify_response; NÃO usar esse método
nem decode. Wrappers antigos e cliente smartradius examinado não satisfizeram validação
MA/origem. Implementar verificador protocolar estreito usando primitivas Node, sob
revisão independente: tamanho20..4096 exato, TLVs válidos, ID/código esperado, MA único,
sem Proxy-State, ResponseAuthenticator e MessageAuthenticator via timingSafeEqual.
Socket UDP conectado, destino fixo, prazo absoluto, uma tentativa, concorrência e
quantidade de pacotes limitadas; username<=253bytes e password1..128bytes, sem truncar.
Validar com FreeRADIUS real e respostas adulteradas, não apenas fixtures próprias.

Arquivos previstos: config/provider/client RADIUS e testes; unions, AuthService,
TenantAuthPolicyService, env/container; harness HTTP/laboratório e documentação operacional.
Testes incluem Accept→MFA→tokens com método radius, rejeição/timeout/Challenge/adulteração,
recuperação, política alterada, tenant/estado inválido, refresh e regressões locais/LDAP.
Nenhuma mudança no terminal, protocolo SSH ou UI. Sonar adiado ao fechamento da versão.

## Incremento anterior — laboratório autorizado em 2026-12-14

Revisão independente GO_WITH_RISKS para o laboratório, sem alterar autenticação runtime.
Worktree `.tmp/NA-0223-radius-worktree` criado na base local conferida com master e
origin/master; sem fetch remoto ou publicação. Ferramentas em `tools/radius/`.
Usar FreeRADIUS 3.2.11 oficial fixado por digest, rede Docker internal sem portas
publicadas, arquivos sintéticos privados e cleanup dos recursos próprios. Casos:
Accept, senha incorreta, usuário inexistente, segredo incorreto, Message-Authenticator
ausente e timeout. Relatório sanitizado, opt-in explícito e nenhum segredo em argv/log.
Radclient com verificação de Message-Authenticator; não declarar suporte de produção.

Este incremento testa protocolo/ambiente. Não injetar RADIUS no slot LDAP para alegar
integração: AuthMethod e seleção por tenant ainda precisam de desenho próprio. Login
NodeAccess/MFA/HTTP com RADIUS permanece etapa posterior, sem aprovação antecipada.

## Pedido e objetivo
Usuário escolheu NodeAccess como cliente de um servidor RADIUS existente. Não há
servidor disponível: pediu baixar/configurar um laboratório e testar junto ao NodeAccess.
META-049. Servidor RADIUS próprio e administração de servidor existente ficam como
ideias futuras separadas, sem implementação nesta frente.

## Contexto e descoberta
IdentityProvider já abstrai autenticação, mas não inclui radius. AuthService.login
seleciona local/LDAP segundo política do tenant e depois verifica usuário ativo,
tenant, bloqueio e MFA. TenantAuthPolicyService também controla método/política.
Integrar apenas um cliente de protocolo não comprova login completo no produto.

## Escopo inicial proposto
- Laboratório descartável FreeRADIUS, rede isolada, credenciais sintéticas, imagem
  oficial com versão/digest registrado e limpeza dos recursos próprios.
- Provedor RADIUS ligado explicitamente ao tenant; configuração/segredo protegidos,
  sem expor credenciais em respostas, logs ou documentos.
- Piloto com usuários previamente cadastrados no tenant, sem provisionamento JIT,
  associação por atributos livres ou concessão automática de privilégios.
- Preservar MFA NodeAccess, bloqueio, auditoria, sessões e fluxos local/LDAP/OIDC.
- Rejeição, timeout, resposta inválida e desafio não suportado não autenticam nem
  provocam fallback silencioso; política de recuperação administrativa explícita.
- Primeira entrega de laboratório; compatibilidade de transporte/método com servidor
  externo e requisitos de produção serão documentados antes de promover o piloto.

## Decisões técnicas e limites atuais
Contrato do piloto implementado conforme incremento acima. Identificador é e-mail
completo; configuração por arquivo privado; biblioteca usada somente como codec com
verificador próprio revisado. Sem Challenge interativo. RADIUS pendente de MFA captura
sessionVersion e a confere na resolução e emissão final. NUL em credenciais PAP recusado.
Transporte moderno, operação em produção, UI e persistência real no E2E permanecem
fora da validação atual; ver [pilot-operations.md](pilot-operations.md).

## Critérios de aceitação e validação planejada
- Access-Accept correto chega ao MFA existente; login só conclui após MFA válido.
- Senha incorreta, usuário ausente/inativo, tenant errado e bloqueio rejeitados.
- Timeout, indisponibilidade, segredo incorreto, resposta adulterada e desafio não
  suportado falham de forma segura, sem sessão ou fallback local não autorizado.
- Credenciais e segredo compartilhado ausentes da auditoria/respostas/logs.
- Regressões de login local, LDAP/OIDC, MFA e política de tenant.
- Ensaio com servidor real descartável + fluxo NodeAccess; teste direto radtest
  sozinho não conta como integração completa. Evidências distinguem cada camada.
- Lint/typecheck/testes focais; manual se houver fluxo mapeado; Sonar no fechamento
  da versão conforme decisão de 14/12, preservando falhas anteriores.

## Riscos e recuperação
Mudança em autenticação pode bloquear administradores ou aceitar identidade no tenant
incorreto. Desenvolver em checkout isolado, habilitação explícita e piloto limitado;
manter caminho administrativo de recuperação testado. Não alterar produção, sessões,
MFA ou bancos existentes durante o laboratório. Rollback remove habilitação do piloto
e recursos próprios, preservando usuários e evidências. Migração ainda não definida.

## Baseline e estado
Base local888474f73, branch feature/NA-0223-20261214-radius-login,
worktree .tmp/NA-0223-radius-worktree, LOCAL_WIP. Sem commit/publicação/migração.
Baseline própria40testesPASS; candidato backend com236testesPASS/17arquivos,
harness6PASS, lint/typecheckPASS e HTTP+FreeRADIUS/TOTP reaisPASS usando persistência
sintética. Run0038201ad6d480e3 e hashes conferidos; ver test-results.md.

## Próximo incremento
Homologar em instalação descartável completa com DB/Redis e usuários reais de laboratório,
validar operação/recuperação e UX/configuração administrativa conforme escopo a definir.
Decidir transporte de produção/RadSec e revisão de segurança do cliente antes de promover
piloto. Sem aumento implícito para accounting/HA/JIT/Challenge. Sonar integral no fechamento
da versão; não aprovar produção pelos testes focais.

## Referências
- apps/backend/src/modules/auth/identity-provider.ts
- apps/backend/src/modules/auth/auth.service.ts
- apps/backend/src/modules/auth/tenant-auth-policy.service.ts
- Imagem/documentação oficial: https://hub.docker.com/r/freeradius/freeradius-server/
- Teste de servidor: https://wiki.freeradius.org/guide/Radtest

### Fontes da decisão do cliente

- Codec fixado: https://www.npmjs.com/package/radius e https://github.com/retailnext/node-radius/blob/master/lib/radius.js (verificador da dependência não usado).
- ResponseAuthenticator: https://www.rfc-editor.org/rfc/rfc2865.html#section-3
- MessageAuthenticator: https://www.rfc-editor.org/rfc/rfc2869.html#section-5.14
- Exigência de MA no perfil: https://www.kb.cert.org/vuls/id/456537

### 2026-12-16T03:06:00-03:00 — Ajuste focal após gate
Correção necessária S3403 no harness: manter a comparação HTTP401 em variável local
numérica, preservando captura da evidência. Nenhuma mudança no produto ou critérios.
Revisão MD5 usa ator temporário restrito porque token de leitura não oferece transições.
Gate integral novo permanece obrigatório; homologação humana não é inferida.

### 2026-12-16T03:45:20-03:00 — Validação local concluída
Candidato7145d9b47 com testes/cobertura aprovados e QualityGateOK após reconciliação
individual revisada; evidências sonar-final-validation-20261216.json e parecer independente.
Homologação humana/PKI de destino e publicação permanecem pendentes. Documentação final
registrada somente no canônico, preservando SHA do código validado.
