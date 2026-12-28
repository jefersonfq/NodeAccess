# NA-0233 — Revisão dos alertas do guacd

Renovação de dois falsos positivos em `security/guacd-image-triage.json`. Validade: de 2026-12-26 a 2027-01-09 (14 dias). Só datas e referência mudaram; pacote, versão, CVE, CPE, severidade e motivo são os mesmos.

| CVE | Pacote | Por que não se aplica |
|---|---|---|
| [CVE-2018-6553](https://nvd.nist.gov/vuln/detail/CVE-2018-6553) | cups-libs 2.4.21-r0 | Falha do perfil AppArmor do backend dnssd em pacotes do Ubuntu (o NVD também lista Debian 8 e 9). O pacote contém apenas `libcups.so.2` e `libcupsimage.so.2`; não há `cupsd`, backend dnssd nem perfil AppArmor na imagem |
| [CVE-2026-59850](https://nvd.nist.gov/vuln/detail/CVE-2026-59850) | libssh2 1.11.1-r4 | Falha da libssh, projeto distinto. A imagem tem só `libssh2.so.1` |

Verificado em 2026-12-26 na imagem local `nodeaccess-guacd:na0233`, em contêiner sem rede, com `apk info` e busca de arquivos. O Alpine 3.24 e o edge não oferecem versão mais nova dos dois pacotes. A varredura Grype da mesma imagem encontrou somente esses dois achados altos.

A SQLite saiu da imagem, então `CVE-2026-154739` e `CVE-2026-154740` não precisam de exceção.

## Revisão independente

Feita em 2026-12-26 por subagente, somente leitura: PASS. Conferiu os campos contra o relatório Grype, os arquivos na imagem, as páginas do NVD e os hashes dos patches e dos binários gráficos, idênticos aos da imagem anterior.

Ajustes feitos a partir dela: a conferência de ausência da SQLite passou para depois da última instalação de pacotes, o teste ficou mais rígido e a redação foi corrigida. A imagem do guacd foi reconstruída e testada de novo depois disso.
