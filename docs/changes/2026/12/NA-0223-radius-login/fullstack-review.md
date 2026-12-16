# NA-0223 — revisão independente da persistência real

Data: 2026-12-14 (America/Sao_Paulo). Parecer: **PASS_WITH_WARNINGS**, restrito ao laboratório local. Estado: **LOCAL_WIP**; sem aprovação de publicação ou produção.

Base: `888474f73ca0e9010fd7697834d71caef47f6ff9`. Branch: `feature/NA-0223-20261214-radius-login`. Plano: [plan.md](plan.md).

## Evidência examinada

Revisão independente por leitura dos executores `tools/radius/fullstack-lab.mjs` e `tools/radius/fullstack-cases.mjs`, contratos HTTP, serviços de autenticação/rate-limit, repositório de usuários e registro de sessões. Não executei Docker nem repeti a suíte.

Relatório examinado: `.tmp/radius-fullstack/d55f3ea408171a3e.json`, no worktree da frente. Execução entre `2026-12-14T22:06:45.035Z` e `2026-12-14T22:08:37.203Z`; escopo `real-server-http-mysql-redis-freeradius`; `passed=true`, `cleanupVerified=true`, sem falha. Contém 20 verificações de aplicação/infraestrutura, seis verificações protocolares aprovadas e aplicação de 158 migrations em banco descartável.

O relatório identifica 16 hashes diretos e hash agregado de 959 arquivos rastreados: `a2f2a78a0c888f2ac18aacec1f20b528e5cba4b66a125a316c5fadeceb125374`. Recomputação independente concluída: **16/16 hashes diretos coincidem**, nenhum mismatch; **959 arquivos e hash agregado coincidem**. O sandbox inicialmente falhou na preparação com erro bwrap; a comparação somente de leitura foi concluída pelo fallback autorizado pela revisão automática. A evidência corresponde aos arquivos atuais examinados, sem inferir commit final.

## Cobertura e achados resolvidos

- HTTP real com bootstrap/container, MySQL, Redis e FreeRADIUS: Accept emite apenas desafio; TOTP inválido não cria sessão; TOTP válido produz JWT/refresh e metadata Redis com TTL positivo.
- Refresh mantém o contrato existente de renovar somente access token; revogação via sessionVersion no MySQL impede MFA pendente e refresh anterior.
- Reject incrementa contador; limiar persiste bloqueio; usuários inativos, excluídos, bloqueados, tenants ausentes/inativos e trial são recusados; rate-limit HTTP produz 429 com contador/TTL Redis.
- Indisponibilidade RADIUS não causa fallback local nem incremento de senha incorreta; recuperação break-glass continua exigindo MFA.
- Corrigida expectativa do teste de bloqueio: `lockAccount` zera `failedLoginAttempts`, em vez de persistir três tentativas. O teste agora verifica zero e `lockedUntil` futuro.
- A fase de indisponibilidade remove somente a chave de rate-limit da identidade sintética, evitando confundir throttling com indisponibilidade RADIUS.

## Contenção e recuperação

Rede Docker interna sem portas publicadas; endereços obtidos da inspeção dos contêineres próprios. O acesso do host ao IP privado da bridge substitui publicação loopback neste ambiente. O guard RFC1918 do worker é defesa adicional, não prova isolada de descartabilidade.

Segredos sintéticos em arquivos 0600 dentro de diretório privado, ambiente explícito e dotenv vazio. Montagens de fontes/dependências somente leitura; sem montagem do socket Docker na aplicação. Logs da API usam driver local limitado; diagnóstico exporta somente códigos reconhecidos, não corpo bruto de logs. Remoção dos contêineres também remove seus logs. Cleanup valida propriedade por label, contempla tentativas de criação e verifica ausência de recursos próprios; o relatório final informa sucesso.

## Limites e próximo estado

Sem bloqueador funcional identificado na revisão final do incremento. O snapshot de ausência de sessões observa chaves refresh e metadata, não todas as alterações possíveis no índice de sessões. A evidência é local e não equivale a homologação humana/browser, avaliação de produção ou transporte seguro fora do laboratório. PAP/UDP permanece limitado ao piloto. SIGKILL e interrupções do host não garantem cleanup automático.

Testes focais/lint/typecheck e regressões anteriores são registrados pelo orquestrador na evidência da frente; não foram reexecutados por este revisor. Sonar permanece **pendente para o fechamento da versão**, conforme decisão do usuário. Antes de ampliar o piloto, preservar os relatórios sanitizados e planejar homologação operacional/humana. Nenhum commit, push, merge ou encerramento de versão está aprovado por este parecer.
