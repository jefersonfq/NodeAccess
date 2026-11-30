# NA-0209 — Registro da implementação

## Pedido e objetivo

Após o merge do #95, o check `upgrade-restore` revelou que o guacd não constrói mais por rotação de pacotes do Alpine. Usuário aprovou abrir esta frente em 2026-11-30.

## Implementação

Base `29b930462`. `docker/guacd.Dockerfile`: GLib edge 2.90.2-r0 (novo SHA256) e FreeRDP 3.33.1-r0 em build e runtime. `docker/guacd/README.md`: proveniência. Prova de protocolos em `.tmp/NA-0209/guacd-protocol-smoke.cjs` (fora do Git, como a prova NA-0174).

## Validação

Ran: download do GLib 2.90.2 em dl-cdn, dl-4 e dl-2 com SHA256 idêntico; ALSA e SQLite fixados continuam publicados. Build local do zero PASS (glib-2.90.2-r0, freerdp-libs-3.33.1-r0, guacd 1.6.0). Prova real `.tmp/NA-0209/guacd-protocol-smoke.cjs`: RDP TLS ready com 8 PNG válidos, VNC 7, SSH 1; guacd sem queda/asserção; cleanup completo. `security:images` guacd PASS (High 13, Medium 24, Low 3; antes 13/25/3). Políticas de imagem 345 PASS.

## Recuperação

Reverter o commit; produção não muda.

## Pendências

Homologação RDP com servidor Windows/NLA (fora do alcance da fixture Linux).

## Diário de interações

### 2026-11-30T10:20:00-03:00 — Abertura

Branch a partir do `master` `29b930462`; pins atualizados; build e prova real em andamento.

### 2026-11-30T11:10:00-03:00 — Candidato validado localmente e alvo de teste na VPS

Candidato aprovado nas provas acima. A pedido do usuário, fixture RDP/VNC descartável na VPS (container `na0209-test-desktop`, rede interna `nodeaccess-v2_default`, sem porta publicada, senha aleatória, sem reinício) para testar o guacd atual de produção pelo portal; nada instalado no sistema. Remoção após o teste do usuário.
