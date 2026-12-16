# NA-0223 — Proposta individual de renovação MySQL/FIPS

Data: 2026-12-16. **APROVADO explicitamente pelo usuário; duas renovações aplicadas.**
Pedido restrito às duas linhas abaixo de `security/image-triage.json`; não inclui
novas aceitações de risco, outros achados ou extensão da validade.

| Pacote | Advisory | Versão anterior | Versão instalada proposta | Severidade | Fix do canal FIPS preservado |
|---|---|---|---|---|---|
| openssl-libs | ELSA-2026-50075 | 1:3.5.9-1.0.1.el9_9 | 1:3.5.10-1.0.1.el9_9 | High | 10:3.5.1-7.0.1.el9_7_fips |
| openssl-libs | ELSA-2026-500448 | 1:3.5.9-1.0.1.el9_9 | 1:3.5.10-1.0.1.el9_9 | High | 10:3.5.8-2.0.1.el9_8_fips |

Preservar imagem `nodeaccess-mysql:8.4.12-1`, distro oraclelinux 9.9, namespace
`oracle:distro:oraclelinux:9`, IDs, severidades, fontes e fixes exatos. A entrada GnuTLS
ELSA-2026-50346 fica intacta. Validade permanece **2026-12-19**, com bloqueio retomado
em **2026-12-19T00:00:00Z**, sem ampliação para outras versões ou canais.

## Evidência independente

O relatório Grype do run 49793571275/job 153407096655 identifica o RPM regular epoch 1
instalado na imagem; as exceções antigas deixaram corretamente de casar ao mudar a versão.
O scanner concluiu sete imagens com banco válido; a falha não foi de infraestrutura.

[Oracle ELSA-2026-111466](https://linux.oracle.com/errata/ELSA-2026-111466.html), publicada
em 10/12, identifica exatamente openssl-libs 3.5.10-1.0.1.el9_9 no BaseOS Latest e o
rebase upstream 3.5.10. As erratas [ELSA-2026-50075](https://linux.oracle.com/errata/ELSA-2026-50075.html)
e [ELSA-2026-500448](https://linux.oracle.com/errata/ELSA-2026-500448.html) explicitam
epoch 10 para pacotes com sufixo FIPS, distintos do epoch 1 regular.

As [notas oficiais OpenSSL 3.5](https://www.openssl-library.org/news/openssl-3.5-notes/index.html)
listam explicitamente os doze CVEs da errata de janeiro corrigidos em 3.5.5 e
CVE-2026-84782 corrigido em 3.5.9. A justificativa utiliza pacote/rebase exato do
fornecedor e correções upstream explícitas; não depende apenas da ordem das versões
ou da ausência de outro alerta. Changelog instalado não foi consultado em container;
foram usados inventário bruto e changelog publicado pela Oracle. Não se declara
OpenSSL genericamente livre de vulnerabilidades.

Fontes oficiais arquivadas e hashes em `.tmp/NA-0223/ci-0142245-images/source-evidence.json`.
Relatórios brutos CI, diagnóstico e cópia proposta ficam na mesma pasta privada.
`image-triage-proposed.json` altera apenas versões/motivos dessas duas ocorrências e
data da revisão. O manifesto do candidato não foi alterado.

## Replay e limites

Replay offline com a função existente reviewedImageFinding: ambas as ocorrências
não casam com a política atual e casam exatamente com a proposta; outra versão,
imagem ou advisory e a data de expiração são recusados. GnuTLS permanece inalterado;
zero bloqueios MySQL remanescentes nessa simulação. Evidência: `replay-result.json`.
Isso não é novo scan/build nem aprovação da CI: o backend tem três achados Go que
exigem atualização real separada, e o candidato corrigido precisa passar seus checks.

## Decisão requerida

Revisão separada da correção Go: diff do backend.Dockerfile altera somente comentário
e imagem builder de Go 1.26.11 para 1.26.12/alpine3.24 por digest. Docker CLI 29.9.2 e
checksum de seu tarball permanecem intactos. Evidência privada go-image-fix registra
origem do manifesto, hash verificado e testes de política aprovados, sem build Docker.
Parecer do delta mínimo favorável; novo build/scan continua necessário. Essa atualização
real não faz parte das duas exceções MySQL propostas.

O procedimento [image-gate-review.md](../../11/NA-0181-image-vulnerability-gate/image-gate-review.md)
determina: “renovação exige nova decisão do responsável, nova evidência datada e revisão
independente”. Solicita-se aprovação somente das duas renovações exatas descritas,
mantendo a validade vigente. A aprovação anterior de 51 exceções Gitleaks não cobre
esta proposta de imagens. Aplicar somente após decisão explícita e revisão do delta.

## 2026-12-16T10:32:34-03:00 — Aprovação e aplicação

Usuário respondeu “Aprovado” à solicitação específica das duas renovações. Aplicadas
somente as versões/motivos revisados e a data de revisão; imagem, distro, IDs, fontes,
fixes, severidades, GnuTLS e expiração2026-12-19 preservados. A descrição acima da
proposta não aplicada é histórica. Novo scan do candidato continua pendente.
