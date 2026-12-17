# NA-0223 — Revisão independente S4790

## Revisão após autorização de TLS obrigatório

**Parecer contextual favorável, condicionado à confirmação da ocorrência na análise
do candidato final; proposta preparada nos manifestos locais, sem aplicação ao servidor.** A decisão
negativa inicial abaixo permanece válida para o candidato UDP operacional anterior.

Usuário autorizou TLS obrigatório e UDP exclusivamente laboratorial. Conferidos
radius-transport-policy.ts, guard no início de RadiusUdpClient.authenticate antes de
encode/socket, guards administrativos save/test, projeção pública e preservação de
has para configuração herdada. UDP exige NODE_ENV=test, opt-in literaltrue e allowlist
limitada com endpoint/porta exatos; production/development recusam mesmo com flags.
Os chamadores do verificador são cliente UDP guardado, cliente TLS autenticado e testes.
TLS exige validação de cadeia/nome e certificado cliente, sem downgrade. No fluxo
operacional suportado, MD5 é compatibilidade de protocolo dentro do canal mTLS; não
fornece a fronteira criptográfica que protege login. Testes sintéticos UDP não podem
ser usados para justificar disponibilidade operacional do transporte desprotegido.

Inspecionados testes de production/development sem datagrama, allowlist inválida,
secundário diferente, recusa administrativa sem invocar cliente e preservação do
estado ativo legado. Execução e coleta finais devem confirmar candidato e regressões;
esta revisão não inventa aprovação de gate nem execução independente desses novos testes.

Proposta individual: ID `SQ-NA0223-MD5`, regra typescript:S4790, ocorrência histórica
`7f329fa3-9dc7-491e-b0ea-6aa6082f3fa8`, hash `e8be452cb12c9df1988948e4fb72f3b1`.
Fonte revisada SHA256 `4f171d968420faedba2c1058d02cf1d8b9d28fe5bbed93b0433dc4c4cbccd1de`.
Range esperado33:25–35, deslocado da análise histórica32:25–35 pela nova importação.
Confirmar range/hash/source final e fingerprint da regra antes de registrar/apply.
Justificativa deve citar esta revisão, política central, testes e evidência TLS real;
não declarar MD5 seguro em geral. Se UDP operacional for reintroduzido, revisão perde
validade e deve reabrir. Não implantar operação suportada como NODE_ENV=test com perfil
laboratorial; esse uso deliberado fica fora do contrato verificado.

## Conferência individual dos manifestos — 2026-12-16T01:30:36-03:00

Comparação com HEAD: reviewed-false-positives.json altera somente SQ-0165 e acrescenta
SQ-NA0223-MD5; nenhuma entrada removida. accepted-findings.json acrescenta somente a
assinatura individual MD5, count 1 e status context_reviewed, sem outras alterações.
Assinatura recalculada pelo ledger.signature:
`90e5e45f725ee44b877df7ced1c8c67664c78892be29aa278a407672efc50bb6`.
SHA da fonte local, range 33:25–35, hash histórico da ocorrência e fingerprint da regra
coincidem com a proposta acima. Justificativa e referências descrevem o contexto TLS
obrigatório e os guards UDP, sem exclusão de regra ou aprovação genérica de MD5.

**Preparação individual aprovada; aplicação ainda condicionada.** O novo export deve
confirmar exatamente identidade/range/hash, análise/revision e regra instalada sobre
checkout limpo e candidato em commit autorizado. Nenhuma transição API realizada;
esta conferência não aprova o gate nem substitui a coleta real final pendente.

## Execução independente focal — 2026-12-16T01:37:29-03:00

PASS: 62 testes em três arquivos, duração Vitest 1,92 s: radius-transport-policy.test.ts,
radius-client.test.ts e radius-admin.service.test.ts. Executados pelo revisor com Node
gerenciado do projeto, PATH sanitizado e TMPDIR canônico, sem Docker ou gate integral.
Log privado: `.tmp/radius-enforcement-independent-20261216-node24.log`.
Confirmados produção/desenvolvimento com flags laboratoriais recusados antes de qualquer
datagrama, allowlist limitada e exata, migração de UDP herdado para TLS com material
privado, preservação do estado ativo herdado com recusa de save/test operacional UDP,
e configuração operacional vazia iniciando em TLS. Não foram executados aqui os testes
de handshake TLS real; a coleta integrada permanece evidência separada pendente.

Hashes SHA256 das fontes cobertas:

- radius-transport-policy.ts: `1450d2b754dc89c0584937c48bbddb4cd1bd8b84884591a8c24f53af0236097e`.
- radius-client.ts: `4f171d968420faedba2c1058d02cf1d8b9d28fe5bbed93b0433dc4c4cbccd1de`.
- radius-admin.service.ts: `9a96cd62fb0b222e84958803b9988aadd2057f7804df08b6a1d8ca7300b5d835`.

Tentativa inicial com `/usr/bin/node` incompatível falhou antes dos testes; log preservado
em `.tmp/radius-enforcement-independent-20261216.log`. A execução acima corrigiu somente
o executável para o toolchain do projeto, sem alteração de fontes ou testes.

## Decisão inicial preservada (UDP operacional)

Ocorrência7f329fa3-9dc7-491e-b0ea-6aa6082f3fa8, radius-client.ts:32.
Fonte SHA256 `092e68ef798da668f99a9986086cf7256e87e4c7ee6e84476382f390c90a3c0f`.
Regra instalada typescript:S4790, tipo VULNERABILITY; fingerprint
`3b9f1acc456fde9108aa9d0340023461384328003c56f450bcebc01d0af9e895`.
Regra consultada somente leitura na API local; nenhuma credencial ou transição exposta.

## Decisão

**Não aprovar FALSE_POSITIVE no candidato atual apenas pela exigência do protocolo.**
A regra instalada cobre expressamente MD5 e HMAC-MD5 legados usados em integridade de
dados sensíveis. O mesmo verificador serve UDP e RadSec; no caminho UDP ele participa
diretamente da decisão de autenticação de login sem proteção TLS independente.
Endereço privado, por si só, não assegura integridade/confidencialidade do transporte.

Foram conferidos limites20..4096bytes, identificador/código/tamanho/TLV, recusa Proxy-State,
Message-Authenticator único obrigatório, Response Authenticator e HMAC comparados por
timingSafeEqual. Essas proteções e testes de respostas adulteradas são relevantes e
devem permanecer; não tornam falso o uso sensível explicitamente descrito pela regra.

Em RadSec com mTLS verificado, o MD5 interno cumpre compatibilidade de formato sob
canal protegido; essa justificativa não pode ser estendida automaticamente ao UDP.
Substituir por SHA256 quebra o protocolo; esconder literal, suprimir regra ou retirar
fonte do scan não é correção. Alternativas honestas exigem decisão explícita: aceitação
temporária de risco com limites operacionais, ou TLS obrigatório na operação e UDP
restrito a laboratório opt-in, seguido de nova revisão contextual da arquitetura.

## Baselines e autorização

accepted-findings.json contém decisões contextuais para comparação local; não altera
sozinho estado de issue/gate do servidor. reviewed-false-positives.json é consumido por
reconcile, que aplica somente falsos positivos documentados, nunca aceitação de risco.
Não adicionar esta ocorrência como falso positivo para satisfazer o gate atual.

reconcile exige checkout rastreado limpo, HEAD/revision iguais e blobs Git correspondentes
a todos os hashes revisados, inclusive em dryRun. Não existe via suportada para aplicar
revisões sobre esta árvore suja sem commit; assume-unchanged, commit artificial ou
remoção desses checks seria bypass. Preparar candidato/evidência e solicitar a autorização
necessária ao fluxo de commit, sem presumir autorização de publicação.

Nenhuma baseline, fonte de aplicação ou estado Sonar foi alterado nesta revisão.
