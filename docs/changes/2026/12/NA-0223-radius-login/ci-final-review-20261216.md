# Revisão independente do CI final — NA-0223

Parecer em 2026-12-16: **PASS_WITH_WARNINGS no escopo remoto consultado**. O resultado não substitui a execução local ainda em andamento nem a homologação funcional, adiada por autorização do usuário. Não foram executados novos gates, Docker ou alterações de fonte nesta revisão.

## Candidato e proveniência

PR 115, head `6b2380c38234cbf639a607a215e259ace439c718`. O CI analisou o merge sintético `9c3ca7333d5e0d06dc6427b5fe511d9429de5d17`, cujos pais foram confirmados pela API: master `888474f73ca0e9010fd7697834d71caef47f6ff9` e o head do PR. Os logs de checkout do upgrade e macOS e o resumo Sonar concordam com esse merge; não são evidências de execução diretamente no SHA do head.

## Sonar remoto

[Run 49816022875](https://github.com/jefersonfq/NodeAccess/actions/runs/49816022875), artefato `sonar-real-result`: passed=true, failures vazio, coverageExit=0 e gate OK. Vitest: 5.471 PASS, 206 skips; Node: 1.228 PASS, 12 skips, zero falhas/cancelamentos; 18 harnesses browser com exit zero e sem timeout. Laboratório TLS e cobertura Python verificados. Os skips permanecem explícitos e não contam como testes aprovados.

Cobertura do diff: 87,7451%, limite 80%; cobertura nova Sonar: 87,9%; duplicação nova: 0,04608%, limite 3%; zero violações novas e zero hotspots pendentes. Inventário de cobertura: 1.199 fontes esperadas e reportadas, sem faltantes ou inesperadas; nenhum arquivo faltante no diff. A cobertura global de linhas continua 40,17%; não confundir com cobertura nova. Os limiares legados de serviços também passaram.

As 202 revisões individuais foram aplicadas no projeto efêmero (202 propostas, 202 alterações, nenhuma ausente), com 202 eventos de comentário, intenção e solicitação de transição. Comparação de baseline passou sem achados inesperados. A baseline declara uma ocorrência adicionada sujeita à revisão já documentada; não se trata de exclusão de regra. Configuração efetiva base/head tem o mesmo hash e contexto verificado; projeto privado verificado. Cleanup completo. O artefato sanitizado comprova esses agregados; não fornece export bruto de cada fonte/LCOV para nova reconstrução independente de todos os hashes.

## Imagens, upgrade e recuperação

[Run 49816022839](https://github.com/jefersonfq/NodeAccess/actions/runs/49816022839), job upgrade-restore: todas as etapas passaram. Os sete relatórios Grype estão presentes, todos PASS, com banco válido e nenhum achado High/Critical/Unknown sem triagem. Permanecem achados de outras severidades e triagens anteriores explícitas, portanto não se declara ausência de vulnerabilidades.

As duas renovações MySQL aprovadas estão aplicadas exatamente ao openssl-libs `1:3.5.10-1.0.1.el9_9`, para ELSA-2026-50075 e ELSA-2026-500448, mantendo expiração em 19/12/2026. A triagem anterior gnutls permanece separada. As demais triagens existentes de componentes permanecem visíveis. O backend não apresenta os bloqueios Go anteriores. O resumo de imagens não contém sourceSHA próprio: sua vinculação é pelo artefato, run, job e checkout.

O log do upgrade real contém passed=true e nove verificações: contratos de dados, upgrade MySQL 8.0.46 para 8.4.12, idempotência e contagens preservadas, restauração lógica nos volumes restore84 e rollback80 com contagens preservadas e persistência/contratos Redis 8.2.10. As verificações executaram, não foram puladas. O resultado de upgrade foi preservado no log; o artefato publicado contém os relatórios de imagens.

## Recuperação do CI macOS

[Run 49816022820, tentativa 2](https://github.com/jefersonfq/NodeAccess/actions/runs/49816022820): macOS executou e passou testes nativos, contratos de instalador e comando de versão. A falha de capacidade da tentativa 1 permanece registrada. A validação dependente do pacote Windows também executou e passou; não permanece SKIP. Os passos exclusivos de Windows pulados no macOS e a publicação de release pulada neste PR são condições esperadas, sem reivindicar publicação.

## Evidências e limites

Evidências privadas em `.tmp/NA-0223/ci-6b2380c38-final/`: APIs de run/job/commit, logs macOS/upgrade, artefatos originais e resumos extraídos. A revisão foi limitada aos runs indicados, sem novo monitor global. Triagens de imagens expiram em 19/12/2026. Integração continua condicionada à conclusão local e decisão do responsável; homologação humana permanece pendente.
