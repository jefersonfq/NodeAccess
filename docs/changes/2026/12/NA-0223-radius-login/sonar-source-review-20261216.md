# NA-0223 — Revisão independente de fonte Sonar desatualizada

Resultado: GO_WITH_RISKS para correções de qualidade, sem aprovação do gate atual.
Leitura do manifesto reviewed-false-positives.json e recomputação de SHA256 de todas
as fontes referenciadas identificaram **uma** ocorrência com hash desatualizado.

## SQ-0165 — Web:InputWithoutLabelCheck

Fonte: apps/frontend/src/views/admin/IntegrationsView.vue.
Hash atual: `270aabdf3a484724fed50b2139dc32677769772308a4a74dc7568a199e81f40f`.
Range anterior3581–3586, atual3583–3588; offsets18–19 preservados.
Diff contém somente import e montagem de RadiusIntegrationCard, duas linhas anteriores
à ocorrência. O input localAiUploadRef continua type=file/class=hidden; não é o controle
exposto. NButton visível nomeado por admin.integrations.localAi.uploadButton chama
localAiUploadRef?.click(). Não houve alteração de procedimento, handler ou acessibilidade
desse upload neste incremento. Justificativa individual anterior permanece sustentada.

Renovação admissível: apenas sourceSha256/range dessa ocorrência e referência a esta
revisão, preservando identidade da regra/hash/rationale após conferência com definição
instalada e ocorrência exportada. Não converter295ausências históricas em295novos
achados nem renovar manifesto inteiro. Revisor não alterou baseline nesta etapa.

Conferência posterior pela API local, somente leitura: regra instalada tipo BUG,
fingerprint `364063b4ce150ed114c1a468ac33e4685efcba303096bd136991b75e4031bd4a`,
idêntico ao manifesto. Ocorrência `034a0e51-7fef-44f1-9251-a1b19ad6eb23` já está
FALSE_POSITIVE, hash `cdc25cdd05ee25c9ea83a53a4aa750dd`, range3583–3588/offsets18–19.
Renovação individual liberada com esses valores e evidência; nenhuma transição do
servidor necessária para essa ocorrência. Demais itens do manifesto ficam preservados.

## Tooling — revisão estática das correções

Resolução de docker/git/openssl passou a usar trusted-executable existente: valida
paths absolutos, proprietário/modos/ancestrais/symlinks e recusa binários no workspace.
Tmpfs da API passou a /run/radius-app privado0700/uidgid do executor, read-only no restante,
sem portas publicadas e com diretórios de dados explicitamente dentro desse tmpfs.
Regex de contagem de migrations é ancorada e limitada; browser aguarda finished sem
comparação impossível com retorno. Collector exige descoberta do laboratório RADIUS,
opt-in explícito e resultado real das fases/cleanup; mantém V8 nos workers e não alega
provenance TS nativa para o runner executado por tsx.

Ponto pendente enviado ao implementador: timeout/limite de saída do subprocesso TLS
em fullstack-lab.test.mjs deve aguardar término/cleanup confirmado após sinalizar, em vez
de rejeitar imediatamente deixando subprocesso potencialmente ativo. A revisão de
tooling ainda requer fechamento dessa borda e testes focais, sem repetir gate integral.

Revisão posterior do candidato congelado: borda resolvida pela eliminação do subprocesso
TLS. runTlsLab recebe explicitamente cliente recém-compilado e executa no processo do
teste, usando cleanup do laboratório. Builds shared/backend/frontend-types/frontend
precedem execução; ambiente de build não herda V8/provenance/tokens. Import do cliente
usa URL real de dist e não reatribui execução ao TypeScript. Coletores exigem descoberta
e opt-in do teste, resultados das quatro fases e cleanup; percentuais/provenance finais
ainda dependem da coleta real, sem inferência por mera presença de arquivos de cobertura.
Parecer estático do tooling: PASS_WITH_WARNINGS, condicionado às validações reais.

Diff estrutural do manifesto contra HEAD confirmou somenteSQ-0165 alterada, sem
adições/remoções. Fonte/range/evidência atualizados conforme revisão individual acima;
regra, fingerprint, hash de ocorrência e justificativa preservados. Nenhuma revisão
favorável a S4790 é inferida dessa renovação independente.

## Outros bloqueios

Oito achados novos em radius-client.ts e tooling precisam decisões individuais e
evidência correspondente à fonte final. MD5 faz parte do protocolo, mas exige análise
de contexto e limites (TLS/verificação binária), não supressão automática. As regras
de PATH/tmpfs exigem comprovar binário confiável e isolamento efetivo dos recursos.
Cobertura e testes falhos continuam bloqueios independentes de qualquer decisão de
falso positivo. Nenhuma execução integral ou mudança de threshold foi realizada pelo
revisor nesta etapa.
