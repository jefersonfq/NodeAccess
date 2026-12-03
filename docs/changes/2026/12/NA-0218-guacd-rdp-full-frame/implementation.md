# NA-0218 — Registro da implementação

## Pedido e objetivo

Captura do responsável (2026-12-03): sessão RDP em produção "não carrega 100%". Avaliar, simular e corrigir.

## Implementação

Base `478361d82c841777833792c321b4360c121d701a`. Diagnóstico no laboratório do NA-0217 (guacd em debug/trace, gravação do fluxo guacd, entrada de segundo usuário, comparação com imagens oficiais 1.5.5, 1.6.0 e `latest`, e build do `main` com FreeRDP 3.33). Duas hipóteses descartadas por teste: região inválida por operação do FreeRDP e marcar a tela inteira após resize. Correção em `display-flush.c` (`docker/guacd/na0218-last-frame.patch`). BusyBox 1.37.0-r32 fixado no runtime. OpenSSL fixado em 3.5.10-r0 (build e runtime): o `upgrade-restore` do PR #108 mostrou que o build limpo falhava porque o Alpine retirou `openssl-dev=3.5.9-r1`; o build local só passava por cache.

## Validação

Ran (laboratório local em `.tmp/NA-0217/lab` e `.tmp/NA-0218`, fora do Git; evidência manual, não reproduzível pelo repositório):

- Gravação guacd RDP Xorg: antes só 4 blocos 64x64 e faixas pretas; depois 6 preenchimentos brancos adicionais (janela completa).
- Navegador com a tela real (harness do NA-0217): RDP completo ao conectar e em tela cheia; VNC, Ctrl+V, botão e remoto → navegador PASS.
- Build sem cache da imagem final `sha256:84496ca1a76651cfb780783f73b349ab7c550f9059cc91310906f3dd7c166c8f` (libssl3/libcrypto3 3.5.10-r0, BusyBox r32, FreeRDP 3.33.1-r0). Smoke real do NA-0209: RDP TLS, VNC e SSH PASS, sem asserção; gravação RDP com a janela completa.
- `security:images nodeaccess-guacd:1.6.0-1`: PASS (Highs restantes são as triagens vigentes: sqlite CLI, cups, libssh2).
- `guacd-image-policy.test.mjs` e `image-policy.test.mjs`: 9/9.

- Validação independente em `73ab8d177`: PASS_WITH_WARNINGS. Avisos: o patch não força um quadro (reenvio na próxima atividade), agora documentado no README e no plano; afirmações de laboratório registradas como evidência manual.

- CI do PR #108 em `b2e1d958`: todos os checks PASS, inclusive `upgrade-restore` (falhava desde o NA-0213 pelo OpenSSL). Merge `859855fd0ece08366e333dd0635cea1adde0ce77`.
- Deploy em 2026-12-03 (operação `/opt/nodeaccess/maintenance/NA-0218-deploy-202612030909`): `nodeaccess-guacd:1.6.0-1` `sha256:84496ca1a76651cfb780783f73b349ab7c550f9059cc91310906f3dd7c166c8f`. Preflight e backup (dump 2,9 MB) PASS; o `apply` recriou só o `guacd`, mas parou no limite de 120 s de saúde: o healthcheck de produção roda a cada 5 min, então o contêiner ficou `starting` (guacd já escutando na 4822). Concluído com `finish.py` sem recriar nada: guacd saudável, 0 reinícios, imagens e início de api, ssh-gateway, frontend, mysql e redis inalterados, descritor ativo atualizado. `/health/ready` ok; guacd alcança a fixture (3389/5900); sem asserção no log. Imagem anterior `cc59cc0d…` mantida (sem tag) para rollback.

Skipped: Sonar (sem código de aplicação).

## Recuperação

Recriar o `guacd` com a imagem anterior e reverter o PR.

## Pendências

- Homologação do responsável: RDP de teste com a janela completa ao conectar e após tela cheia; VNC sem regressão.
- Script de deploy: considerar o intervalo de 5 min do healthcheck do guacd (ou um start period) em operações futuras.
- Outras imagens também têm BusyBox r31 (CVE-2026-140044); tratar em frente própria.
- Sem homologação em Windows real.

## Diário de interações

### 2026-12-03T07:40:00-03:00 — Diagnóstico e correção

Captura avaliada, causa isolada no guacd com FreeRDP 3, patch validado no laboratório e na imagem final.

### 2026-12-03T09:20:00-03:00 — Merge e deploy

Responsável aprovou merge e deploy. PR #108 mergeado e guacd publicado; apply concluído após a primeira verificação de saúde.
