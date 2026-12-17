# NA-0222 — revisão visual independente do relatório SFTP

**Registro histórico de diagnóstico anterior à implementação.** Os achados abaixo descrevem exclusivamente a fonte/hash de07:49 de04/12/2026, não o estado atual do produto. A–D foram implementados posteriormente; resultados e limitações da revisão B/C atual estão na matriz de [implementation.md](implementation.md), com artefatos `.tmp/NA0222BC-visual/` relativos ao workspace canônico `/home/jeferson/projects/NodeAccess-current`. Não atribuir às capturas históricas correções ou validações posteriores.

Data: 2026-12-04T07:49:11-03:00. Escopo: diagnóstico para implementação futura, sem alteração de produto. Fonte observada: worktree NA-0221, commit `b702b0eb69770d8f1f665739d08c181db05e5f08`; SHA256 de SftpAuditView.vue `a68d122179af45adb2b5a580e9ea446bde873a64c23b6bd23ed77eddbc81ea99`. A view não difere da base311407961f2c67e0708e643b895e9fa091c5e696. Orientação aplicada: frontend-full-cycle-agent, modo UX Designer; stack real Vue/Naive UI existente.

## Método e limites

Inspeção real em Chromium headless privado, reutilizando Vite5191; API totalmente sintética, sem backend/DB/servidor real. Fixtures baseadas no contrato do harness SFTP existente:5 eventos com sucesso, falha explícita, success ausente, cópia iniciada/não verificada, arquivo vazio; caminhos longos, backup, diff mascarado e preservação parcial de metadados. Examinados1440×1000 e390×844, temas claro/escuro, Diff e confirmação de restauração via teclado. Nenhuma restauração executada. Browser encerrado ao finalizar; nenhum build, pipeline, suite pesada ou arquivo rastreado do worktree alterado.

Capturas antigas foram localizadas, mas as conclusões abaixo usam novas capturas com commit/hash registrados. Evidência privada: `.tmp/NA-0222-ux/observations.json`, `.tmp/NA-0222-ux/screenshots/` e `.tmp/NA-0222-ux.log`. Script temporário: `.tmp/NA-0221/.tmp/na0222-ux/review.cjs`. Capturas de modais esperam fim da transição; imagens intermediárias de animação não fundamentam achados.

## Achados observados, por impacto na tarefa

| ID | Observação comprovada | Impacto e proposta para NA-0222 |
| --- | --- | --- |
| UX-01 | Evento upload sem campo success renderiza **Falha**, embora não tenha erro ou conclusão registrada. | Pode induzir diagnóstico incorreto. Distinguir falha explícita, sucesso confirmado, iniciado, não verificado e não registrado; manter compatibilidade histórica sem inventar resultado. |
| UX-02 | Em390px, área rolável da tabela tem234px para1600px de conteúdo; visão inicial mostra apenas Horário/parte de Usuário. Operação, arquivo, resultado e ações ficam fora dela. | Tarefa principal exige deslocamento horizontal extenso. Manter resultado/arquivo/operação no resumo móvel, com informação secundária em Detalhes. Não foi observado overflow horizontal da página: documentWidth=viewport390. O problema é utilidade da tabela interna, não largura do documento. |
| UX-03 | Primeira linha com backup/metadados/diff mede487px; outras55–107px. Conteúdo principal fica centralizado em grande área vazia. | Dificulta comparar eventos e localizar falhas. Limitar resumo por linha e mover metadados/diff para abertura explícita. Não truncar de forma irrecuperável os caminhos. |
| UX-04 | Evento com errorMessage e destino registrado mostra apenas erro em Detalhes; destino da fixture desaparece dessa apresentação. | A falha perde contexto útil. Mostrar erro junto de origem/destino e dados conhecidos; agrupar sem substituir todo o painel por uma mensagem. |
| UX-05 | Cinco registros apresentam15botões Diff/Baixar/Restaurar, dos quais12desabilitados. Ações também ficam fora da visão inicial desktop quando a tabela ultrapassa a região disponível. | Ruído e descoberta difícil. Uma ação Detalhes por evento, com operações aplicáveis agrupadas; restauração permanece destacada e confirmada. Ações indisponíveis podem explicar motivo dentro do detalhe, em vez de repetir três botões inertes. |
| UX-06 | Host aparece como #10, destino como #11. Preservação de owner/grupo mostra Falha dentro de uma operação marcada Sucesso. | Exigir contexto mais legível sem confundir resultado principal e metadados parciais. Nome autorizado do servidor + ID secundário; separar resultado de transferência e avisos de preservação. Nome atual não deve ser apresentado como histórico se não foi registrado. |
| UX-07 | Filtros usam placeholder/valor sem rótulo visível. Tab após busca focou DIV com texto Todas as operações, sem role/aria-label no elemento; ArrowDown abriu opções. Snapshot acessível não o identificou como combobox nomeado. | Teclado básico funciona, mas semântica/nome precisam revisão. Adicionar rótulos persistentes e conferir componente pelo accessibility tree, não só atributos do wrapper. Não foi realizado teste com leitor de tela. |
| UX-08 | No modal Diff em tema claro, texto claro sobre bloco cinza tem leitura visualmente fraca. | Revisar tokens do bloco e medir contraste nos dois temas. Não foi calculada razão WCAG; é achado visual, não certificação de conformidade. |

## Comportamentos positivos efetivamente observados

- Título no tema claro é legível: cor efetiva rgb(15,23,42) sobre fundo rgb(245,247,251), embora o template inclua text-white. A suspeita de título branco no claro **não foi confirmada**; não recomendar correção baseada apenas nessa classe.
- Status utiliza texto além de cor. Arquivo vazio mantém0B; tamanho ausente usa traço, não zero inventado.
- Cópia iniciada mostra Iniciada e mensagem de conclusão não verificada, sem ser confundida com sucesso confirmado na fixture.
- Diff abriu com Enter, Escape fechou e foco voltou ao botão Diff. A confirmação de restauração abriu por Enter, manteve caminhos legíveis e ações Cancelar/Restaurar; cancelada sem mutação.
- Temas claro/escuro renderizaram sem pageerror. A tabela tem rolagem interna; o documento permaneceu na largura da viewport1440/390.

## Capturas revisadas

| Arquivo privado | Evidência |
| --- | --- |
| `.tmp/NA-0222-ux/screenshots/dark-1440.png` | Tabela desktop, linha extensa, colunas fora da região inicial; sidebar expandida. |
| `.tmp/NA-0222-ux/screenshots/light-1440.png` | Tema claro, título legível, resultado ausente tratado como falha; sidebar recolhida após passagem por mobile. |
| `.tmp/NA-0222-ux/screenshots/dark-390.png` | Filtros empilhados e apenas início da tabela acessível na visão inicial. |
| `.tmp/NA-0222-ux/screenshots/light-390.png` | Mesmo limite de informação essencial em tema claro. |
| `.tmp/NA-0222-ux/screenshots/light-actions.png` | Tabela deslocada horizontalmente: detalhes multilinha e repetição de ações desabilitadas. |
| `.tmp/NA-0222-ux/screenshots/light-diff.png` | Modal estável, diff mascarado e bloco de leitura visualmente fraca no claro. |
| `.tmp/NA-0222-ux/screenshots/light-restore-confirmation.png` | Confirmação estável com caminhos extensos e cancelamento/restauração. |

A sidebar recolhida persiste ao voltar de390px para desktop; por isso as duas capturas desktop não são comparação pixel a pixel de tema/densidade.

## Estrutura proposta para Detalhes — proposta histórica, anterior à implementação

1. Resumo: operação, resultado textual preciso, instante/fuso e usuário; identificador de evento copiável quando existente.
2. Origem/destino: servidor autorizado e caminho completo copiável, com indicação de dado ausente. Separar servidor atual e identidade histórica quando diferentes.
3. Resultado: erro contextualizado junto de dados conhecidos; etapas somente quando realmente registradas. Não calcular duração/velocidade nem correlacionar relay sem contrato correspondente.
4. Arquivo e metadados: tamanho, preservado/não preservado/não registrado; avisos separados do sucesso da operação principal.
5. Backup e diff: caminhos e ações pertinentes, diff sob demanda com máscara e limite; restauração continua com confirmação/autorização próprias.

Usar allowlist de campos e tratamento de conteúdo, não JSON bruto. Não introduzir dependência/design system para resolver a hierarquia. Tela pequena deve apresentar resumo útil sem exigir a leitura de todas as colunas desktop.

## Ainda não verificado nesta revisão

Loading/vazio/erro de API/retry, filtros combinados/paginação real, respostas fora de ordem, troca de tenant/ACL, histórico malformado, leitor de tela, contraste medido, zoom200%, tablet, teclado completo da tabela, foco de restauração após cancelar e modais em390px. Esses itens permanecem critérios do plano, não testes executados. Não houve avaliação de auditoria persistida real, atomicidade SFTP, integridade de arquivo ou garantia de máscara de segredos de backend.

## Encaminhamento

Priorizar no desenho do relatório a semântica de resultado e resumo móvel; em seguida separar Detalhes e ações por contexto. Preservar os comportamentos de teclado/confirmação já observados. Realizar testes de contrato/ACL e cenários pendentes durante a implementação NA-0222. Esta revisão não altera a homologação ou os gates da NA-0221, nem autoriza publicação.

## Revalidação focal posterior à implementação — 2026-12-04T19:24:40-03:00

Zoom **nativo Chromium 200%** validado nos temas claro/escuro por extensão local descartável e API `chrome.tabs.setZoom(2)`, com `chrome.tabs.getZoom() = 2`. Medidas antes→depois: janela externa1440×1000 constante; innerWidth1440→720, innerHeight913→456, devicePixelRatio1→2, CSSzoom=1 e visualViewport.scale=1. Não se usou CSSzoom nem deviceScaleFactor para produzir o zoom. Documento scrollWidth720=viewport720, sem overflow horizontal; Detalhes/Diff operáveis por teclado e modalDiff688px/x16 dentro da viewport. Capturas finais via CDP sem clip, inspecionadas; a primeira captura Playwright recortava pixels sob zoom e foi substituída por evidência íntegra.

Contraste calculado **somente do texto do bloco `pre.diff`** nos dois temas: foregroundrgb(15,23,42), backgroundrgb(241,245,249), luminância relativa sRGB, razão**16,295987899750777:1**. Supera4,5:1 para texto normal nesse par de cores; não certifica contraste de toda a interface, estados interativos ou conformidade WCAG global. Leitor de tela e homologação humana continuam pendentes.

Evidência privada canônica: `.tmp/NA0222BC-visual/native-zoom-report.json`, `native-zoom.log`, `B-native200-{light,dark}.png` e `B-native200-diff-{light,dark}.png`; fontes estáveis/zero pageerror. Perfil e extensão sintéticos exclusivos; nenhum código de aplicação alterado. Browser/Vite5193 encerrados e janela liberada ao Sonar.

UX-08 acima permanece como diagnóstico histórico da fonteantiga; o par de cores do Diff atual foi medido e validado nesta rodada. As demais observações históricas não descrevem automaticamente o candidato atual; consultar a matriz em implementation.md.
