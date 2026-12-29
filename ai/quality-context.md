# Retomada econômica sem perder validação

Cadência autorizada em 2026-12-14, substituindo a de 2026-12-10: aplicar o AGENTS.md,
com execuções Sonar pausadas durante o desenvolvimento e validação integral no
candidato consolidado ao fechar uma versão. Registrar alterações, achados e validações
acumuladas no implementation.md; Sonar adiado permanece pendente. Preservar testes
focais e obrigatórios, falhas anteriores e configuração de CI.

1. Leia `ai/context.md`, `ai/patterns.md` e o plano/último resumo da frente. Não carregue o histórico inteiro.
2. Execute `npm run quality:context`. O comando só lê Git e evidências locais; não usa rede, API de IA nem token Sonar. Árvore suja, SHA diferente ou execução incompleta não são apresentados como gate validado.
3. Use `git diff --stat`, depois o diff dos arquivos afetados. Para Sonar, filtre por estado/rule/path e investigue uma ocorrência por vez; não cole o catálogo integral no chat.
4. Salve logs brutos em arquivo privado e traga resumo/trecho de falha. Imagens apenas quando layout ou interação precisarem de inspeção.
5. Teste o trecho durante edição; congele o candidato e rode os gates obrigatórios uma vez. Repetir somente após mudança, falha ou dúvida concreta. Não reaproveite cobertura/Sonar de outro SHA para aprovar entrega.
   - Antes de iniciar uma suíte longa, registre SHA, motivo, escopo e evidência faltante. Se o mesmo SHA limpo já passou e os inputs não mudaram, consulte o relatório em vez de reexecutar.
   - Falha interrompe a sequência: preserve o resultado, diagnostique e execute primeiro o teste focal. Não faça retry automático da suíte completa.
   - Deploy retoma da última etapa comprovada (artefato, transferência, backup, migração, ativação); não reinicia build/Sonar por sessão perdida ou diário desatualizado.
   - Use um único executor para cada gate longo, logs em arquivo e consultas espaçadas. Não abra agentes para repetir a mesma validação.
   - Antes de congelar, conferir dependências de evidência dos arquivos alterados: sourceHash/linha/fingerprint de revisões Sonar, fixtures de segurança, manifest do manual e metadata do PR. Um import em harness também invalida revisões. Conferir antes das suítes; renovação individual exige revisão independente. Receita offline já exercitada em docs/DEVELOPMENT-token-efficiency.md (seção Preflight offline).
   - Ao testar tooling que carrega arquivos gerados, validar também uma fixture sem outputs prévios; evitar dependência em builds de outros testes. Não reatribuir cobertura de cópias ao original.
   - Consolidar código, diagnósticos, revisão e documentos antes do commit que aciona o gate. Registrar resultado posterior no PR/evidência e diário canônico, sem commit recursivo só para registrar SHA testado.
   - Browser e tarefas que alteram redes Docker no mesmo host não são presumidos independentes. Serializar esses efeitos; paralelizar apenas tarefas sem disputa de rede, portas, banco ou artefatos.
6. Consulte CI com um único monitor por execução e intervalos compatíveis com duração do job. Agrupar processo local/CI e emitir mudança de etapa, falha ou término; não manter agente separado apenas repetindo consultas. Evitar alternar sleep + várias leituras + mensagem sem decisão nova, respeitando a cadência de comunicação exigida pelo ambiente. Não repetir scan por polling nem reconstruir evidência já existente.
7. Faça handoff curto com objetivo, branch/SHA, arquivos, decisões, testes realmente executados, limitações e próximo passo. Delegação usa contexto mínimo e responsabilidade delimitada; revisão independente continua separada da implementação.

`quality:context` é índice informativo: não comprova o CI remoto, operação em produção, assinatura dos relatórios ou homologação humana. A tabela canônica em docs pode pertencer a outro SHA; o comando indica isso. Detalhes e fontes em `docs/DEVELOPMENT-token-efficiency.md`.
