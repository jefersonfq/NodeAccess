# NA-0237 — Conferência da imagem MySQL

A renovação autorizada em 29/12/2026 abrange exclusivamente as quatro correspondências exatas da política da NA-0230. Validade até 04/01/2027 às 00h UTC. O [CI de 90f43d3dd](https://github.com/jefersonfq/NodeAccess/actions/runs/52441514196/job/162225459769) bloqueou quatro alertas altos no MySQL. Os outros onze registros da imagem são médios e permanecem no relatório.

## Evidências e limites

SHA-256 do relatório MySQL analisado em revisão independente `53ab842a993e9496b9840d3096b5fbd2b7ebcf5dc029a6d9c414af022602b789`. O parecer PASS_WITH_WARNINGS conferiu as quatro combinações de distribuição, pacote, versão, namespace, aviso, severidade, correção e origem, incluindo os identificadores associados. A simulação com 15 registros selecionou apenas os quatro previstos. A troca de versão ou expiração invalidou a seleção. Os IDs das imagens local e do CI diferem. A verificação de RPMs não comprova identidade de imagens. Exigir nova varredura no CI e na imagem final antes da implantação.

| Aviso | Pacote regular | Conferência |
|---|---|---|
| [ELSA-2026-50075](https://linux.oracle.com/errata/ELSA-2026-50075.html) | openssl-libs 1:3.5.10-1.0.1.el9_9 | O aviso é do canal FIPS. Para a série 3.5, os 12 identificadores do relatório foram corrigidos em 3.5.5 conforme o [OpenSSL](https://openssl-library.org/news/vulnerabilities-3.5/). |
| [ELSA-2026-50346](https://linux.oracle.com/errata/ELSA-2026-50346.html) | gnutls 3.8.10-10.el9_9 | A correção indicada tem sufixo FIPS. Os 13 identificadores associados constam do histórico do RPM regular consultado com rpm -q --changelog gnutls. |
| [ELSA-2026-500448](https://linux.oracle.com/errata/ELSA-2026-500448.html) | openssl-libs 1:3.5.10-1.0.1.el9_9 | O [OpenSSL](https://openssl-library.org/news/vulnerabilities-3.5/) indica correção de CVE-2026-84782 na série 3.5 em 3.5.9. |
| [ELSA-2026-500743](https://linux.oracle.com/errata/ELSA-2026-500743.html) | openssl-libs 1:3.5.10-1.0.1.el9_9 | Os 13 IDs associados constam do [aviso regular ELSA-2026-111466](https://linux.oracle.com/errata/ELSA-2026-111466.html) que fornece a versão instalada. |

## Critérios

A distinção de epoch e sufixo exige confirmação por pacote. Preservar o relatório bruto com severidades originais. Qualquer mudança da combinação, expiração ou novo alerta exige nova decisão. Revalidar a imagem construída antes de publicar. A revisão técnica independente e a autorização de retenção são etapas separadas.

- ELSA-2026-50075 — CVE-2025-11187, CVE-2025-15467, CVE-2025-15468, CVE-2025-15469, CVE-2025-66199, CVE-2025-68160, CVE-2025-69418, CVE-2025-69419, CVE-2025-69420, CVE-2025-69421, CVE-2026-22795, CVE-2026-22796

- ELSA-2026-50346 — CVE-2026-33845, CVE-2026-33846, CVE-2026-3832, CVE-2026-3833, CVE-2026-42009, CVE-2026-42010, CVE-2026-42011, CVE-2026-42012, CVE-2026-42013, CVE-2026-42014, CVE-2026-42015, CVE-2026-5260, CVE-2026-5419

- ELSA-2026-500448 — CVE-2026-84782

- ELSA-2026-500743 — CVE-2026-107493, CVE-2026-107494, CVE-2026-107496, CVE-2026-121482, CVE-2026-124709, CVE-2026-35190, CVE-2026-84785, CVE-2026-84786, CVE-2026-88822, CVE-2026-88823, CVE-2026-95690, CVE-2026-95691, CVE-2026-95692
