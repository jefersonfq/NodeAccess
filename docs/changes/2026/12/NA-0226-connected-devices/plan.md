---
change_id: NA-0226
title: Dispositivos conectados no perfil, relatório para admin/superadmin e aviso de dispositivo novo
type: security
status: tests-passed
created_at: 2026-12-20T10:15:00-03:00
base_branch: master
base_sha: fc86acad2bd53b14e87c86d16e85394525693909
branch: feature/NA-0226-20261220-connected-devices
owner: Jeferson Quintana
planner: Claude Code
risk: high
issue: null
---

# NA-0226 — Dispositivos conectados

## Contexto e situação anterior

- A NA-0187 grava cada sessão de login no Redis (`login-session:<jti>`), com IP, navegador, método, início e último uso. Só o admin do tenant vê e desconecta essas sessões (Usuários → Sessões de login).
- O perfil só tem **Sair de todos** (`sessionVersion`), que derruba também a sessão de quem clicou.
- O Redis só guarda as sessões vivas. `auth_logs` guarda IP e navegador de cada login, mas não diz se é o mesmo dispositivo. Não existe histórico de dispositivos, relatório nem aviso de dispositivo novo.
- Tokens vão no corpo da resposta e ficam no `localStorage`. O backend não usa cookies (não há `@fastify/cookie`).
- `TenantAuthPolicy` já guarda parâmetros do tenant (por exemplo, `refreshTokenDays`), editados em `TenantAuthPolicyCard.vue`. O envio de e-mail existe (`email.service.ts`).

## Problema e objetivo

O usuário vê e controla os próprios dispositivos. Admin e superadmin têm um relatório de dispositivos com histórico. O usuário é avisado quando houver login em um dispositivo novo.

Decisões do usuário (2026-12-20):
1. Superadmin vê só números agregados; o detalhe vem pela impersonação já existente, que é auditada.
2. Retenção padrão de 90 dias, parametrizada por tenant.
3. O aviso de dispositivo novo entra nesta frente.

## Escopo

### Fase A — "Meus dispositivos" no Perfil

1. `GET /auth/me/login-sessions`: sessões vivas do próprio usuário, no formato da NA-0187 (referência opaca, marca "este dispositivo"), mais o dispositivo reconhecido (nome, primeira vez visto).
2. `DELETE /auth/me/login-sessions/:ref`: desconecta uma sessão própria. A sessão atual fica de fora (para ela, usa-se Sair).
3. `POST /auth/me/login-sessions/revoke-others`: desconecta todas as outras sessões e mantém a atual. Apaga os refresh e os registros das outras sessões; o `sessionVersion` não muda.
4. Perfil: o cartão "Sessões" vira **Dispositivos conectados**, com lista, Desconectar (com confirmação), Desconectar os outros e o Sair de todos já existente.
5. Auditoria: `LOGIN_SESSION_REVOKED_SELF` e `LOGIN_SESSIONS_REVOKED_OTHERS`, sem `jti` nem token.

### Fase B — Dispositivo reconhecido, histórico e relatórios

6. **Identificação do dispositivo:**
   - Cookie `na_device`: `HttpOnly`, `Secure` (fora do desenvolvimento), `SameSite=Strict`, `Path=/api/v1/auth`, 400 dias, valor aleatório de 32 bytes.
   - Escrito e lido sem nova dependência (cabeçalho `Set-Cookie` e leitura do cabeçalho `Cookie`).
   - O banco guarda só o hash (SHA-256 com separação de domínio; ver decisão de 2026-12-20 abaixo).
   - Sem fingerprinting.
   - Login sem cookie ou com cookie desconhecido cria um dispositivo novo e emite um cookie novo.
7. **Tabela `user_devices`:**
   - Campos: `id`, `tenantId`, `userId`, `deviceHash` (único por usuário), navegador e sistema resumidos, `label` opcional, `firstSeenAt`, `lastSeenAt`, `firstIp`, `lastIp`, `lastAuthMethod`, `loginCount`, `forgottenAt`.
   - O registro de sessão no Redis ganha o `deviceId`.
8. **Retenção:**
   - `TenantAuthPolicy.deviceRetentionDays`: padrão 90, mínimo 7, máximo 730, editável no cartão de política de autenticação.
   - Um job diário apaga dispositivos sem uso há mais tempo que a retenção e os já esquecidos.
9. **Perfil:**
   - Renomear o dispositivo.
   - **Esquecer dispositivo**: desconecta as sessões dele e, no próximo login, ele volta a ser considerado novo.
10. **Relatório do admin** (`Admin → Relatórios → Dispositivos`, `requireAdmin`, só no próprio tenant):
    - Por usuário: dispositivos ativos, novos no período, último uso, último IP e método.
    - Filtros de período, usuário, método e "só novos".
    - Exportar CSV.
    - Ações: desconectar as sessões de um dispositivo e esquecer dispositivo (as duas auditadas).
11. **Relatório do superadmin** (`requirePlatformAdmin`), por tenant, só números agregados:
    - usuários ativos com dispositivo;
    - dispositivos ativos;
    - dispositivos novos por dia no período;
    - usuários acima de N dispositivos.
    - Sem IP, navegador ou nome de usuário. Para o detalhe, usa-se a impersonação existente.

### Aviso de dispositivo novo

12. Login concluído em dispositivo novo para aquele usuário:
    - Registra o evento `NEW_DEVICE_LOGIN` em `auth_logs`.
    - Mostra um aviso no portal, no próximo carregamento de todas as outras sessões do usuário. O próprio dispositivo novo também vê um aviso informativo.
    - Envia e-mail ao usuário, quando o tenant tem e-mail configurado e o aviso está ligado. O e-mail traz navegador, sistema, IP, horário e a orientação "se não foi você, desconecte em Perfil → Dispositivos conectados e troque a senha". Não leva link de ação direta nem token.
13. O primeiro dispositivo de um usuário (sem nenhum dispositivo anterior) não gera aviso.
14. `TenantAuthPolicy.newDeviceAlertEnabled` (padrão: ligado). Falha no envio do e-mail não bloqueia o login e fica no log, sem dados pessoais.

### Extras aprovados em 2026-12-20

16. **Aplicativos conectados:** o Perfil mostra os dispositivos da extensão do navegador (componente `ExtensionDevices.vue` do Cofre, com a revogação existente), quando o cofre e a extensão estão habilitados. O relatório do admin mostra a quantidade de extensões ativas por usuário (só metadados).
17. **Encerrar terminais do dispositivo:**
    - `sessions.login_session_ref` (hash do `sid`, nulo em sessões antigas, JIT e delegadas) é gravado ao abrir terminal SSH/Telnet e acesso gráfico.
    - Desconectar uma sessão de login (pelo próprio usuário ou pelo admin), Desconectar os outros e Esquecer dispositivo publicam `login_sessions_revoked` com as referências.
    - O consumidor fecha os terminais e acessos gráficos dessas referências com o `runtimeControl.closeSession` usado pelo "Desconectar todas".

### Textos e manual

15. Textos em pt-BR e en; capítulo do manual do perfil e de relatórios, conforme `docs/manual/manifest.json`.

### Fora do escopo

- Geolocalização por IP.
- Tokens delegados (MCP, agentes) como "aplicativos conectados".
- Limite de dispositivos ou sessões simultâneas.
- Bloquear o login em dispositivo novo (aqui é só aviso).

## Critérios de aceitação

- [x] O usuário vê só as próprias sessões. A referência de outro usuário ou tenant não desconecta nada (404).
- [x] Desconectar uma sessão própria: a próxima requisição dela recebe 401 e o refresh falha; as outras continuam. A sessão atual não pode ser desconectada por essa rota.
- [x] Desconectar os outros: todas as outras recebem 401 e a atual segue válida.
- [x] O cookie `na_device` sai `HttpOnly` + `SameSite=Strict` + `Secure` (em produção). O banco guarda só o hash, e o valor nunca aparece em resposta ou log.
- [x] Segundo login no mesmo navegador: mesmo dispositivo (`loginCount` 2, sem aviso). Outro navegador ou cookie apagado: dispositivo novo, com aviso.
- [x] O primeiro dispositivo do usuário não gera aviso. Os seguintes geram evento, aviso no portal e e-mail (com o aviso ligado e e-mail configurado). Aviso desligado não gera e-mail nem aviso.
- [x] Falha de e-mail, de gravação do dispositivo ou do Redis não bloqueia o login (exceto a regra fail-closed da NA-0187).
- [x] A retenção vem do tenant (padrão 90) e o job apaga só os dispositivos vencidos. Valores fora de 7–730 são recusados.
- [x] Relatório do admin: só o próprio tenant (usuário comum 403, outro tenant 404). O CSV não leva hash nem `jti`.
- [x] Relatório do superadmin: só agregados, sem IP, navegador ou nome. Admin de tenant recebe 403.
- [x] Renomear ou esquecer dispositivo de outro usuário é negado, e esquecer desconecta as sessões do dispositivo.
- [x] Desconectar uma sessão ou esquecer dispositivo fecha os terminais e acessos gráficos abertos por ela; os terminais de outras sessões do mesmo usuário continuam.
- [x] (Revogação validada com a extensão real instalada e pareada: `site-terminal-real.mjs`) Perfil mostra as extensões do usuário (quando habilitadas) e a revogação funciona; o relatório do admin conta extensões ativas.
- [x] Migração aplica e reverte em base com dados; tokens antigos (sem `deviceId`) continuam válidos.
- [x] Testes unitários e de integração, lint, typecheck, Playwright do perfil e do relatório, manual, revisão independente de segurança PASS.
- [ ] Sonar no fechamento da versão (pendente) e homologação humana.

## Estratégia técnica

- Backend:
  - novo módulo `user-devices` (repositório, serviço, rotas, job de retenção);
  - `auth.service.issueTokens` recebe o hash do dispositivo e chama `userDevices.touch(...)`, que devolve `{deviceId, isNew}`;
  - aviso via `app-events` (portal) e `email.service` (assíncrono, sem `await` no caminho do login).
- Rotas `/auth/me/*` reaproveitam `LoginSessionRegistry` (`list`, `revoke`) filtrando por `userId` do JWT.
- Migração Prisma: tabela `user_devices` e duas colunas em `tenant_auth_policies` (implementado como tabela `tenant_device_policies`; ver decisões). O enum `AuthEventType` ganha `NEW_DEVICE_LOGIN`. Os enums de auditoria de admin ganham as ações novas.
- Portal:
  - `ProfileView` com o componente `ConnectedDevices.vue`;
  - `reports/DeviceReportView.vue`;
  - visão agregada em `platform/` (rota com `requiresPlatformAdmin`);
  - aviso no portal com o componente de notificação que já existe.
- Ordem de implementação: Fase A → B (identificação + tabela) → aviso → relatórios → manual.

## Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Mexe em login e sessão (área crítica) | Mudança aditiva; nenhuma falha nova bloqueia o login; testes cobrindo todos os métodos de login |
| Cookie não chega por causa do proxy ou de outro domínio | `Path=/api/v1/auth`, mesma origem; sem cookie = dispositivo novo (degrada para mais avisos, não para menos segurança) |
| Cookie copiado junto com o refresh token (XSS) | `HttpOnly` impede a leitura via script; o cookie só reconhece o dispositivo, não é credencial |
| Excesso de avisos (navegador limpando cookies) | Primeiro dispositivo sem aviso; aviso desligável por tenant |
| Dados pessoais (IP, navegador) | Retenção por tenant, superadmin só com agregados, CSV só para o admin do tenant, sem fingerprinting |
| E-mail com link de phishing parecido | E-mail sem link de ação; só orientação para o portal |

## Matriz de testes e evidências

- Vitest backend:
  - serviço `user-devices` (touch, novo/existente, retenção, esquecer);
  - rotas `/auth/me/login-sessions` (isolamento, sessão atual, desconectar outros);
  - relatórios (403/404, agregados sem dados pessoais);
  - leitura e escrita do cookie;
  - aviso (primeiro dispositivo, desligado, falha no e-mail).
- Integração com MySQL e Redis: migração, login real por senha emitindo o cookie e reconhecendo o dispositivo no segundo login.
- Vitest frontend: `ConnectedDevices`, `DeviceReportView`, cartão de política (retenção e aviso).
- Playwright: perfil (listar, desconectar outro, renomear) e relatório (filtro, CSV).
- `typecheck`, `lint:changed`, manual.
- Gateway WebSocket alterado (gravação da referência e fechamento por sessão): `test:terminal-experience:web` e, com host descartável, `test:terminal-pty:real`.
- Sonar: adiado para o fechamento da versão (pendente).

## Baseline

A registrar antes da primeira alteração de código: testes de `auth/`, `users/` (login sessions), `ProfileView`, `TenantAuthPolicyCard`.

## Rollback ou recuperação

- Reverter o commit da frente.
- A migração é aditiva (tabela nova e colunas com padrão). O down remove a tabela e as colunas, perdendo só o histórico de dispositivos.
- Cookies que já existem passam a ser ignorados.

## Mudanças de escopo e decisões

- 2026-12-20: o usuário aprovou a proposta completa (Fases A e B e aviso de dispositivo novo), com superadmin só agregado, retenção de 90 dias parametrizada por tenant e aviso nesta frente.
- 2026-12-20: o usuário incluiu os extras "aplicativos conectados" e "encerrar terminais do dispositivo" (itens 16 e 17).
- Decisão técnica: cookie `HttpOnly` gravado sem nova dependência, em vez de um identificador no `localStorage` (que um script injetado poderia ler).

- 2026-12-20 (implementação): a política ficou na tabela própria `tenant_device_policies` (retenção e aviso), e não em colunas de `tenant_auth_policies`; "esquecer" apaga a linha do dispositivo em vez de marcar `forgottenAt`.
- 2026-12-20 (revisão de segurança, PASS): o hash do cookie fica em SHA-256 sem segredo do servidor. O valor tem 256 bits aleatórios, então o segredo não acrescenta proteção prática, e um HMAC com `JWT_SECRET` faria a troca desse segredo marcar todos os navegadores como novos (aviso em massa). Cookie apresentado e desconhecido para o usuário agora é trocado por um valor novo (não é adotado), conforme o item 6.
- Limitações registradas (revisão de segurança): desconectar uma sessão fecha terminais e acessos gráficos, mas não os túneis (port forwarding) abertos por ela (revogar tudo fecha); janela de milissegundos entre abrir um WebSocket e a revogação; `lastSeenAt` só muda no login, não no refresh; `Secure` do cookie depende de HTTPS na requisição ou de `APP_URL` em `https`.

- 2026-12-20: o usuário autorizou corrigir neste PR o alerta crítico do Vite (servidor de desenvolvimento exposto): `vite` 7.3.8 no frontend e o Vite transitivo do Vitest em 8.4.4, sem override novo.
- 2026-12-20: o usuário decidiu tratar nesta frente, antes do merge, as limitações A (túneis da sessão desconectada), B (último uso no refresh) e C (revogação de extensão com a extensão instalada).
- 2026-12-20, resolvidas:
  - A: o túnel guarda a referência da sessão de login que o criou; `closeLoginSessions` publica o evento interno `login_sessions_revoked` (nunca enviado a clientes; referências validadas) e cada réplica fecha os túneis e recusa os pendentes dessa referência. A falha na publicação não impede o fechamento dos terminais. Túneis criados sem sessão de login (por exemplo, por token de API) continuam fechando só no "revogar tudo".
  - B: no refresh, depois da verificação e da rotação, `lastSeenAt` e `lastIp` do dispositivo são atualizados no máximo uma vez por hora (`updateMany` condicional); falha só gera log.
  - Revisão de segurança do commit `8421a5799`: PASS. Baixo tratado: se a publicação no Redis falhar, a réplica que revoga fecha localmente os túneis que mantém. Baixo preexistente registrado: o access token da sessão revogada vale até expirar e pode abrir um túnel novo nessa janela (o mesmo vale para terminais); mitigação futura: conferir no `create` se a sessão de login ainda existe.
  - C: o harness real da extensão ganhou a etapa de revogar pelo Perfil (Aplicativos conectados) e conferir que a extensão deixa de oferecer hosts.

## Aprovação

- Aprovado pelo usuário em 2026-12-20 ("pode implementar fim a fim", com os dois extras).

Decisão: GO_WITH_RISKS. Validação local completa, limitações A–C resolvidas e revisão de segurança PASS; riscos residuais (janela de corrida na abertura do WebSocket, Sonar adiado e homologação humana pendente) registrados acima.
