# NA-0220 — Evidência de validação Sonar

Base: 311407961f2c67e0708e643b895e9fa091c5e696. Candidato LOCAL_WIP em feature/NA-0220-terminal-presence, .tmp/NA-0220.
Fontes congeladas: a3cf922aed426c184723f99d7a917bd974266e7897d45ceef87c26c12fd977da.
Esta evidência não representa aprovação do gate; testes/cobertura falhos continuam falhos mesmo se o servidor posteriormente indicar gate verde.

| Observação | Evidência | Situação |
| --- | --- | --- |
| Ambiente de worktree sem caminho local de dependências | Primeiras tentativas não completaram coleta | Corrigido: diretórios/cache locais e links por pacote; validate:environment PASS |
| Execução encerrada por sinal143 | Sem relatório final; causa não determinada | Não reutilizada como aprovação; execução supervisionada |
| Teste de envelope da extensão | Uma rodada resolveu em vez de rejeitar mutação; BA/BB decodificam o mesmo byte | Fora dos arquivos alterados; rodada final passou sem mudanças, observação mantida |
| Vault frontend Chromium | Caminho root/.tmp/v-... produz socket Unix longo demais no worktree | Falha na rodada final; não houve alteração de autenticação ou do teste |
| Novo coletor ausente na allowlist de diagnóstico CI | Teste de paridade detectou terminal-presence ausente | Corrigido;21 testes de diagnóstico e52 do coletor PASS |
| Laboratório TLS/AAA | SOAK baseline teve3 deadlines de200ms, socket encerrado e EOFError | FAIL; causas do atraso não determinadas; fontes fora do diff; cleanupVerified true |
| Presença no coletor real do navegador | snapshot, entrada, foco/input, geometria, agrupamento, saída, recuperação, expiração, fechar e mobile | PASS dentro da rodada final, sem conexões SSH extras |

Última etapa Vitest: 5320 testes,5119 aprovados,1 falha (Vault frontend),200 pendentes/opt-in. Etapa Node:1165 testes,1152 aprovados,1 falha (TLS),12 skipped.
Nenhuma exclusão, regra, threshold ou baseline de achados foi reduzida. accepted-findings.json e tabela de achados anteriores permanecem intactos; não existe achado novo aprovado por inferência.
Resultado final: FAIL, exit1; analysisVerified true, analysisId7abdc756-7bca-4845-83aa-fd4a2642d150. Navegador18/18 PASS. Cobertura local do diff79,301% (233 linhas/139 condições), abaixo de80; o período anterior do servidor mostrou83,2%, métrica distinta que não substitui o gate local. Revisões antigas retornaram REVIEW_SOURCE_CHANGED; não atualizadas automaticamente.
Depois do relatório foram adicionados8 testes de painel (28 focais PASS) e corrigido o laço abaixo. Simulação completa pós-correção PASS. Nenhuma nova análise/medição integral foi afirmada.

| Achado Sonar | Regra/local | Correção e evidência | Estado |
| --- | --- | --- | --- |
| 0ece0ecb-83a7-4c94-bb2c-17b8791ad476 | javascript:S2189, tools/frontend/terminal-presence-review.cjs:42 | while substituído por for com120 tentativas/100ms; simulação repetida PASS | Corrigido no código; reanálise pendente |
| 93cb6a11-79fa-43e8-9726-848004d87a97 | javascript:S2189, mesmo laço | Mesma correção, sem desativar regra ou aceitar finding | Corrigido no código; reanálise pendente |

Fingerprint final após a correção: 56216449be35041702749ede62f7eb16e6431c83cb100a55f03bf13ca9fb5c5e. Relatório Sonar anterior não aprova esse candidato final.

Registros funcionais: [plano](../changes/2026/12/NA-0220-terminal-presence/plan.md), [validação independente](../changes/2026/12/NA-0220-terminal-presence/test-results.md).
Relatórios privados: .tmp/NA-0220-sonar-final.log, .tmp/NA-0220/coverage e .tmp/NA-0220/.sonar-reports. Não publicar logs brutos.
