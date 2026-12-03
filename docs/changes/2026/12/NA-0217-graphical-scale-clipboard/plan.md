---
change_id: NA-0217
title: Sessão gráfica (VNC/RDP) — colar com Ctrl+V e ajuste da tela ao tamanho da janela
type: fix
status: merged
created_at: 2026-12-02T18:30:00-03:00
base_branch: master
base_sha: 794eae939b94a99d9041c971f4b9511d4d19420f
branch: docs/NA-0217-20261202-deploy-record
owner: Jeferson Quintana
planner: claude-code
risk: medium
issue: null
---

# NA-0217 — Colar e ajuste de tela na sessão gráfica

## Contexto e situação anterior

Depois do NA-0210, o responsável testou VNC e RDP em produção (2026-12-02). A sessão fica em pé, mas:
- a tela fica pequena e não acompanha a janela nem a tela cheia;
- o envio do clipboard não funciona.

Logs de produção da sessão: tamanho inicial 1627x750 a 106 dpi, guacd 1.6 com `disable-display-resize` (VNC) e `resize-method=display-update` (RDP).

## Diagnóstico (laboratório com guacd 1.6 em debug)

Laboratório isolado em `.tmp/NA-0217/lab`: guacd igual ao de produção com `LOG_LEVEL=debug`; desktops x11vnc fixo (igual à fixture de produção), TigerVNC, xrdp com Xorg e xrdp→VNC (igual à fixture de produção); harness de navegador com a tela real e o WebSocket ligado ao guacd.

- Clipboard no nível do guacd funciona nos quatro servidores, nos dois sentidos, inclusive com acento (no x11vnc o texto vai em Latin-1, padrão do VNC).
- Ctrl+V no canvas manda só as teclas: o `keydown` chama `preventDefault()`, o navegador não dispara `paste` e o texto local nunca é enviado. O botão "Enviar clipboard" funciona.
- O ajuste da imagem ao espaço disponível funciona (proporção mantida), mas um servidor VNC de tamanho fixo (x11vnc, 1024x768) não muda de resolução: a imagem fica limitada pela altura, com faixas laterais.
- RDP com Xorg (xorgxrdp) redimensiona pelo `display-update` (1624x750 → 1280x720 → 1600x900). A fixture de produção (xrdp → VNC) alterna entre o tamanho pedido e 1024x768.
- VNC: o guacd 1.6 só envia `SetDesktopSize` quando o servidor descreveu a tela (ExtendedDesktopSize); x11vnc responde "resize prohibited" e, com o TigerVNC, o guacd registra "Screen data has not been initialized" e não pede o tamanho (libvncclient 0.9.15).
- Atalhos com Ctrl: o frontend mandava a letra em maiúscula (Ctrl+V como keysym `V`). Medido com `xev` no x11vnc, no RDP Xorg e no RDP→VNC: o servidor injeta Shift e o remoto recebe Ctrl+Shift+V. Com a letra minúscula chega Ctrl+V. Afeta todos os atalhos (Ctrl+C, Ctrl+A…).

## Problema e objetivo

1. Ctrl+V (e Shift+Insert; Cmd+V no macOS) no canvas deve enviar o clipboard local e só então repassar o atalho, em VNC e RDP.
2. A tela deve ocupar o espaço disponível e acompanhar janela e tela cheia sempre que o servidor aceitar; quando não aceitar, ajustar a imagem sem distorção e sem oscilação.

## Escopo

- Incluído: `GraphicalSessionView.vue` (atalho de colar), `graphical-paste-shortcut.ts` (novo, com testes), `keysymFromKeyboardEvent` em `graphical-guacd-client.ts` (letra minúscula com Ctrl/Cmd) e testes.
- Excluído: troca de versão do guacd, mudanças no gateway/autenticação, RemoteApp, arquivos/drive, áudio.

## Critérios de aceitação

- [x] Ctrl+V no canvas entrega o texto local ao servidor remoto antes do atalho (VNC x11vnc, TigerVNC, RDP Xorg, RDP→VNC).
- [x] Botão "Enviar clipboard" e cópia remoto → navegador continuam funcionando.
- [x] RDP com servidor que aceita redimensionar acompanha janela e tela cheia (sem mudança; medido no laboratório).
- [x] Servidor de tamanho fixo: imagem ajustada sem distorção (sem mudança). A oscilação vista é da fixture xrdp → x11vnc, não do frontend (o frontend mandou só 4 tamanhos).
- [x] Sem regressão nos testes do frontend.

## Estratégia técnica

Ver diagnóstico. Correção no frontend, validada no laboratório com o harness de navegador.

## Riscos e mitigações

| Risk | Impact | Mitigation | Stop criterion |
|---|---|---|---|
| Atalho de colar duplicado ou perdido | Texto colado duas vezes ou nada | Registrar teclas engolidas; fallback por `navigator.clipboard.readText()` | Harness mostra duplicação |
| Corrida RDP entre anúncio do clipboard e Ctrl+V | Cola conteúdo antigo | Atraso curto antes de repetir o atalho, medido no laboratório | Falha no RDP Xorg |
| Mudança de tamanho em excesso | Oscilação/reconexão | Debounce e não reenviar tamanho recusado | Oscilação no harness |

## Matriz de testes e evidências

| Criterion/risk | Test/harness | Environment | Evidence | Required |
|---|---|---|---|---|
| Colar, ajuste, tela cheia | `.tmp/NA-0217/lab/browser-lab.cjs` | WSL, guacd 1.6 debug | JSON + capturas | yes |
| Protocolo guacd | `.tmp/NA-0217/lab/probe.cjs` | WSL | JSON + logs guacd | yes |
| Unitários | Vitest frontend | WSL | resumo | yes |
| Sonar | `validate:sonar` | local | Ran: diff 84,9%, gate OK; bloqueio local `REVIEW_SOURCE_CHANGED` | yes |

## Baseline

- Base SHA: `794eae939b94a99d9041c971f4b9511d4d19420f`.
- Laboratório antes da correção: Ctrl+V não entrega (x11vnc); botão entrega; remoto → navegador entrega; ajuste preenche a altura com 1024x768 fixo.

## Rollback ou recuperação

Reverter o PR; sem banco, configuração ou gateway afetados.

## Mudanças de escopo e decisões

- 2026-12-02: o responsável pediu para resolver VNC e RDP e validar com logs e estudo do guacd.
- Correção necessária incluída: keysym minúsculo com Ctrl/Cmd (sem ela o Ctrl+V chegaria como Ctrl+Shift+V mesmo com o clipboard enviado).
- Tamanho da tela: o frontend já envia o tamanho e ajusta a imagem sem distorção (medido: RDP Xorg acompanha janela e tela cheia). Não há mudança de código para isso. Limitações registradas: VNC depende de o par guacd/servidor suportar redimensionamento (não ocorre com x11vnc nem TigerVNC no guacd 1.6.0 atual); a fixture de teste da VPS (xrdp → x11vnc) oscila entre o tamanho pedido e 1024x768 por limitação dela, não do NodeAccess. Proposta: trocar a fixture de teste por uma com Xorg (sob decisão do responsável) e investigar o redimensionamento VNC em outra frente.
- A implementação entrou pelo PR #106 (branch `fix/NA-0217-20261202-graphical-scale-clipboard`, merge `cd7754b6`); o campo `branch` aponta para a branch do registro porque a governança exige a branch atual.
- 2026-12-02: o responsável aprovou merge e deploy do frontend e a troca da fixture de teste da VPS pela do laboratório.
- Cmd+V no macOS: o texto é enviado, mas o atalho repetido mantém a tecla Cmd que já foi repassada (no Windows remoto vira Win+V). Fica como limitação conhecida.

## Aprovação

- Decisão: `GO`.
- Aprovado por: Jeferson Quintana ("pode tentar resolver, tanto para VNC quanto para RDP").
- Aprovado em: 2026-12-02.
