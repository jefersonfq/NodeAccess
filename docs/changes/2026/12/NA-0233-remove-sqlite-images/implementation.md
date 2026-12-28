# NA-0233 — Registro da implementação

## Pedido e objetivo

Corrigir as vulnerabilidades das imagens do agente TLS e do guacd, mantendo os patches do guacd (usuário, 2026-12-26).

## Implementação

Base `3d7bd8d6f3e152b02a5b3040589412b9f02554dd`. As duas imagens deixam de conter a SQLite. No guacd saiu `util-linux-login`; no agente TLS saíram `sqlite-libs` e o módulo `sqlite3` do Python. A construção falha se a biblioteca voltar. Patches inalterados. O usuário do sistema `guacd` passou a ter `/bin/false` como shell, porque `/sbin/nologin` saiu com o pacote.

O contêiner do guacd do ambiente de desenvolvimento usa a imagem nova.

## Validação

Ran, com imagens locais `na0233`:

- Testes de política das imagens: 356/356.
- Integração do agente TLS: PASS.
- Protocolos RDP TLS, VNC e SSH: PASS, sem queda nem asserção.
- Navegador, guacd atual (`na0230`) e novo no mesmo laboratório: tamanhos de tela iguais e área de transferência funcionando nos dois sentidos, em RDP e VNC. Janela RDP completa ao conectar.
- Grype: agente TLS sem achado alto. guacd só com CVE-2018-6553 (cups-libs) e CVE-2026-59850 (libssh2), os dois já revisados como falsos positivos.

O script do navegador não encerra sozinho após gravar o resultado, nas duas imagens; o laboratório fica em `.tmp/`, fora do Git.

## Pendências

- `security/guacd-image-triage.json` (falsos positivos de cups-libs e libssh2) foi renovado, com revisão independente PASS, e vence em 2027-01-09.
- `security/sqlite-image-triage.json` venceu em 2026-12-19 e não tem mais efeito, mas ainda é lido pela varredura e por um teste; remover os três juntos em limpeza separada.
- Homologação de RDP e VNC pelo usuário; sem teste em Windows real nem NLA.
- Commit e PR autorizados pelo usuário em 2026-12-26; merge e publicação não. Planilha de metas não atualizada.

## Recuperação

Marcar a imagem anterior com a tag em uso, recriar os contêineres e reverter o PR. Sem mudança de dados.

## Diário de interações

### 2026-12-26T18:20:36-03:00 — Remoção da SQLite e revisão

Usuário pediu a correção preservando os patches do guacd. A SQLite foi retirada, a revisão independente aprovou e pediu ajustes na conferência, no teste e na redação. A imagem do guacd foi reconstruída, com os mesmos pacotes, e protocolos, tela e Grype passaram de novo. Próximo passo: verificações do PR e homologação de RDP e VNC.
