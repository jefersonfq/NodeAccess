# Revisão independente — concorrência Vitest e timeouts Vault

2026-12-16, NA-0223. **GO para consolidar o ajuste e executar a validação integral; aprovação final pendente desse gate no novo candidato.** Revisão estática independente, sem execução adicional de Docker, browser ou gates.

O único delta de código revisado é `vitest.config.ts`: `NODEACCESS_TEST_MAX_WORKERS` aceita estritamente os valores textuais 1, 2, 3 ou 4, mantendo 4 quando ausente. Valor vazio, decimal ou fora do intervalo gera erro antes da execução. A opção limita concorrência; não remove testes, não modifica asserts, não altera timeouts de 15 segundos nem limiares/inventário de cobertura. CI mantém o comportamento anterior se a variável estiver ausente. A próxima execução local com um worker deve registrar explicitamente essa opção.

Os oito probes registrados em `.tmp/NA-0223/vault-worker-config/probes.json` passaram: ausência, 1, 2 e 4; rejeição de 0, 5, 1.5 e vazio. O valor 3 é aceito pela expressão revisada, mas não foi um dos oito probes executados. Não se inventa cobertura adicional.

O gate local anterior do head 6b2380c38 permanece **FAIL**: 5.469 testes Vitest passaram e dois laboratórios Vault falharam por timeout. Uma navegação `/vault` não chegou a domcontentloaded em 15 segundos; outro cenário não encontrou o elemento esperado no mesmo prazo. Scanner/gate Sonar verde e CI remoto aprovado não anulam essas falhas. Não era problema de token ou reconciliação.

A reprodução focal instrumentada preservada em `.tmp/NA-0223/vault-focal-6b/summary.json` passou 5/5 testes nos dois arquivos, com 16 cenários de administração e 19 de frontend, ambos com cleanup=true. Os hashes dos dois relatórios foram conferidos contra o resumo. Isso demonstra sucesso focal posterior, sem comprovar a causa dos timeouts anteriores. O pico de RSS somado informado pelo executor também pode contar páginas compartilhadas; não permite concluir consumo físico exclusivo ou causalidade por contenção.

Reduzir concorrência é uma medida operacional controlada para a próxima coleta, não uma correção comprovada de causa-raiz. A revisão não identifica enfraquecimento de segurança ou dos critérios de teste. Permanecem necessários o gate integral local bem-sucedido, a validação correspondente ao novo SHA e os checks de publicação aplicáveis. Não transferir automaticamente evidências do head anterior ou do merge sintético remoto para o próximo commit. Homologação funcional permanece pendente conforme autorização do usuário.
