# NA-0223 — Parecer independente final Sonar

Data: 2026-12-16, America/Sao_Paulo. **PASS de qualidade local** para o SHA
`7145d9b476be8d8cd331310031ffc384861504ea`, base
`888474f73ca0e9010fd7697834d71caef47f6ff9`. Checkout validado limpo.
Não representa homologação humana, implantação, merge ou autorização de publicação.

O validate:sonar integral terminou **FAIL**, preservado em
`.sonar-reports/validation-1797401189587-d46acfd7-ec81-4f5c-9ee5-9312894ff535/validation.json`.
Testes/cobertura estavam aprovados; restava a ocorrência MD5 revisada, ainda aberta,
e REVIEW_DECISION_CONFLICT porque o token de leitura não oferece falsepositive.
Esse resultado original não foi substituído ou reinterpretado como sucesso.

O suplemento `.sonar-reports/reconciled-1797403104617/validation.json` terminou **PASS**,
scanner exit 0, na análise `c2fcdfc8-21c1-4f40-8ba1-391220935984`. Consulta independente
somente leitura confirmou essa análise como a mais recente e vinculada ao SHA acima.
O export correspondente apresenta gate OK, nenhuma condição ignorada, cobertura nova
85,0%, duplicação nova 0,3208%, zero novas violações, zero issues exportadas e zero
hotspots pendentes. validationOutcome recalculado confirmou PASS sem falhas/avisos.

O ator temporário executou dry-run com exatamente uma proposta, aplicou somente
`SQ-NA0223-MD5` à issue `7f329fa3-9dc7-491e-b0ea-6aa6082f3fa8` e foi desativado segundo
a evidência do helper. Conferidos três eventos dessa mesma ocorrência: comentário,
intenção e solicitação de transição. Reconciliação final: 202 revisões inalteradas,
zero propostas, alterações ou ausências. A revisão contextual exige TLS operacional;
UDP permanece exclusivamente laboratorial, sem justificar MD5 genérico ou UDP produtivo.

Hashes recalculados e idênticos ao suplemento:

- Relatório original: `e79444ecbdd83ee95b887f16efa1c3ccdfd41cd7b87767d82a159f558ea6adbb`.
- Coverage summary: `8f50da276b0465b8d5c8fc0fcd7089933d9cd3bb876e2236af2826fed692ff81`.
- LCOV: `af439b11fdf6bab5e9b5659054949a55de6b791cb6caa2199214dd345e7bea50`.
- Fonte: `492eb5044dd9f01be1d67faba53916d0c5af194a1fe78ca28ac8b0b7e6abdd00`.

validateCoverageMetadata aprovado independentemente: inventário 1197/1197 completo,
754 hashes TypeScript conferidos, sem divergência; cobertura diferencial 87,778136%
(limiar 80%). Legado: linhas 75,8%, funções 72,77%, branches 67,14%, acima de 70/70/60.
Relatórios brutos: Vitest 5471 PASS/206 skip, Node 1225 PASS/12 skip, zero falhas;
18 harnesses browser concluídos com exit 0. A coleta integral foi reutilizada apenas
no segundo scan do mesmo SHA, com hashes preservados; não se alegam novas suítes.

Laboratórios da coleta final: fullstack `1a575d648971f7e3`, 22 verificações aplicação/infra,
31 Chromium e 6 protocolo PASS, cleanup verdadeiro, 24 hashes diretos atuais iguais;
TLS `0c2e6bcda5902143`, cinco verificações TLS PASS, cleanup verdadeiro e dois hashes
diretos iguais. Ambos registram o SHA final. O teste TLS direto não certifica MFA;
o laboratório integrado usa perfil de teste e não substitui homologação de PKI produtiva.

Revisor não executou novo gate nem alterou código, baseline ou planilha nesta revisão.
Este parecer fica somente no checkout canônico; o worktree validado permanece congelado.
