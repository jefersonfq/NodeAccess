# NA-0221 — revisão individual para renovação de SQ-0100

Estado: renovação individual de SQ-0100 aplicada após revisão independente e verificação da ocorrência/regra. As outras 200 entradas foram preservadas. Reconciliação final exige checkout limpo correspondente ao commit analisado; não há aprovação de gate.

Revisor: agente independente de validação `/root/presence_validation`.
Data: 2026-12-04T05:29:06-03:00. Base: `311407961f2c67e0708e643b895e9fa091c5e696`.

## Identidade e comparação

| Campo | Evidência anterior | Candidato atual |
| --- | --- | --- |
| ID | SQ-0100 | Mesmo achado proposto, sujeito ao scanner |
| Regra | Web:InputWithoutLabelCheck | Sem proposta de alteração |
| Arquivo | apps/frontend/src/components/FileManager.vue | Mesmo arquivo |
| Range | 685–691, offsets6–7 | 770–776, offsets6–7, conferido na fonte |
| sourceSha256 | d80e52e9d1a4647c694ef9cd9e5d73603f43a2713f5a26071f7378f9c6a1ff7f | be17186a1f11950870cee269bc70baa9fccf99a629384ea87893c0c8b24bb110 |
| hash da ocorrência registrado | cdc25cdd05ee25c9ea83a53a4aa750dd | Não inferido; aguardar análise final |
| ruleSha256 registrado | 364063b4ce150ed114c1a468ac33e4685efcba303096bd136991b75e4031bd4a | Não recalculado nesta etapa; conferir definição instalada |

O manifesto revisado contém201findings: comparação SHA256 de cada arquivo confirmou200 entradas preservadas e apenas SQ-0100 divergente. Isso não representa a contagem total de achados do scanner nem autoriza atualização coletiva.

## Justificativa individual

A justificativa histórica em `docs/changes/2026/11/NA-0093-sonar-delivery/reconciliation/frontend.json` classifica especificamente o input uploadRef múltiplo oculto, acionado por botão visível nomeado. O bloco input permanece textualmente igual ao da base: ref uploadRef, type file, multiple, class hidden e change onFileSelected. Seu deslocamento decorre das adições de transferência acima do bloco. O fluxo visível continua NButton com texto traduzido Upload e click triggerUpload; a função chama uploadRef.click(). Não se utiliza tabindex=-1 como fundamento de dispensa de nome.

A alteração no restante de FileManager exige renovar o hash do arquivo inteiro, mas não introduz um campo de arquivo sem nome exposto ao usuário. O input instrumental continua display:none; o controle efetivamente apresentado é o botão nomeado, inclusive operável por teclado. Portanto a justificativa original permanece tecnicamente sustentada para **esta ocorrência**, sem redefinir falso positivo para conveniência do gate e sem generalização a outros inputs.

## Validação adicional executada

Chromium privado, frontend do worktree, API sintética isolada do harness:

- computedStyle do input type=file: display none;
- botão localizado por role button e nome acessível `↑ Upload`, visível e habilitado;
- foco no botão e Enter abriram filechooser real com isMultiple=true;
- seleção vazia encerrou o ensaio sem upload.

PASS em `.tmp/NA-0221-upload-label-review/upload-label-review.json`; log `.tmp/NA-0221-upload-label-review.log`. Cópia temporária do ensaio em `.tmp/NA-0221/.tmp/sftp-diagnostic/upload-label-review.cjs`. Não alterados app/tools/catálogo ou registros de aceitação. Esse ensaio não simula leitor de tela, nem valida todos os navegadores/SOs.

## Condições para renovação

Após análise final, conferir rule/hash/range e vínculo ao analysisId/revision do candidato. Revalidar ruleSha256 com definição instalada, em vez de copiar por suposição. Atualizar somente SQ-0100 se continuar sendo a mesma ocorrência tecnicamente revisada; preservar200 demais entradas do manifesto. Se identidade/regra/contexto divergirem, reabrir revisão. Manter falhas de teste/cobertura/scanner separadas desta classificação. Aprovação de commit/checkout limpo não é concedida por este documento.

## Verificação e renovação aplicada

2026-12-04T05:54:48.679918-03:00 — Análise ca237309-90a4-441d-8af4-3feaddd93188, revision311407961f2c67e0708e643b895e9fa091c5e696 (worktree). API confirmou ocorrência17a7c454-1215-476c-9512-a55c4660791d, mesma regra/hash, range770–776 offsets6–7. ruleFingerprint da definição instalada coincidiu com364063b4ce150ed114c1a468ac33e4685efcba303096bd136991b75e4031bd4a. Atualizados apenas sourceSha256/range/evidência da SQ-0100; rationale e200 demais entradas idênticos. Evidências privadas .tmp/NA-0221-rule-review.json e .tmp/NA-0221-reviewed-occurrence.json. Nenhuma transição de issue foi solicitada à API.

## Renovação individual após correção de download pela sessão

2026-12-04T08:52:49-03:00 — revisor independente `/root/ci_security_review`, base100c950a5992c8c9be8d34fe3be75e26d86b43c7. O bloco input uploadRef é byte a byte idêntico ao da base revisada; permanece oculto e acionado pelo botão Upload nomeado via triggerUpload. As mudanças de download acima deslocaram o mesmo bloco de770–776 para787–793, offsets6–7 preservados. Não foi criado novo campo de arquivo exposto. O ensaio de teclado/filechooser anterior permanece evidência histórica do bloco inalterado; não foi reexecutado nesta renovação.

SHA256 do arquivo: `be17186a1f11950870cee269bc70baa9fccf99a629384ea87893c0c8b24bb110` → `1201bdcfc99f6e24d1f42df18b8c166d38662ba1f26ed66d4953fba099ac8569`. Alterados somente range.startLine/range.endLine/sourceSha256 da SQ-0100; hash da ocorrência, regra, ruleSha256, rationale, evidence e as200 demais entradas permanecem estruturalmente iguais a HEAD.

Consulta read-only à API local em `2026-12-04T11:52:15.919Z` confirmou regra `Web:InputWithoutLabelCheck`, ruleFingerprint `364063b4ce150ed114c1a468ac33e4685efcba303096bd136991b75e4031bd4a` e ocorrência `17a7c454-1215-476c-9512-a55c4660791d` com hash `cdc25cdd05ee25c9ea83a53a4aa750dd`. A análise atualmente disponível é `edcd3d91-b3ea-44a7-8560-cf606f56f386`, revision100c950a5992c8c9be8d34fe3be75e26d86b43c7, portanto seu range770–776 corresponde ao HEAD anterior;787–793 foi medido na fonte atual, não atribuído a análise ainda inexistente. A próxima validate:sonar do coordenador deve confirmar identidade/range no candidato atual. Nenhuma transição de issue, baseline, threshold, regra ou análise foi executada por esta renovação.

Evidência privada somente de metadados: `.tmp/NA0221agent-validation/sonar-occurrence-review.json` e `individual-renewal.json`. Revisão da fonte/regra: PASS; gate do novo candidato: pendente da análise integral.
