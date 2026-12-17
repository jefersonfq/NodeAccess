# NA-0223 — Revisão independente de resiliência e RadSec

Parecer: **PASS_WITH_WARNINGS**, revisão independente de candidato LOCAL_WIP.
Base `888474f73ca0e9010fd7697834d71caef47f6ff9`; candidato LOCAL_WIP no worktree da frente.

## Inspeção

Comparados plano autorizado, parser/configuração, cliente TLS e failover, persistência,
recuperação, histórico, rotas, wiring e componente administrativo. Não identificado
bloqueador remanescente na inspeção após as correções registradas abaixo.

TLS verifica cadeia/nome, exige certificado/chave cliente e TLS1.2 mínimo. Endereço
privado literal e nome esperado são separados; não há downgrade para UDP. Payload
RadSec usa segredo interno fixo; autenticação efetiva do transporte vem do TLS.
Buffers/frames limitados, deadlines e quotas compartilhadas entre login e diagnóstico.
Secundário só é utilizado para indisponibilidade técnica; Reject/Challenge e falhas
de integridade/certificado não liberam outra tentativa.

Recuperação exige conta break-glass validada, senha e TOTP; replay é bloqueado via
Redis e estado do usuário é revalidado dentro da transação Serializable. Marcador de
recuperação mantém autenticação comum bloqueada, inclusive após salvar substituição
desativada; somente ativação válida remove o bloqueio. Configuração inválida não vira
ausência de provedor. Configuração/política/versões de sessão mudam atomicamente.

Material TLS é cifrado e omitido da projeção pública. Limite de65535bytes do JSON já
cifrado é verificado antes de persistir/política/revogação, evitando extrapolar TEXT.
Histórico mantém projeção explícita sem identidades/credenciais/endereço/PEM, limite
de90registros e filtro de7dias, com guards por tenant/admin. Redis tem comandos
limitados e offline queue desabilitada; falha de observação não muda resultado de login.

## Correções solicitadas na revisão

- Parser recusa formatos inválidos de secundário e endpoint duplicado.
- Resposta TLS parcial encerrada ou expirada é falha de integridade, sem failover.
- Quotas são compartilhadas entre instâncias de login e diagnóstico.
- Deadline de rede é compartilhado entre tentativas; telemetria pode acrescentar
  até100ms por observação, sem redefinir sucesso ou rejeição da autenticação.

## Evidência focal

Revisor executou36/36testes de serviço administrativo, rotas e histórico em3arquivos.
Log privado `.tmp/resilience-independent-tests.log`; execução iniciada23:25:52, duração3.10s.
Execuções posteriores do implementador e laboratório final serão registradas com
seus próprios hashes; esta revisão focal não equivale a execução integral independente.

## Evidência final conferida

Run `43092f8d6e2fb913`:22checks aplicação/infra e31navegador
(normal7,outage8,admin8,resilience8),6checks de protocolo UDP,158migrations;
todos PASS e cleanupVerified=true. O ensaio de resiliência integra a aplicação,
FreeRADIUS/TLS, MFA, failover, histórico e recuperação com teste de replay TOTP.
Os6checks do campo protocolChecks não devem ser apresentados como6casosTLS;
essa contagem pertence à matriz UDP herdada do laboratório.

Revisor recalculou24/24hashes diretos, manifesto de1504fontes incluindo não versionadas,
e build218arquivos: todos coincidem com o relatório final. Fingerprint de fontes
`3c10f3bdef27da9454ad26c251e335315dbefa935c79d9526b25f97f7888407c`;
build `402c5674681a33c55127045d543b69669548f41a66d293e8d9be781b5628b838`.
Orquestrador inspecionou cinco capturas finais: TLS desktop/mobile, diagnóstico mobile,
histórico preenchido/traduzido e recuperação bloqueada, sem toast sobrepondo campos.
A conferência visual é atribuída ao orquestrador; o revisor conferiu código, testes focais
e fingerprints, sem alegar homologação humana.

## Limitações remanescentes

Homologação humana, publicação e adequação operacional da PKI de produção permanecem
separadas. Sem CRL/OCSP, DNS público, balanceamento ou pool persistente de conexões neste
incremento. Histórico operacional limitado não é auditoria durável de longo prazo.
Sonar permanece pendente para fechamento da versão. Relatório antigo de transporte
direto que herdou `nodeAccessLoginIntegrated=true` não prova login da aplicação; somente
o ensaio HTTP/MFA/navegador correspondente pode estabelecer essa evidência.
