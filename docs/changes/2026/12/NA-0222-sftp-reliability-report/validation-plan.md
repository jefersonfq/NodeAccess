# NA-0222 B — roteiro independente de validação do relatório SFTP

Preparado originalmente em 2026-12-04T09:13:02-03:00; promovido ao canônico às10:12:47-03:00. **Estado atual: roteiro original com execução parcial local; aceite integral pendente.** A–D estão implementados em LOCAL_WIP no worktree `.tmp/NA-0222`, branch `feature/NA-0222-20261204-sftp-reliability-report`, base `888474f73ca0e9010fd7697834d71caef47f6ff9`. As afirmações de ausência de branch/código/testes pertenciam somente à preparação inicial.

A matriz **Ran/Planned de [implementation.md](implementation.md)** é a referência atual dos resultados, hashes, limitações e gates. Este roteiro preserva casos originais; não promove automaticamente todos os seus passos a PASS.

- **Ran, cobertura parcial de B1/B3/B5/B6:** browser B/C12casos, temas1440/768/390, resumo/Detalhes, erro/vazio/retry, Diff tardio, teclado e cancelamento da restauração; revalidações focais de modais e calendário. Não houve restauração remota, leitor de tela ou troca real de tenant autenticado nessa rodada. Rodada focal posterior comprovou zoom nativo200% e contraste calculado do bloco Diff nos dois temas, conforme complemento abaixo.
- **Ran, cobertura parcial de B4/B5 e isolamento:** MySQL real B9casos, tenant histórico após mudança do ator, legado sem tenant excluído, filtros, ordenação/paginação de50registros empatados, inserção posterior ao watermark, assinatura/vínculo do cursor, ACL de origem/destino e detalhes404. Identidade/ACL controladas; autenticação HTTP completa e snapshot MVCC contra inserções retroativas não demonstrados.
- **Planned/pendente:** casos deste roteiro sem evidência específica, demais combinações da matriz session-sftp, restauração real/conflito/revogação pela API, acessibilidade assistiva e gates do candidato. Teste unitário informado fora desses artefatos só será associado ao caso após conferir seu relatório; nenhuma aprovação é inferida.

**Localização das evidências:** todos os caminhos atuais `.tmp/NA0222…` são relativos ao workspace canônico `/home/jeferson/projects/NodeAccess-current`, por exemplo `/home/jeferson/projects/NodeAccess-current/.tmp/NA0222B-database-validation/result.json` e `/home/jeferson/projects/NodeAccess-current/.tmp/NA0222BC-visual/`. Não ficam em `.tmp/NA-0222/.tmp/`. Código/documentos desta consolidação permanecem no worktree até sincronização autorizada pelo orquestrador.

## Fontes e entrada

Base documental: `plan.md` B1–B6, `design.md` seções 8 e 11, `design-review.md` condição B e `ux-review.md` UX-01–UX-08. Reutilizar a revisão visual existente e seus limites; não repetir sua inspeção agora. Sua fonte b702b0eb/hash da view é evidência anterior, não o futuro SHA de desenvolvimento.

Pré-condições do roteiro original (integração/branch/baseline já realizadas; confirmar frescor a cada nova execução):
1. Confirmar MERGED + MASTER_SYNCED NA-0221 e registrar SHA efetivo; a correção de download pertence à NA-0221, conforme design seção11, e será consumida como baseline.
2. Abrir a frente isolada somente quando liberada pelo orquestrador. Executar baseline correspondente ao master integrado.
3. Fixar com A o contrato versionado e as combinações válidas de estado/publicação/integridade/cleanup, tenant imutável e ações autorizadas. Não inferir esse contrato a partir do layout; aplicar também o adaptador explícito session-sftp herdado da NA-0221, descrito abaixo.
4. Confirmar suporte real de consulta/filtros server-side, ordenação estável e detalhe autorizado. Não simular suporte inexistente como funcionalidade entregue.
5. Separar fixtures sintéticas da UI de dados realmente persistidos via API/laboratório. Definir usuário/tenant/host sintéticos e recursos descartáveis próprios.

## Tarefas do usuário e evidências planejadas

| Caso | Tarefa e preparação | Resultado necessário | Evidência a coletar |
|---|---|---|---|
| B-UX-01 | Localizar uma transferência pelo arquivo, operação, ator e horário entre registros variados | Resumo permite identificar quando/quem/operação/servidor-arquivo/resultado; não abrir Detalhes para descobrir o resultado básico | Captura desktop e390 px; árvore acessível; dados esperados identificados por ID |
| B-UX-02 | Encontrar o evento legado sem success e compará-lo com falha explícita | Ausência/invalidade não vira Falha; iniciado/unknown/sucesso registrado têm rótulos distintos e textuais | Matriz fixture→texto, screenshot com os estados lado a lado |
| B-UX-03 | Investigar um erro que possui origem e destino conhecidos | Detalhes conserva erro E contexto; grupos identidade, origem/destino, resultado, arquivo/tempos, metadados e backup | Drawer/painel em desktop e390 px; assert de caminhos completos recuperáveis |
| B-UX-04 | Consultar caminho/nome muito longo e nome Unicode | Resumo compacto; informação completa recuperável em Detalhes, seleção/cópia quando oferecida; sem texto essencial irrecuperável | Capturas, texto acessível, dimensões; conteúdo copiado comparado quando houver ação |
| B-UX-05 | Comparar publicação concluída com metadado/cleanup pendente | Sucesso/publicação não apaga avisos; aviso de preservação/limpeza não é confundido com falha da transferência | Estados ortogonais na UI e correspondência com evento |
| B-UX-06 | Abrir Detalhes de dois eventos sucessivos | Sem mistura de dados/ações; estado e identidade do evento sempre coerentes | Respostas controladas fora de ordem, asserts por ID |
| B-UX-07 | Abrir Diff apenas quando pertinente e recuperar falha do Diff | Busca sob demanda; loading/erro/retry local ao detalhe, contexto principal preservado; máscara/limite mantidos | Contagem de requests; payload sanitizado; erro recuperado e screenshot |
| B-UX-08 | Decidir se pode restaurar/baixar backup | Ações pertinentes agrupadas; indisponibilidade explicada sem repetir botões inertes em toda linha; restauração exige confirmação com origem/destino | Matriz de capacidades/ACL, screenshots e nenhuma mutação antes de confirmar |
| B-UX-09 | Cancelar confirmação de restauração e voltar à investigação | Nenhuma alteração remota; foco retorna ao acionador; registro/contexto preservados | Requests, foco ativo e hash remoto no laboratório |
| B-UX-10 | Restaurar após confirmação num recurso descartável e provocar conflito/perda de autorização | API reautoriza; conflito/revogação impedem ação sem alegar sucesso; resultado real verificado | Resposta API, bytes/metadados autorizados, evento persistido, cleanup próprio |

## Estados da tela, filtros, ordenação e paginação

Matriz do planejamento original. A execução parcial está resumida acima e em implementation.md; passos/combinações sem evidência específica permanecem **planejados**.

| Caso | Entrada/ação | Asserções |
|---|---|---|
| B-STATE-01 | Primeira consulta pendente | Loading nomeado; ações dependentes não operam em dados inexistentes; sem falso vazio/falha |
| B-STATE-02 | Dataset vazio, depois filtro sem resultados | Estados e recuperação distintos; filtros atuais visíveis; opção de limpar filtros não muda tenant |
| B-STATE-03 | Erro/transiente, retry e acesso negado403 | Mensagem recuperável ou restrição explícita conforme resposta; zero sucesso inventado; dados antigos não reaparecem como resultado atual |
| B-FILTER-01 | Combinar ator/operação/host/resultado e período conforme contrato aprovado | Request representa todos os filtros; server-side; resultados/totais autorizados; nova combinação reinicia página/cursor |
| B-FILTER-02 | Digitar A, depois B; responder B antes de A | Última intenção vence; loading/erro antigo não substitui resultado B |
| B-FILTER-03 | Período cruza meia-noite/fuso e mudança de horário local | UI identifica fuso; request UTC sem deslocamento duplo; inclusividade dos limites documentada e testada |
| B-PAGE-01 | Mais registros que o tamanho de página, vários com timestamp igual | Ordenação timestamp+ID determinística; sem perda/duplicação no dataset estático; API pagina, frontend não filtra só a página atual |
| B-PAGE-02 | Próxima/anterior, alteração do tamanho/filtro, abrir/fechar Detalhes | Página/cursor coerente; detalhe não muda indevidamente contexto da lista; total não vaza registros proibidos |
| B-PAGE-03 | Inserção de evento entre consultas | Verificar política aprovada (cursor/snapshot/refresh); não prometer snapshot ou ausência de saltos com offset mutável sem contrato; refresh explícito restaura visão coerente |
| B-PAGE-04 | Última página deixa de existir após mudança autorizada | Recuperação para página/cursor válido, sem loop nem tabela travada |
| B-CONTEXT-01 | Troca de tenant/logout durante lista, detalhe e Diff | Abort/invalidação; UI limpa contexto anterior; resposta atrasada não popula dados ou ações; nenhuma reutilização automática |
| B-CONTEXT-02 | Revogar acesso ao host ou papel durante detalhe aberto | Próxima consulta/ação falha autorizativamente; dados/ações não são mantidos como permissão atual por cache |

## Responsividade, temas e teclado

Matriz planejada: desktop 1440×1000, tablet 768×1024 e390 × 844; claro/escuro. Testar zoom real 200% no desktop separadamente de viewport reduzida. Registrar navegador/versão e dimensões efetivas; não confundir emulação mobile com dispositivo real.

- Resumo móvel oferece operação, arquivo/servidor e resultado na visão inicial. Critério não é apenas documentWidth≤viewport: uma tabela interna de1600px também pode ocultar toda a tarefa principal (UX-02).
- Detalhes pode usar drawer/painel da stack existente; título e fechar acessíveis, caminho longo quebrado/rolável dentro da região apropriada, ações alcançáveis, foco visível. Não exigir drawer como tecnologia se outro padrão cumprir a tarefa.
- Abrir por Enter/Space conforme papel; Tab/Shift+Tab em ordem previsível; Escape fecha a camada superior; retorno ao acionador correto. Se ele foi removido por filtro/contexto, foco vai a destino estável e nomeado.
- Modal/drawer modal tem foco contido e fundo não interativo; painel não modal não deve aprisionar foco. Testar de acordo com a semântica escolhida, não misturar os dois contratos.
- Filtros com rótulos persistentes e nomes acessíveis no controle efetivo; combobox pesquisável e paginação operáveis por teclado. Validar accessibility tree além do wrapper DOM.
- Estados textuais independentes de cor; anúncios de loading/erro/resultado sem spam de foco. Teste assistivo manual planejado, separado da automação de roles.
- Diff: medir cores efetivamente computadas em ambos os temas (incluindo remoções/adições/máscara), com meta WCAG AA 4,5:1 para texto normal e 3:1 quando aplicável a texto grande/indicadores. Registrar razão, tamanhos e cores; captura sozinha não prova contraste.
- Comparação antes/depois usa mesmo viewport, tema e estado da sidebar. Não inventar tempo de tarefa ou métrica de redução de ruído sem medição.

## Contrato de parser — estratégia independente

Proposta de teste de projeção pura sobre dados serializáveis, sem montar Vue e sem solicitar endpoints. A forma exata da saída deve ser congelada com o contrato A/B antes de codificar. Expected values declarados manualmente pela matriz, nunca derivados pela mesma função/classificação sob teste.

| Família de fixtures | Resultado esperado segundo desenho |
|---|---|
| Legado genérico success=true, sem pertencer à família session-sftp abaixo, inclusive arquivo 0 B explícito | Sucesso registrado; integridade não registrada;0 B preservado |
| Legado genérico success=false, sem pertencer à família session-sftp abaixo | Falha registrada; não inferir ausência de efeito remoto |
| Legado started sem conclusão | Iniciado; resultado não registrado |
| success ausente/null/string/numérico; objeto ausente/JSON malformado | Não informado ou dado inválido conforme contrato; nunca coerção truthy/falsy para sucesso/falha |
| v2 receiving/verifying/publishing válidos | Em andamento + fase textual |
| v2 completed + confirmação persistida | Publicação confirmada; integridade e cleanup independentes |
| v2 unknown | Resultado desconhecido; não falha/cancelado/concluído implícito |
| Cancelamento apenas solicitado | Solicitação visível, sem alegar que publicação foi desfeita |
| completed com cleanup pendente | Publicado + aviso de limpeza pendente |
| v2 contraditório/incompleto, schemaVersion desconhecida | Projeção conservadora de inválido/desconhecido definida no contrato; nunca reaproveitar success legado para fabricar certeza |
| Retry/attempts diferentes, IDs parecidos ou horários próximos | Sem correlação automática sem vínculo persistido; cada tentativa identificada |


### Família session-sftp da NA-0221 sem schemaVersion

Matriz original **PLANNED**, baseada no contrato registrado em design.md; não há aceite integral desta matriz. Associar cada caso a evidência específica antes de alterar seu estado. Reconhecer a família por operation/action de download, transport=session-sftp e operationId válido conforme o contrato herdado, com contexto autorizado consistente. Campos operation/action conflitantes não autorizam classificação otimista. A ausência de schemaVersion não converte esse perfil em v2 de publicação nem o descarta como legado genérico.

O adaptador desta família precede a regra isolada de success: state=started com success=false não é falha. Campos válidos podem ser apresentados; ausentes, inválidos ou contraditórios permanecem não registrados/inconsistentes conforme a projeção aprovada, sem fabricar uma conclusão.

| Caso planejado | Entrada | Resumo, detalhes e asserções necessárias |
|---|---|---|
| B-SESSION-01 | Família reconhecida, sem schemaVersion, state=started, success=false | Iniciado; conclusão não registrada neste evento; nunca Falha por coerção do booleano |
| B-SESSION-02 | state=completed, success=true, completionVerified=true, deliveryVerified=false | Leitura remota concluída; entrega ao navegador e gravação no computador não verificadas; nunca Publicado ou Arquivo salvo |
| B-SESSION-03 | state=failed, success=false, size presente | Falha explícita registrada; size representa bytes lidos até a falha, não tamanho esperado nem prova de que nenhum byte saiu |
| B-SESSION-04 | Arquivo vazio, size=0 e SHA-256 válido | Preservar 0 B e hash informado; não confundir zero com ausência; hash prova conteúdo lido segundo método registrado, não entrega, autoria ou snapshot imutável |
| B-SESSION-05 | size ausente/null/negativo/fracionário/string/fora do intervalo seguro; hash ausente ou fora do formato SHA-256 | Exibir somente valores válidos; não preencher size ausente com zero nem calcular/inventar hash para substituir dado inválido |
| B-SESSION-06 | Flags ausentes, string em lugar de booleano, estado desconhecido ou combinação contraditória | Verificação não registrada/inconsistente; não inferir ACK, falha de entrega ou salvamento a partir de valores truthy/falsy |
| B-SESSION-07 | deliveryVerified=false com leitura concluída | Entrega não verificada é distinta de falha de entrega; manter a evidência de leitura disponível |
| B-SESSION-08 | Mesmo operationId e contexto consistente: completed seguido de failed | Preservar ambos os eventos e a ordem; eventual agrupamento explicita falha posterior e limite da entrega, sem apagar a leitura concluída nem fabricar sucesso global/ACK |
| B-SESSION-09 | operationId repetido em tenant/ator/host divergentes, ID inválido ou vínculo insuficiente | Não agrupar pelo ID isolado; autorização e identidade histórica prevalecem; não converter operationId em transferId v2 |
| B-SESSION-10 | Campos extras, segredo, credencial, tempPath, marker ou stack | Allowlist exclui dados internos; detalhes mantêm apenas campos autorizados e escapados |
| B-SESSION-11 | Lista mistura legado genérico, session-sftp e v2 | Aplicar a semântica específica de cada família sem promover leitura de download a publicação de upload |

Fixtures de sequência devem preservar dois registros separados de completed e failed, mesmo quando compartilharem operationId; expected values serão declarados manualmente. Correlação válida não é ACK do navegador, e intervalo entre eventos não é automaticamente duração de transmissão ou velocidade de rede. Validar esses mesmos textos em resumo e Detalhes, desktop e mobile.

Casos adicionais:
- Allowlist por versão; rejeitar/ignorar campos desconhecidos conforme contrato, sem renderizar JSON bruto. Excluir sempre segredo/credencial/token/marker/tempPath interno/conteúdo/stack.
- Strings com HTML, aspas, Unicode, bidi/control quando aplicável à política de apresentação, nomes e caminhos extensos; garantir escape, limites de exibição e recuperação da informação autorizada. Não inserir HTML recebido em v-html.
- Tipos: tamanho0 versus ausente; negativo, fração, NaN/Infinity, números fora do intervalo seguro, string numérica, timestamp inválido. Entrada inválida não vira0; limite de parser/profundidade/payload precisa ser explícito.
- Tempo/velocidade: início e fim válidos da mesma operação/tentativa/fase; fim antes do início, intervalo 0, bytes ausentes e tentativas diferentes não produzem métrica enganosa.0 bytes com intervalo positivo é dado válido; ausência não é0.
- Integridade não se deduz de bytes recebidos, nome, hash sem evidência correspondente ou ACK de upload HTTP. Hash confirma conteúdo segundo método registrado, não autoria.
- Imutabilidade: projeção não altera evento original; enum desconhecida não causa throw que derrube a página toda; um item inválido não apaga os demais.
- Testar versões juntas na mesma página; evento duplicado/revisão conforme contrato de listagem, sem juntar duas operações só porque têm o mesmo caminho.
- Fixtures pequenas determinísticas primeiro; geração combinatória de campos opcionais como complemento, sem dependência nova gratuita.
- Cobertura útil: decisões de presença/tipo/versão/estado/autorização/derivação, não testes que apenas reproduzam o template.

## Autorização e dados reais — fronteira que a UI sintética não comprova

Preparar tenants A/B, operador autorizado/restrito, administrador com acesso restrito a hosts e ator que muda de tenant após gerar evento. Consultar lista, detalhe, Diff, download e restauração com identidades diferentes; chamadas diretas à API precisam aplicar as mesmas restrições. TransferId/eventId/sessionId não autorizam acesso.

1. Evento mantém tenant histórico imutável; mudança do tenant atual do ator não transfere visibilidade do histórico.
2. Host atual só é resolvido sob acesso permitido; rótulo “nome atual” não vira nome histórico. Host removido/sem acesso preserva somente identificador/contexto permitido, sem lookup fora do tenant nem revelar nome via mensagem de erro.
3. Relay só mostra vínculo de origem/destino persistido e permitido. Fixar política de visibilidade parcial no contrato; não deduzir correlação por filename/horário.
4. Endpoint de lista/totais/filtros também não vaza dados proibidos. Detalhe negado não tenta fallback menos restrito.
5. Diff/backup respeitam autorização, máscara e limite no servidor, mesmo quando se chama API sem UI. Cliente não é barreira de segurança.
6. Usar eventos realmente persistidos por A no laboratório para progresso/confirmado/unknown/cancelamento e comparar API→projeção→UI por ID. Produzir cada estado via mecanismo controlado, não UPDATE manual de sucesso para alegar fluxo real.
7. Legados de teste identificados como fixtures históricas; não alegar completude retroativa de auditoria best-effort.
8. Recursos mutados pertencem ao laboratório; verificar bytes/atributos e cleanup apenas dos próprios recursos. Não usar produção/VPS nem chamar restauração real durante ensaio puramente visual.

## Ordem de execução e critério de saída

1. Baseline e contrato fechado; registrar lacunas do backend antes do frontend.
2. Parser/projeção: tabela de dados, negativos e combinações inválidas.
3. API: ACL/tenant, filtros/paginação/tie-break, consulta de host, detalhes/ações e eventos persistidos.
4. Browser com fixtures: tarefas, estados, races e matriz visual/teclado. Manter evidência de request e resposta sintética separada do laboratório real.
5. Browser+API/lab real para amostra rastreável por ID, restauração autorizada e negativos, sem inferir resultado pelo toast.
6. Regressões, manual, tipos/lint/build/testes aplicáveis, validate:sonar e revisão independente no SHA candidato. Terminal/PTY apenas conforme impacto real; a evidência NA-0221 não é aprovação automática de NA-0222.

Artefatos previstos por execução: runId/SHA/fingerprint, comandos e exit codes, manifesto das fixtures sintéticas, resumo de casos PASS/FAIL/BLOCKED, screenshots estáveis, observações de foco/contraste/requests sanitizadas e recibos de cleanup. Nunca incluir tokens, credenciais, conteúdo real de arquivos ou respostas brutas sensíveis.

Saída planejada: parecer independente com evidências por B1–B6; nenhuma lacuna de autorização, falso resultado ou paginação mascarada por screenshot. Qualquer dado/estado ainda impossível de demonstrar fica BLOCKED ou não entregue, sem promover planejamento a validação.

## Complemento executado — 2026-12-04T19:24:40-03:00

Zoom **nativo Chromium 200%** validado nos temas claro/escuro por extensão local descartável e API `chrome.tabs.setZoom(2)`, com `chrome.tabs.getZoom() = 2`. Medidas antes→depois: janela externa1440×1000 constante; innerWidth1440→720, innerHeight913→456, devicePixelRatio1→2, CSSzoom=1 e visualViewport.scale=1. Não se usou CSSzoom nem deviceScaleFactor para produzir o zoom. Documento scrollWidth720=viewport720, sem overflow horizontal; Detalhes/Diff operáveis por teclado e modalDiff688px/x16 dentro da viewport. Capturas finais via CDP sem clip, inspecionadas; a primeira captura Playwright recortava pixels sob zoom e foi substituída por evidência íntegra.

Contraste calculado **somente do texto do bloco `pre.diff`** nos dois temas: foregroundrgb(15,23,42), backgroundrgb(241,245,249), luminância relativa sRGB, razão**16,295987899750777:1**. Supera4,5:1 para texto normal nesse par de cores; não certifica contraste de toda a interface, estados interativos ou conformidade WCAG global. Leitor de tela e homologação humana continuam pendentes.

Evidência privada canônica: `.tmp/NA0222BC-visual/native-zoom-report.json`, `native-zoom.log`, `B-native200-{light,dark}.png` e `B-native200-diff-{light,dark}.png`; fontes estáveis/zero pageerror. Perfil e extensão sintéticos exclusivos; nenhum código de aplicação alterado. Browser/Vite5193 encerrados e janela liberada ao Sonar.

Este complemento cobre apenas o recorte de zoom/contraste descrito; não converte a matriz B completa em PASS. Casos sem evidência continuam planejados; homologação humana não é inferida.
