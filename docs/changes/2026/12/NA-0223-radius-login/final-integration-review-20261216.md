# NA-0223 — Revisão independente de integração

Data: 2026-12-16, America/Sao_Paulo.
PR: https://github.com/jefersonfq/NodeAccess/pull/115
Candidato remoto reprovado: `014224507977eb6224c679904a74342eb17052a9`.
Base: `888474f73ca0e9010fd7697834d71caef47f6ff9`.

**Parecer atual: BLOCKED para merge por falhas confirmadas em sonar-real e
upgrade-restore. GO condicionado para consolidar as correções locais e renovar
ensaios/gates; não é aprovação de merge.** Homologação funcional permanece pendente.

## Atualização após falhas da CI e revisão das correções

upgrade-restore concluiu scan com banco Grype válido e falhou por três achados Go no
Docker CLI e duas ocorrências MySQL/OpenSSL que deixaram de casar após atualização
do RPM. Diagnóstico: `.tmp/NA-0223/ci-0142245-images/diagnosis.md`. Usuário aprovou
especificamente as duas renovações MySQL, separadamente das exceções Gitleaks.
Delta conferido: somente reviewedAt, versões e motivos dessas duas entradas;
imagem/distro/advisory/fix/severidade preservados, GnuTLS intacto e expiração mantida
em 2026-12-19T00:00:00Z. Sem ampliação genérica ou nova aceitação de risco inferida.
Justificativa: mysql-image-triage-proposal-20261216.md.

Correção Go revisada: builder 1.26.12/alpine3.24 por digest, mantendo Docker CLI29.9.2
e checksum do tarball. Novo build/scan deve demonstrar remoção dos achados.

sonar-real remoto falhou por um teste Node do laboratório RADIUS, cobertura diferencial
48,8552%/Sonar49,4% e duplicação nova3,81218%, acima de3%. Zero novos issues/hotspots;
reconciliação concluída. Análise do merge sintético, sem substituir a local anterior.
Diagnóstico: `.tmp/NA-0223/ci-0142245-sonar/diagnosis.md`.

Revisão estática do laboratório: dependências por digest preparadas quando ausentes;
runtime construído do candidato com ID verificado substitui o ID local fixado.
Opt-in, isolamento e limpeza de diretório/containers próprios em falhas parciais
mantidos. Cache/imagens de build ficam no daemon por desenho. Helpers compartilhados
preservam URLs privadas, tenant sintético, MFA, origem restrita, asserções e oito
capturas; 202 hashes de fontes Sonar revisadas coincidiram no preflight. Novo Sonar
deve medir duplicação; a refatoração isolada não comprova percentual corrigido.

Implementador reportou primeira rodada V8 com fullstack/quatro fases browser e cinco
verificações TLS PASS, cleanup verdadeiro, mas comando global FAIL por orçamento900s
após preparação/builds. Falha preservada. O delta atual aumenta somente o timeout
agregado desse teste para1800s, preservando opt-in, casos, asserções e limites das
operações. O escopo adicionado de provisionamento/build justifica a mudança, sem
relaxar prazo de autenticação. Timeout Node é de orquestração; não substitui limites
dos subprocessos síncronos. Rerun focal de30min sob executor; resultado não presumido.

Condições de saída: rerun completo PASS com hashes/cleanup, scan de imagens corrigidas,
testes/cobertura/Sonar no novo SHA, duplicação abaixo do limite e checks de publicação
aprovados. Nenhum Docker/teste/CI executado pelo revisor nesta etapa.

## Consulta anterior preservada como histórico

As seções seguintes descrevem a consulta anterior às falhas acima, inclusive o estado
então limpo e os checks que naquele momento ainda estavam pendentes.

## Escopo e evidências conferidas

Leituras locais confirmaram HEAD correspondente ao candidato e worktree limpo.
O delta posterior à preparação de publicação contém criação da pasta temporária em
dois testes, atualização corretiva vue-i18n e lockfile, troca de origem CDN em dois
Dockerfiles mantendo versão/checksum do pacote, documentação e exceções Gitleaks
individualmente aprovadas pelo usuário. Nenhuma regra ou threshold foi reduzido.

Comparação independente do manifesto Gitleaks confirmou 48 novas entradas e três
renovações, exatamente correspondentes à proposta aprovada. As 46 entradas anteriores
restantes estão intactas; hashes atuais das fontes propostas coincidem. As exceções
continuam restritas a caminho, regra, linha e hash integral. Todas as fontes referidas
no manifesto de revisões Sonar também coincidem com os hashes documentados.

Não houve nova execução de teste, Docker, scanner ou gate pelo revisor nesta etapa.
A aprovação local anterior pertence ao seu SHA registrado; não foi apresentada como
substituta da CI no candidato atual. O monitor do implementador informou 15 checks
aprovados e sonar-real/upgrade-restore pendentes; esses resultados de checks não foram
consultados novamente pelo revisor.

## Governança remota consultada

API somente leitura confirmou PR aberta, não draft, head/base acima, mergeable=true
e mergeable_state=blocked. Consultadas todas as threads disponíveis: nenhuma thread,
sem próxima página; lista de reviews vazia. Não há solicitação de alteração pendente
nessas consultas.

Ruleset ativo `NodeAccess master quality and history` aplica-se à branch padrão.
Exige PR, resolução de threads e checks estritos: change-governance, static-quality,
tests, build, oidc-and-helm-compatibility, dependencies, static-and-secrets e sonar-real.
Requer zero aprovações formais; não exige code owner ou aprovação do último push.
Permite somente merge commit, impede exclusão/non-fast-forward e não oferece bypass.
A ausência de proteção clássica de branch não elimina esse ruleset ativo.

sonar-real é impedimento formal até aprovação. upgrade-restore deve igualmente
concluir para sustentar a validação dos Dockerfiles antes da integração; não consta
entre os oito contextos obrigatórios desse ruleset. Não foi identificado outro
impedimento de escopo, revisão ou governança nesta consulta.

## Limites e decisão do usuário

Usuário autorizou integrar à master antes da homologação funcional humana. Essa
homologação e a PKI do ambiente produtivo permanecem pendentes, sem serem marcadas
como realizadas. A integração SFTP é tratada em candidato separado, com evidências
próprias. Este parecer foi escrito apenas no projeto canônico; o worktree validado
permanece sem mudanças produzidas pelo revisor.
