# NA-0223 — Correções finais após CI, 2026-12-16

## Estado e alcance

PR115: https://github.com/jefersonfq/NodeAccess/pull/115. Base da frente:
`888474f73ca0e9010fd7697834d71caef47f6ff9`. SHA remoto reprovado:
`014224507977eb6224c679904a74342eb17052a9`. Correções locais consolidadas para
commit autorizado e novos testes; este documento não aprova merge nem deployment.
Homologação humana e PKI produtiva foram adiadas pelo usuário, não realizadas.

## Falhas preservadas

CI anterior:15 checks PASS, incluindo dependências/testes/build/segredos, e2 FAIL.
`upgrade-restore` chegou ao scan `security:images`: sete imagens analisadas, banco
Grype válido; três achados Go no DockerCLI e duas ocorrências MySQL/OpenSSL fora da
versão exata triada. `sonar-real`: Vitest5471 PASS, Node1224 PASS/1 FAIL e18 harnesses
browser PASS; cobertura diff48,8552%/Sonar49,4%, duplicação nova3,81218% contra3%.
Zero novos issues/hotspots não anula os demais bloqueios. Análise do merge sintético
não substitui a aprovação local anterior nem aprova código posterior.
Evidências: `.tmp/NA-0223/ci-0142245-images` e `ci-0142245-sonar`.

## Go e políticas de imagem

Builder atualizado para `golang:1.26.12-alpine3.24` por digest oficial verificado:
`sha256:331a6c8bb44067c328e5bf9b1dece056b1583432ece8f14fd160166c12fc98ef`.
DockerCLI29.9.2 e checksum do tarball preservados; compilação continua com dependências
vendorizadas, rede desabilitada e GOTOOLCHAIN=local. A versão Go publicada em08/12
corrige os pacotes afetados; fonte: https://go.dev/doc/devel/release#go1.26.minor.
346 testes de políticas PASS; build focal e versão embutida Go1.26.12/CLI29.9.2 PASS.
Tentativas iniciais falharam por ownership/buildx; solução restrita ao processo:
grupo primário jeferson, suplementar docker e DOCKER_CONFIG privado. Nenhuma configuração
global foi alterada. Evidências: `.tmp/NA-0223/go-image-fix/`, incluindo manifest,
origin.json e build-correct-groups-result.json. Scan integral das imagens permanece pendente.

Usuário aprovou as duas renovações individuais MySQL/FIPS propostas em
[mysql-image-triage-proposal-20261216.md](mysql-image-triage-proposal-20261216.md),
conforme procedimento NA-0181. Revisão Oracle/OpenSSL distinguiu canal FIPS epoch10
do RPM regular epoch1. Replay offline das duas renovações/negativos PASS; não é scan.
Aplicação restrita a reviewedAt, versões/motivos de openssl-libs3.5.10 nas ocorrências
ELSA-2026-50075 e ELSA-2026-500448; imagem/distro/advisory/fix/severidade e GnuTLS
preservados. Expiração original19/12 mantida, sem ampliação genérica. Prova:
`.tmp/NA-0223/mysql-approved-application.json`. Após aplicação, `node --test
scripts/security/image-policy.test.mjs`: **3 PASS/0 SKIP,99,88 ms**; log
`.tmp/NA-0223/mysql-approved-policy-tests.log`. Novo scan ainda pendente.

## Provisionamento e duplicação dos harnesses

Removida dependência de ID Docker local fixo. O helper prepara dependências por digest,
constrói runtime do candidato com iidfile e verifica ID imutável; opt-in, isolamento,
cleanup de recursos próprios e DOCKER_CONFIG privado preservados. Hashes incluem
helper de imagens, browser e Dockerfile. Unitários focais:5 PASS/1 SKIP opt-in;
provisionamento real PASS com dependências em cache; caminho pull comprovado somente
por unidade. Não se alega daemon novo nem teste real com todas as imagens ausentes.

Duplicação diagnosticada nos dois harnesses de navegador foi extraída para
browser-case-helpers.mjs, sem alterar auth.service de produção. Preservados assertions,
URLs privadas, tenant sintético, MFA, origem restrita, oito capturas/máscaras distintas
e cleanup em setup parcial. Sintaxe de3 arquivos e verificações privadas de config
fail-closed, cleanup parcial, confirmação, labels e API PASS; capturas byte a byte
preservadas. `fullstack-lab.test` sem opt-in:2 PASS/1 SKIP; não foi laboratório real.
Revisão independente estática favorável/condicional; novo Sonar deve medir duplicação,
sem inferir percentual aprovado pela extração. Evidências: browser-helper-extraction
sob `.tmp/NA-0223/` e provisioning-fix no worktree.

## Laboratório V8: falha anterior e resultado final

Primeira rodada: fullstack f4f4ec991b5f029b com quatro fases browser PASS e TLS
ffa963d574545dc7 com cinco checks PASS; ambos cleanup confirmado. Porém o teste
Node agregado foi CANCELLED por timeout900000ms após preparação/builds, exit1,
resultado global FAIL em908879,336ms. Fontes estáveis, zero containers remanescentes.
Falha preservada em `.tmp/NA-0223-radius-worktree/.tmp/provisioning-fix/initial-final-result.json`.

Por autorização, orçamento agregado passou de15 para30min; workflow mantém60min.
Assertions, opt-in, casos, prazos de autenticação e limites operacionais não foram
relaxados. Após a correção, focais5 PASS/1 SKIP e sintaxe PASS; reexecução completa
com V8: **3 PASS/0 FAIL/0 SKIP, exit0,678223,539ms (~11min18s)**. Fullstack
5de3532a578c126e: normal/outage/admin/resilience PASS e cleanup confirmado. TLS
7c465bdef708e444: accept/reject mTLS, hostname inválido recusado, failover apenas por
indisponibilidade e ausência de failover em Reject PASS; cleanup confirmado.
Fontes estáveis, zero containers RADIUS restantes. Evidência final:
`.tmp/NA-0223-radius-worktree/.tmp/provisioning-fix/final-result.json`.
Caches Docker legítimos mantidos; resultado focal, não novo Sonar/CI integral.

## Preflight de evidências e segurança

202 sourceSha das decisões Sonar conferidos válidos; isso preserva a revisão existente,
sem aprovar novas métricas. As51 exceções Gitleaks anteriormente aprovadas continuam
exatas e separadas da decisão MySQL. Scan fresco:91 ocorrências,91 correspondências
exatas à baseline97, zero pendências; snapshot3794 arquivos estável antes/depois.
Imagem local fixada, --pull=never e --network none, sem alteração de fontes/exceções.
Artefatos: `.tmp/NA-0223/gitleaks-after-ci-fixes/`. Preflight não substitui security completo.

## Entrega, coordenação e próximos gates

Correções LOCAL_WIP; candidato anterior COMMITTED/PUSHED, PR_OPEN115.
MERGED/MASTER_SYNCED pendentes. Novo commit/checks devem identificar o SHA efetivo;
nenhuma aprovação integral é transferida automaticamente. Parecer independente
[final-integration-review-20261216.md](final-integration-review-20261216.md) preservado
sem mudar sua conclusão condicional/BLOCKED para merge até satisfazer os gates.

Roadmap já consolidado uma vez nesta interação: META-049/META-057,59 IDs preservados,
somente Roadmap2027/Revisões alterados, Original2027 intacta; backup e prova
`.tmp/integration-roadmap-validation.json` preservados. Esta consolidação não escreve
a planilha. SFTP separado:10/10 ensaios reais PASS,32MiB em17min54s, performance limitada;
depende de sua consolidação/gate próprio. Nenhuma migração em banco existente,
nenhuma sincronização de código ao master e nenhum deploy.

Próximo passo: revisão final, commit autorizado, publicação do candidato e CI/Sonar,
scan de imagens e cobertura/duplicação correspondentes. Falhas anteriores mantidas
até resolução comprovada; homologação humana continua pendente.
