# NA-0223 — Correções necessárias para integração

O usuário autorizou integrar RADIUS e a frente SFTP, com homologação humana posterior.
RADIUS segue na PR115; SFTP NA-0222 tem candidato e validações separados.

## Diagnóstico remoto preservado

A revisão de publicação 5408610d9 teve 12 checks aprovados e quatro falhas:
dependencies, tests, static-and-secrets e upgrade-restore. O Sonar dessa revisão foi
cancelado após os bloqueios, para evitar concluir uma análise que seria invalidada.
Não classificar essa execução como aprovada. Logs privados: `.tmp/NA-0223/ci-5408610d9/`.

## Correções focais

- Atualização compatível de vue-i18n e seus pacotes intlify, 11.4.14 para 11.4.22,
  e semver, 7.8.5 para 7.8.6. Overrides preservados. Avisos oficiais:
  [Vue I18n](https://github.com/advisories/GHSA-786j-gfwp-vhm5),
  [sanitização](https://github.com/advisories/GHSA-9qc3-h48f-7h96) e
  [semver](https://github.com/advisories/GHSA-rfgr-cjwv-66j6).
- Duas suítes RADIUS agora criam o diretório temporário privado antes de mkdtemp.
  No ambiente local ele já existia; um checkout limpo do CI revelou a dependência.
  Não alterar timeouts ou asserções para acomodar a falha.
- As receitas frontend e guacd usam o CDN oficial para o APK SQLite já fixado.
  Mantido o checksum original. Download oficial coincidiu e `apk verify` confirmou
  assinatura com chaves da imagem Alpine confiável. O mirror antigo retornou404 no
  diagnóstico; não atribuir o digest diferente observado no CI ao mesmo conteúdo404.
  ALSA e GLib também foram baixados e conferiram com seus checksums existentes.
- Gitleaks: usuário aprovou explicitamente as51ocorrências do parecer individual
  [gitleaks-review-20261216.md](gitleaks-review-20261216.md). Aplicadas48novas e3renovações
  com fonte/hash/linha/regra exatos;46entradas anteriores preservadas. Regras, diretórios
  examinados e thresholds permanecem iguais. Revisão independente conferiu o delta.

## Validação executada

- Auditoria npm atual: zero vulnerabilidades conhecidas.
- Frontend build, incluindo vue-tsc: PASS;60testes focais da interface RADIUS: PASS.
- As duas suítes backend passaram55testes em cópia limpa iniciada sem `.tmp`.
- Políticas existentes SQLite/guacd:50testes PASS.
- Revisão independente: aplicação Gitleaks exata, sem ampliação, e todos202hashes de
  fontes revisadas no manifesto Sonar compatíveis com o candidato.

Os resultados acima são focais e não substituem a nova rodada remota no SHA que
consolidar estas correções. O scanner completo, os testes integrais e upgrade/restore
devem passar antes do merge. A janela local de navegador/Docker está reservada ao
laboratório SFTP; a confirmação integral RADIUS ocorrerá no CI isolado.

## Limites

Sem homologação humana do login/PKI de destino e sem deploy de produção. Não houve
alteração nas regras de autenticação do produto nesta correção de integração.
Falhas e evidências anteriores permanecem preservadas em seus SHAs originais.
