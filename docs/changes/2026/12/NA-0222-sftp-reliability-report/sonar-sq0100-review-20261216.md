# NA-0222 — Revisão individual SQ-0100

Data: 2026-12-16, America/Sao_Paulo. Candidato local em `.tmp/NA-0222-integration`,
base RADIUS `5408610d957d8848021b5aff091820070e9ac286`; alterações SFTP ainda locais.

**Parecer favorável à renovação individual, condicionado ao candidato final e à nova
análise exata. Nenhuma baseline ou estado Sonar alterado nesta revisão.**

Comparação de todas as fontes de `reviewed-false-positives.json` encontrou somente
SQ-0100 obsoleta. Os outros hashes revisados, inclusive MD5 RADIUS e SQ-0165, coincidem
com as fontes presentes. Não há justificativa para renovação em massa.

O bloco uploadRef em FileManager.vue é idêntico ao da base RADIUS: input type=file,
multiple, class hidden e onFileSelected. Deslocou-se de linhas 787–793 para 768–774.
A alteração SFTP redireciona a seleção para a fila, mas não muda o controle de seleção
exposto ao usuário. O NButton visível mantém texto traduzido fileManager.uploadBtn
(“Upload” em PT/EN), acionamento triggerUpload e estado disabled. triggerUpload chama
uploadRef.click(). Não foi encontrada redefinição local de `.hidden` que revele o input.

A justificativa contextual existente permanece: o input com display:none não participa
da árvore de acessibilidade; o controle apresentado é o botão nomeado. Não usar
tabindex negativo como substituto dessa condição. A regra instalada foi consultada
por API somente leitura: Web:InputWithoutLabelCheck, tipo BUG, fingerprint inalterado
`364063b4ce150ed114c1a468ac33e4685efcba303096bd136991b75e4031bd4a`.
Seu texto trata da associação de nome aos campos; a exceção aqui é contextual por
controle oculto via CSS, não alegação de que type=file integra as exceções literais
de tipo da regra. Se o input se tornar visível ou perder o acionador nomeado, reabrir.

## Proposta exata, ainda não aplicada

Preservar ID, regra, arquivo, hash de ocorrência, fingerprint da regra e rationale.
Atualizar somente sourceSha256/range e acrescentar este parecer ao array evidence:

```json
{
  "id": "SQ-0100",
  "rule": "Web:InputWithoutLabelCheck",
  "file": "apps/frontend/src/components/FileManager.vue",
  "hash": "cdc25cdd05ee25c9ea83a53a4aa750dd",
  "range": {
    "startLine": 768,
    "endLine": 774,
    "startOffset": 6,
    "endOffset": 7
  },
  "sourceSha256": "a7f22f093c4be2e5797bfa644fe7849e9d31c0852ee20703bc0862ac00db44dc",
  "ruleSha256": "364063b4ce150ed114c1a468ac33e4685efcba303096bd136991b75e4031bd4a",
  "additionalEvidence": "docs/changes/2026/12/NA-0222-sftp-reliability-report/sonar-sq0100-review-20261216.md"
}
```

additionalEvidence acima é instrução de revisão para anexar ao array existente, não
novo campo do schema do manifesto. Os offsets são preservados pelo bloco idêntico;
range/hash/identidade devem ser confirmados no export da análise do candidato final.
Não modificar accepted-findings nem criar ocorrência adicional para este deslocamento.

Nenhum browser, Docker ou gate foi executado pelo revisor nesta etapa. Validação visual,
manual e PTY em execução pelo implementador são evidências separadas; não são presumidas
aprovadas aqui. A falha integral anterior da NA-0222 permanece válida até nova validação.
