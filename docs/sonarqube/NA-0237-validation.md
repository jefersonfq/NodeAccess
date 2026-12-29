# NA-0237 — Validação da candidata 2.4.0

O [CI de c6540e6f8](https://github.com/jefersonfq/NodeAccess/actions/runs/52421529735) mediu 73,95% no diff. As nove ocorrências também apareceram na análise local. A tabela registra as linhas originais. A confirmação das correções depende de nova análise do commit e de revisão independente.

| Ocorrência | Alteração | Verificação focal |
|---|---|---|
| S7773 em layout-checks.cjs L59, padding esquerdo | Number.parseFloat | cartão e menu |
| S7773 L59, direito | Number.parseFloat | área reservada |
| S7773 L59, superior | Number.parseFloat | posição do cartão |
| S7773 L59, inferior | Number.parseFloat | posição do cartão |
| S3403 em page-layout-playwright.cjs L189 | comparar nomes de arquivos | sintaxe, revisar ambos os roteiros em navegador |
| S9383 L189 | comparar valores do mesmo tipo | sintaxe, revisar ambos os roteiros em navegador |
| S5443 em agent-smoke.mts L19 | perfil privado em diretório verificado sob a home do usuário | sintaxe e registro nativo isolado, ensaio completo do pacote pendente |
| S4036 L83 | Xvfb por caminho absoluto no Ubuntu | presença do executável |
| S4036 L115 | Python por caminho absoluto no Ubuntu | presença do executável |

Os novos testes exercitam o transporte, os estados do popup, a mensageria nativa e os diagnósticos de layout. Nenhuma alteração na baseline, nas exclusões ou nos limites. Acompanhar a nova análise no [PR 126](https://github.com/jefersonfq/NodeAccess/pull/126).

## Segunda análise

O [CI de 8260cbfdb](https://github.com/jefersonfq/NodeAccess/actions/runs/52428244749) mediu 83,12% no diff. No Ubuntu foram 83,24%. Restou S9383 na linha 189. A entrada padrão agora verifica o caminho do script chamado. A importação pelo segundo roteiro executa só a seleção alternativa. Os dois roteiros passaram no servidor isolado do projeto com avisos de ResizeObserver. A confirmação pelo scanner fica no PR.

## Terceira análise

O [CI de 1e2240b20](https://github.com/jefersonfq/NodeAccess/actions/runs/52435185070) passou os testes com 83,23% no diff. S9383 persistiu na linha 190. A regra do servidor local trata de promessas sem tratamento. A mudança da condição de entrada não resolvia o retorno da promessa pelo wrapper. A função agora trata a rejeição internamente e deixa de devolver uma segunda promessa descartada. A injeção de uma rejeição simulada confirmou código 1 e mensagem de erro. Ambos os conjuntos visuais passaram com avisos de ResizeObserver.

## Redis e comparação de CPEs

No [CI de 692a421fc](https://github.com/jefersonfq/NodeAccess/actions/runs/52506258165) surgiram dois achados S2871 em scripts/security/redis-image-policy.mjs.

| Linha original | Correção | Verificação |
|---|---|---|
| 7 | Ordenar os identificadores esperados com comparador de strings explícito | 14 testes focais e Grype |
| 57 | Aplicar o mesmo comparador às evidências do scanner, sem mutar as listas | Rejeição de CPEs duplicados e de configurações divergentes |

Os alertas e os critérios de classificação continuam inalterados. A confirmação pelo scanner segue no PR.
