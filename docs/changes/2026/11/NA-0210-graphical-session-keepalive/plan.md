---
change_id: NA-0210
title: Sessão gráfica estável (keep-alive guacd), usuário RDP no cadastro e mensagens claras
type: fix
status: in-development
created_at: 2026-11-30T11:50:00-03:00
base_branch: master
base_sha: 903beac0200ba36606aeea8ba5300128c0cc3555
branch: fix/NA-0210-20261130-graphical-session-keepalive
owner: Jeferson Quintana
planner: claude-code
risk: medium
issue: null
---

# NA-0210 — Sessão gráfica estável e cadastro RDP completo

## Contexto e situação anterior

Teste do usuário em produção (2026-11-30) contra um alvo RDP/VNC descartável na VPS: VNC pintou e recebeu teclado, mas as sessões caíram após 30–50 s com "O servidor remoto recusou a sessão gráfica: Aborted. See logs." O RDP não abriu. Logs: guacd `User is not responding` (status 776, CLIENT_TIMEOUT); gateway com host RDP sem usuário (`hasUsername:false`).

## Problema e objetivo

1. O cliente do portal não envia `nop` de keep-alive; com tela estática não há `sync` para responder e o guacd derruba o usuário após ~15 s sem instruções. Reproduzido localmente com a imagem guacd de produção (60 s parado: abort 776; com `nop` a cada 5 s: estável).
2. O cadastro de host esconde o usuário para RDP, e frontend e backend gravam `sshUser` vazio para protocolos gráficos, embora o gateway leia `host.sshUser` como usuário RDP.
3. Mensagens de erro expõem o texto cru do guacd ("Aborted. See logs.").
4. O aviso "Ctrl + Alt + Shift libera o teclado remoto" fica permanentemente sobre a tela remota.
5. Texto do cadastro afirma que a sessão gráfica no navegador ainda não está disponível.

## Escopo

- `graphical-guacd-client.ts`: `nop`, keep-alive de 5 s e mapa de códigos de status para mensagens.
- `GraphicalSessionView.vue`: keep-alive ligado ao conectar e desligado em todos os encerramentos; mensagens por código; aviso de teclado visível por 6 s e depois só para tecnologia assistiva.
- `HostsView.vue` + `host.service.ts`: campo opcional **Usuário RDP**; RDP preserva usuário explícito ou o já gravado; não herda usuário de outro protocolo; VNC continua sem usuário.
- Locales PT/EN e capítulo Hosts do manual.

Fora do escopo: colar com botão direito (funcionalidade nova, backlog), mudanças no gateway/backend de sessão, publicação na VPS.

## Critérios de aceitação

- [ ] Keep-alive enviado a cada 5 s enquanto conectado e parado em desconexão/erro/desmontagem (teste unitário).
- [ ] Prova de protocolo: sessão parada ≥ 60 s não cai com keep-alive; cai sem ele (regressão demonstrada).
- [ ] Host RDP salva, edita e mantém usuário; troca SSH→RDP não herda usuário; VNC sem usuário (testes de serviço).
- [ ] Mensagens claras para 776/769/771/514/515/519/520/522; demais códigos mantêm a mensagem anterior.
- [ ] Typecheck, lint, testes dos módulos e `validate:sonar` PASS; manual revisado.
- [ ] Reteste do usuário em produção após publicação.

## Estratégia técnica

Lógica nova em funções puras testáveis; a view só orquestra. O gateway já repassa todas as mensagens do cliente ao guacd, inclusive `nop` (verificado em `graphical.gateway.ts`).

## Riscos e mitigações

Fluxo de WebSocket gráfico: o keep-alive só usa `sendGuacd` existente e para em todos os caminhos de encerramento. Mudança de usuário RDP é aditiva; regra explícita impede herdar `root` de SSH.

## Matriz de testes e evidências

Vitest (serviço do cliente guacd, `host.service`, módulos hosts/graphical/services), typecheck, `lint:changed`, `test:manual`, prova de protocolo em `.tmp/NA-0209/guacd-long*-smoke.cjs`, `validate:sonar`. `test:terminal-experience:web`/`test:terminal-pty:real` não se aplicam: nada muda no terminal SSH nem no seu transporte.

## Baseline

`master` `903beac02`: `graphical-guacd-client.test.ts` 22 PASS; sessão VNC parada 60 s aborta com 776 (imagem guacd de produção).

## Rollback ou recuperação

Reverter o PR; nenhum dado migrado. Usuários RDP gravados permanecem no campo `sshUser` existente.

## Mudanças de escopo e decisões

Nenhuma.

## Aprovação

- Decisão: `GO`
- Usuário aprovou a frente em 2026-11-30 ("pode abrir a frente de correção da sessão gráfica sim").
