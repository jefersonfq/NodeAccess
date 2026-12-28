# Uso econômico de tokens e evidências

O maior ganho controlável nesta rotina é evitar reenvio de contexto redundante. Não há telemetria de cobrança desta conversa disponível: redução de bytes de um relatório não comprova redução percentual de tokens nem custo.

| Frente | Prática adotada / recomendada | Garantia preservada |
|---|---|---|
| Sonar/CI | `npm run quality:context`, catálogo filtrado e logs privados completos | Evidência vinculada ao SHA; não aprovar execução antiga ou incompleta |
| Bugs/backend | Repro mínimo, um módulo, trechos de logs relevantes | Regressão e testes negativos do fluxo afetado |
| Frontend/terminal | Capturas por estado relevante, resultado resumido e artefatos fora do prompt | Inspeção visual, teclado e suites de terminal obrigatórias |
| Planejamento | Resumo vivo de decisão e próximo passo; links para planos anteriores | Rastreabilidade, sem copiar transcrições |
| Revisão independente | Contexto mínimo: plano, base/head, diff e evidências | Revisor tenta refutar o resultado; não recebe apenas conclusão favorável |
| IA do produto | Medir tokens de entrada/saída/cache por operação, depois avaliar resumos incrementais e limites | Isolamento por tenant, fidelidade da auditoria e possibilidade de recuperar evidência original |

## Rotina aplicada

O resumo local usa campos selecionados: SHA/árvore suja, validação/coverage atuais e contagens do catálogo. Não imprime comandos do usuário, conteúdo de sessões, tokens ou justificativas extensas. Uma execução nova incompleta impede reutilização automática da anterior. O catálogo pode estar desatualizado e é identificado como histórico.

Durante implementação, testes focais reduzem ciclos de correção. Antes de promover a entrega, os testes completos exigidos, scanner, checks e revisão seguem obrigatórios. Não reduzir percentuais, silenciar regras, trocar por mocks favoráveis ou ocultar falhas para economizar.

As instruções estáveis ficam curtas e apontam para documentação sob demanda. Em 2026-11-08 (NA-0173) o AGENTS.md foi enxugado sem remover regras obrigatórias (checklists de frontend/UX movidos para `ai/frontend-guidelines.md`) e as regras de aprovação do Codex foram consolidadas; reversão em `ai/backup/codex-config-2026-11-08/ROLLBACK.md`. Evitar delegação redundante e repetir leituras cujo conteúdo não mudou.

## Cache e modelos: o que validar antes de adotar

Na API, prefixos reutilizáveis estáveis e dados variáveis ao final podem favorecer cache. Cache não reduz automaticamente a quantidade de texto enviada; preços, escrita de cache e retenção variam por modelo. Compare tokens de entrada/saída, cache lido/escrito, latência e custo real, respeitando isolamento e política de dados. Não acrescentar texto inútil para atingir cache nem migrar modelo só pelo preço unitário. Para tarefas simples, testar modelo de menor custo com critérios de qualidade; manter revisão reforçada para segurança, autorização, migração e protocolos.

Essas opções de API não são configurações garantidamente expostas nesta sessão do Codex. Não foram feitas chamadas pagas, trocas de modelo, alterações de cache ou mudanças de prompts do produto nesta frente.

## Validação e medição

Testes do resumo cobrem SHA diferente, árvore suja, falha de teste/scanner/gate, falta de revisão, relatório ausente/incompleto/malformado e ausência de conteúdo privado na saída. A evidência da frente NA0165 mede tamanho em bytes do catálogo versus resumo — apenas volume de informação exibido, não economia de tokens. Após uso real, medir por tarefa concluída: leituras repetidas, bytes expostos, tokens efetivos quando disponíveis, tempo e regressões.

## Fontes oficiais consultadas em 2026-11-04

- [Instruções AGENTS.md no Codex](https://learn.chatgpt.com/docs/agent-configuration/agents-md): descoberta hierárquica de instruções e limite configurável.
- [Prompt caching na API](https://developers.openai.com/api/docs/guides/prompt-caching): prefixos estáveis, contabilização e diferenças de cache por modelo.
- [Checks obrigatórios no GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets): exigir origem específica do check e base atualizada.

## Medição de 2026-11-08 (NA-0173)

Leitura das sessões locais do Codex de outubro e novembro (`token_count` dos rollouts):
cerca de 3,76 bilhões de tokens de entrada em 71 sessões principais (98% em cache) e
548 milhões em 267 sessões do revisor automático de aprovações. Maiores fatores: threads
únicas muito longas (uma com ~747 milhões), milhares de pedidos de escalação revisados um a um
(1.920 regras pontuais que quase nunca voltavam a casar) e leituras repetidas de `plan.md`,
`implementation.md`, `package.json` e da skill de lifecycle. Ações: thread por assunto,
regras genéricas de leitura/teste, temporários em `.tmp/`, saída limitada e instruções
sob demanda. A economia real deve ser medida nas próximas semanas com a mesma leitura.

### Como repetir a medição

`npm run ai:usage -- --since AAAA-MM-DD [--until AAAA-MM-DD] [--top N]` lê os registros locais
do Codex (`~/.codex/sessions`) e do Claude Code (`~/.claude/projects`, todos os projetos) e
imprime só contadores: sessões, entrada total/cache/fora do cache, saída, escalações, compactações
e as maiores sessões (nome do arquivo e contexto da última chamada). Nada de prompts ou comandos.
Rodar como o mesmo usuário dos agentes (root neste WSL). Linha de base de 2026-11-08 (01/10–08/11):
Codex 71 sessões / 3,76 bi (55 mi fora do cache), revisor 267 / 548 mi (48 mi fora do cache),
18.617 escalações; Claude Code 23 sessões / 2,27 bi (25 mi fora do cache), contexto máximo de
744 mil tokens com `opus[1m]`.

Limitação confirmada em 11/11: `--since` e `--until` selecionam arquivos pela data de
modificação, mas os contadores incluem todo o histórico de cada arquivo selecionado.
Esses totais não representam consumo restrito ao período e não sustentam comparação
semanal ou economia após os ajustes. Esse uso exige recorte por timestamps dos eventos
e diferenças dos contadores cumulativos; a correção continua pendente.


## Retrospectiva de 2026-12-04 — execução SFTP

Pedido: reduzir tempo/tokens nas próximas chamadas, preservando gates. Medição da thread principal por timestamps e diferença de contadores cumulativos, sem transcrições no contexto. Eventos de 14:31:00Z até o pedido às 15:14:07.416Z; snapshots delimitadores 14:27:19.817Z e 15:14:07.406Z, sem resets. Não é faturamento nem inclui subagentes/revisores automáticos.

| Medida | Observado |
| --- | --- |
| Entrada acumulada | 8.458.843 tokens |
| Entrada em cache / fora do cache | 8.219.776 (97,17%) / 239.067 |
| Saída | 32.297; reasoning 12.309 é subconjunto, não somar novamente |
| Ferramentas | 111 chamadas, incluindo 27 esperas |
| Escalações identificadas no texto das chamadas | 55; não é contagem/custo de sessões do revisor |
| Maior entrada de uma chamada registrada | 107.435 tokens, diferente da soma acumulada |
| Gate local anterior 12add2a85 | 33min40,777s, PASS |
| Job remoto 2af441bb | 23min29s; testes PASS, falha posterior REVIEW_SOURCE_CHANGED |

Um import alterou hash/linhas de três revisões de IPs sintéticos (SQ-0437/0438/0439), mantendo o conteúdo. Essa dependência não foi conferida antes das suítes; não é falha ambiental. Tempo de job não é tempo de inferência; jobs paralelos não devem ser somados como duração total.

Ações incorporadas em ai/quality-context.md e referenciadas no AGENTS.md: preflight das dependências de evidência; consolidar candidato antes do gate; monitor único por mudança de estado; menos consultas/mensagens redundantes; separar browser de alterações de redes Docker do mesmo host. Revisão independente continua delimitada ao patch/risco, sem duplicar monitoramento. Nenhuma troca de modelo, mudança de permissões/thresholds/exclusões ou reutilização de gate de outro SHA.

Comparar nas próximas entregas de escopo equivalente: entrada/cache/saída por timestamp, chamadas/revisores, quantidade/motivo/duração dos gates, conclusão e regressões. Não prometer percentual de economia antes dessa comparação. O ai:usage atual continua inadequado para recorte exato por período por filtrar mtime; esta leitura pontual não alterou esse programa.

Evidência privada: .tmp/NA-0221-execution-retrospective.json e .tmp/NA0221agent-validation/remote-monitor-2af441bb-final.json. Fontes oficiais: [ciclo do agente e cache](https://openai.com/index/unrolling-the-codex-agent-loop/) e [status/usage](https://learn.chatgpt.com/docs/developer-commands#inspect-the-session-with-status). Novas etapas incorporam contexto; cache reduz recomputação, mas a soma dos tokens não informa cobrança. Aqui foram usados contadores locais, sem acesso a faturamento.

Aplicação imediata da melhoria: preflight existente via reconcile/dryRun com request sentinela reproduziu REVIEW_SOURCE_CHANGED antes de qualquer request na fonte antiga e passou no SHA99c0ba2a8 após renovação independente, com zero requests externos. Um único monitor temporário passou a acompanhar os dois gates; consulta remota a cada120s, logs por mudança de estado. Isso valida a antecipação da falha e o mecanismo de acompanhamento; economia de tokens/tempo ainda requer comparação, não foi estimada.

Outra oportunidade confirmada por leitura: tools/coverage/run.mjs registra falha Vitest/Node e continua browser; tools/sonarqube/ci-run.test.mjs exige explicitamente que falha de cobertura ainda analise, mas nunca aprove. É um contrato de diagnóstico abrangente, não um retry inadvertido. Proposta futura: avaliar modo de feedback que interrompe cedo na falha, deixando o gate final integral e a prova fresca obrigatórios. Não implementado nem habilitado nesta auditoria; alterar esse contrato exige plano/revisão/testes próprios. Na investigação atual, usar o entrypoint focal antes de qualquer nova rodada completa.

### Lacuna de diagnóstico confirmada no CI

No candidato cd45ed044, gate local PASS em 29min12,930s e job remoto FAIL em 32min07s (etapa integral 28min01,257s). O único artefato remoto preservou NODE_TESTS_FAILED, mas nenhum arquivo/linha/asserção do teste; TLS/Python, Vitest e browser passaram. O log do job também não expôs a causa. Isso impede reprodução focal e torna uma repetição integral pouco informativa. O diagnóstico estruturado publicado em c96644f3f identificou a falha seguinte em soak-diagnostics.test.mjs:63. A reprodução isolada mostrou dependência em dist: sem o arquivo falha; adicionar somente o arquivo permite passar. A correção ad8a833d3 usa fixture privada, passou com/sem V8 e em revisão independente, e segue para gates. Testes de tooling precisam ser validados também sem artefatos de build preexistentes; executar no workspace já construído ocultava essa dependência. Ainda não há medição de economia. Esses tempos não devem ser somados: as execuções foram paralelas.

### Preflight offline das revisões em candidato limpo

Executado nesta frente com a API existente, sem chamadas externas. Substituir NA_WORKTREE pelo caminho absoluto do checkout candidato; o wrapper bin/dev volta ao diretório canônico, por isso root/cwd são explícitos. Usar Node do toolchain. A sentinela comprova somente manifesto, hashes, caminhos de evidência e checkout; não aprova análise, regras remotas ou gate. Árvore suja continua falhando por contrato.

```sh
runuser -u jeferson -- /home/jeferson/nodeaccess-workspace/bin/dev \
  env NA_WORKTREE=/caminho/absoluto/do/worktree \
  /home/jeferson/nodeaccess-workspace/toolchain/bin/node --input-type=module <<'JS'
import { execFileSync } from 'node:child_process'
const root = process.env.NA_WORKTREE
const { reconcile } = await import(root + '/tools/sonarqube/reconcile.mjs')
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
let calls = 0
try {
  await reconcile({ root, revision, dryRun: true, request: async () => {
    calls++; throw new Error('REVIEW_OFFLINE_LOCAL_CHECKS_PASSED')
  } })
  throw new Error('PREFLIGHT_SENTINEL_NOT_REACHED')
} catch (error) {
  console.log(error.message)
  if (error.message !== 'REVIEW_OFFLINE_LOCAL_CHECKS_PASSED' || calls !== 1) process.exitCode = 1
}
JS
```
