# NA-0221 — Revisão individual de fixtures Gitleaks

Revisor independente: /root/ci_security_review. Data: 2026-12-04T07:47:24-03:00. Base: 311407961f2c67e0708e643b895e9fa091c5e696. HEAD documental inspecionado: b702b0eb69770d8f1f665739d08c181db05e5f08.

## Achados e identidade
Check static-and-secrets do PR114, job144991244392:43 ocorrências,41 revisadas e2 não reconhecidas após mudança de hash dos arquivos de locale. Regra private-key; linhas1054(en) e1057(pt-BR). Semgrep do mesmo job: zero achados/erros,1019 alvos.

| Arquivo | Linha | SHA256 anterior revisado | SHA256 atual |
|---|---|---|---|
| apps/frontend/src/locales/en.json | 1054 | d8b9917cefddb6308d53f2d9711796ff01a61cbe5aca0c15bd62921434bad2fe | b4f2f698ce3277bbc3e7c74cbc8fb98d0139588ce8c980f6a83731c165a0d98e |
| apps/frontend/src/locales/pt-BR.json | 1057 | bfe346a657efcc0da4b8a62bde73420e61d5bc51ba20c2664463f142c7e80da2 | e17016403080b95980323b76b180efc912a6ae41f925c2cd8901c7054ab9c9fe |

## Evidência da classificação
O SHA256 da base de cada arquivo coincide com o SHA previamente revisado no manifesto. A linha indicada pelo scanner permanece textualmente idêntica, na mesma posição. Comparação estrutural de todos os valores JSON contendo marcadores de chave privada confirmou igualdade completa com a base. Placeholders PEM completos têm corpo literal de reticências; o exemplo parcial de bastion continua apenas marcador textual incompleto. Não há conteúdo DER ou chave utilizável nesses exemplos. Não foram registrados valores detectados neste documento.

O diff da frente adiciona traduções SFTP, mudando o hash do arquivo inteiro sem mudar os exemplos. A revisão não autoriza novas chaves nem dispensa outros achados: escopo exato de regra, arquivo, linha e hash permanece ativo.

## Alteração restrita
Renovados somente fileSha256 e justificativa das duas entradas acima em security/gitleaks-fixtures.json. Outras47 entradas, ordem, regra, linha, policy e data global preservadas. Nenhuma regra, exclusão, threshold, script ou código de produto alterado por esta revisão.

## Validação
Ran: comparação de hash/linha/valores JSON com base e comparação estrutural do manifesto. Ran: security:scan completo com imagens fixadas por digest e redação integral, exit0/PASS em2026-12-04T10:48:45Z. Gitleaks43 ocorrências/43 revisadas/0 não revisadas; Semgrep0achados/0erros/1019alvos. Evidência privada .tmp/NA-0221-security-renewal/{scan.log,exit.json,reports/scan-summary.json}; relatórios brutos redigidos não entram no Git. Esse resultado não antecipa aprovação do gate remoto ou de todo o candidato.

## Revisão independente das correções pontuais de CI
Diff revisado: sftp.controller.test.ts e sftp.routes.ts. Os dois mocks de toBuffer continuam retornando Promise<Buffer> com bytes iguais; anotação unknown do header não altera as asserções de conteúdo. sftpRoutes mantém Promise<void> ao concluir o registro. Schemas, handlers, preHandlers/requireAuth e opções de rota permanecem iguais.

A remoção de async modifica teoricamente a forma de uma exceção síncrona durante registro: ela lança antes de retornar Promise. Os consumidores encontrados aguardam a chamada com await; o servidor a envolve em callback async em server.ts499, preservando a propagação da falha de inicialização. Não foi encontrado consumidor que dependa de .catch direto sobre o retorno. Não há mudança do transporte, autenticação ou permissão em runtime pelo diff.

Ran: leitura da evidência .tmp/NA-0221-ci-tests-fix.log confirmou2arquivos/54testes PASS; lint direcionado e lintchanged completo terminaram exit0, conforme resultado do executor principal e logs .tmp/NA-0221-ci-lint-fix.log / .tmp/NA-0221-ci-lint-all.log. Esses testes foram executados pelo principal e revisados aqui, não reexecutados pelo revisor. Manual foi revalidado pelo principal; este parecer não substitui gate Sonar/CI no novo SHA.

Conclusão da revisão: PASS para renovação individual e correções pontuais descritas, sem ampliação de escopo. Apenas manifesto e este documento foram editados pelo revisor.

## Renovação individual após três mensagens do download pela sessão

2026-12-04T08:52:49-03:00 — base100c950a5992c8c9be8d34fe3be75e26d86b43c7; revisão independente `/root/ci_security_review`. Diff estrutural de cada locale contém somente sftpTransfer.sessionDownloadError/sessionDownloadLimit/sessionDownloadUnavailable. As linhas1054(en)/1057(pt-BR) e os quatro valores com marcadores de chave privada em cada locale são exatamente iguais à base; a classificação anterior de placeholders sintéticos continua aplicável. Nenhum valor detectado foi impresso ou copiado para a evidência.

- `apps/frontend/src/locales/en.json`, linha1054: `b4f2f698ce3277bbc3e7c74cbc8fb98d0139588ce8c980f6a83731c165a0d98e` → `14b2ab5c592d7e71252291bb6878dc014faa98a446bcfcda9378ca9ec51e14dd`.
- `apps/frontend/src/locales/pt-BR.json`, linha1057: `e17016403080b95980323b76b180efc912a6ae41f925c2cd8901c7054ab9c9fe` → `23ed69d55ea7815a213ea27867d36bdab30d8cf88c4d7e761519e7566e377787`.

Alterados somente dois fileSha256. As47 demais entradas, ordem, regra, linha, reason, policy e reviewedAt global são idênticos a HEAD. Comparação estrutural e hashes: PASS. O security:scan de10:48:45Z acima é histórico; não foi repetido nesta renovação e não aprova antecipadamente as fontes novas. Scanner integral/CI fica com o coordenador. Evidência metadata-only em `.tmp/NA0221agent-validation/individual-renewal.json`.
