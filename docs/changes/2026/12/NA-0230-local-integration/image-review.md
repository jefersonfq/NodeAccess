# NA-0230 — Revisão individual das imagens, 21/12/2026

Escopo autorizado pelo responsável até 28/12/2026 às 00h UTC, condicionado à confirmação independente e nova varredura. O Grype conserva os alertas High nos relatórios brutos. Qualquer mudança fora das correspondências exatas continua bloqueante.

## MySQL 8.4.12-1, Oracle Linux 9.9

Conferência das listas de CVEs do Grype com cada aviso Oracle e o pacote regular. Os quatro avisos usam epoch 10 do canal FIPS. O número do epoch isolado não determina a decisão.

| Aviso | Evidência por pacote |
|---|---|
| [ELSA-2026-50075](https://linux.oracle.com/errata/ELSA-2026-50075.html) | Os 12 CVEs afetam a série 3.5 antes de 3.5.5 segundo o [OpenSSL](https://openssl-library.org/news/vulnerabilities-3.5/). O RPM regular openssl-libs 1:3.5.10-1.0.1.el9_9 incorpora o rebase 3.5.10. |
| [ELSA-2026-500448](https://linux.oracle.com/errata/ELSA-2026-500448.html) | O [OpenSSL](https://openssl-library.org/news/vulnerabilities-3.5/) documenta CVE-2026-84782 antes de 3.5.9. O rebase instalado em 3.5.10 supera o limite. |
| [ELSA-2026-500743](https://linux.oracle.com/errata/ELSA-2026-500743.html) | Aviso novo. Comparação dos 13 identificadores com a [errata regular ELSA-2026-111466](https://linux.oracle.com/errata/ELSA-2026-111466.html) para 3.5.10-1.0.1.el9_9. Nenhum ausente. |
| [ELSA-2026-50346](https://linux.oracle.com/errata/ELSA-2026-50346.html) | gnutls 3.8.10-10.el9_9. O histórico do RPM regular inclui correções para os 13 identificadores associados no Grype e para CVE-2025-9820 e CVE-2025-14831 também citados no texto da errata. |

## guacd 1.6.0-1, Alpine 3.24.3

- [CVE-2018-6553](https://ubuntu.com/security/CVE-2018-6553) afeta o confinamento AppArmor do backend dnssd no Ubuntu. A imagem tem cups-libs 2.4.21-r0 e não contém /usr/sbin/cupsd, /usr/lib/cups/backend/dnssd ou /etc/apparmor.d/usr.sbin.cupsd.
- [CVE-2026-59850](https://nvd.nist.gov/vuln/detail/CVE-2026-59850) trata de libssh. O CPE de libssh foi atribuído a libssh2 1.11.1-r4, projeto distinto. O inventário APK e as bibliotecas em /usr/lib confirmam libssh2 sem libssh.

## Rastreabilidade

Dados públicos, históricos e saídas de verificação em .tmp/close230 no ambiente de revisão. Comandos de leitura usados em contêineres descartáveis sem rede incluem rpm -q --changelog, apk info e conferência dos arquivos mencionados. A validade termina antecipadamente se mudarem os campos conferidos pelas políticas. Exigir nova análise a cada vencimento.

## Resultado consolidado

Parecer independente favorável aos seis casos, condicionado à nova varredura. A verificação do sistema de arquivos confirmou a ausência dos três arquivos do CUPS listados acima. Todos os 349 testes das políticas passaram. O primeiro scan excedeu o limite ao baixar a base. Após atualizar a base em separado, a varredura das sete imagens locais passou em 2026-12-22T01:12:24.597Z. Scanner anchore/grype@sha256:e4a44ef45d285b829ce6efe2642980329661bd2d18eab5fc539138d4adaebbbe. Relatórios brutos em artifacts/security/images. As tags dos serviços foram preservadas após o teste.

| Referência verificada | ID local imutável | High em triagem |
|---|---|---|
| nodeaccess-backend:security-local | sha256:55254cbab77a6b0ae2aaaf6ac48670b49984635df7488758c15e79fa45d5bc67 | 0 |
| nodeaccess-frontend:security-local | sha256:826cc02eb846645356ea6c73bf76cf0e0531f872299916b358d1f9ad4bb1674e | 0 |
| nodeaccess-frontend-k8s:security-local | sha256:99fd3beb4069b501edea7d905805bc20eec97130f700e26a04f3a14d6eb8fead | 0 |
| nodeaccess-tls-agent:security-local | sha256:9bf05eb60dc6582d5a9465ec857df92ee940cf72d18b4c2e1d132b4fc962cea7 | 0 |
| nodeaccess-mysql:8.4.12-1 | sha256:e5129ffd6ba5915c032391935d85a234ada19243ce8ba5e9612b8a5544275ae4 | 4 |
| nodeaccess-redis:8.2.10-1 | sha256:fcbf700949b93b0f6758695c786018bd5bcb708636017be7d56632da13a41e44 | 0 |
| nodeaccess-guacd:1.6.0-1 | sha256:fc366ea1ee710db4d985c1fecd4c79da37164ad494ef698d9f911aa6386580a4 | 2 |

As duas referências do frontend foram reconstruídas e verificadas novamente em 2026-12-22T03:37:57.563Z após os ajustes de SCIM e do nome de exportação. A tabela mostra os últimos IDs verificados. Nenhum High nesses dois artefatos. O relatório consolidado inicial e os dois registros finais estão em .tmp/close230/first-images.json e .tmp/close230/final-front.json.
