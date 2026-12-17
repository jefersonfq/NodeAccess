# NA-0223 — revisão independente do ensaio Chromium

Data: 2026-12-14, America/Sao_Paulo. Parecer: **PASS_WITH_WARNINGS**, limitado à validação automatizada local. Estado: **LOCAL_WIP**. Base: `888474f73ca0e9010fd7697834d71caef47f6ff9`; branch `feature/NA-0223-20261214-radius-login`. Não representa homologação humana, publicação ou aprovação de produção.

## Candidato e evidência examinada

Relatório final: `.tmp/radius-fullstack/7a585b4bdf266b95.json`, relativo ao worktree. Execução de `2026-12-14T22:36:05.727Z` a `2026-12-14T22:38:12.981Z`. Escopo: Chromium, frontend compilado e API/MySQL/Redis/FreeRADIUS reais, sem mocks de respostas da aplicação.

Resultado registrado: **20 checks de aplicação/infraestrutura + 6 protocolares + 11 de navegador aprovados**, 158 migrations, `passed=true`, `cleanupVerified=true`. Chromium `156.0.8078.4`; ambas as fases registram fechamento do navegador, temporários dentro do workspace e zero requisições externas bloqueadas. O revisor não executou Docker nem repetiu o ensaio.

Comparação independente dos arquivos atuais com o relatório:

- **19/19 hashes diretos coincidem**, sem mismatch.
- **1.481 arquivos rastreados**: hash agregado confere, `81b4027d44e7a79282f71b4bf45df4f2a00f2f2ca7b663bcc8a3fe79738d7b02`.
- **218 arquivos do build frontend**: hash agregado confere, `cd4931c34342da6753ee62563b4b45597e520afc16a3b02e7115fec662f44214`.

A comparação reproduziu a ordem e os delimitadores do executor, incluindo ordenação localeCompare do build. Build vue-tsc/Vite, lint e testes de proteção do servidor foram executados pelo orquestrador e registrados separadamente; não foram reexecutados nesta revisão. O hash do build confirma bytes, não substitui o registro do comando que o produziu.

## Revisão de código e cobertura

Inspecionados `browser-server.mjs`, `browser-cases.mjs` e a extensão de `fullstack-lab.mjs`. Servidor frontend em loopback com porta dinâmica, proxy para endereço privado literal/porta fixa inspecionados do próprio laboratório, validação de Host, contenção de caminhos/realpath e fechamento em finally. API e persistência permanecem na rede interna sem portas publicadas.

Contextos efêmeros de navegador usam o fluxo real email/senha/MFA; tokens são inspecionados em memória, não injetados nem exportados. Requisições externas são abortadas, sem respostas falsas. Não há traces, HAR ou storageState exportados. Segredos e perfis temporários ficam na pasta privada do workspace; capturas mascaram inputs e seletores de identidade. O executor verifica fechamento normal do navegador; término forçado/queda do host ainda pode exigir limpeza operacional.

O ensaio comprova erro genérico em senha incorreta, MFA obrigatório, rejeição TOTP sem sessão, autenticação seguida de hosts com JWT/Redis reais e logout com remoção dos tokens/sessão. Na indisponibilidade, login comum não usa senha local como fallback; conta break-glass passa por MFA e revoga a própria sessão ao sair.

## Inspeção visual e ressalva UX

Este revisor abriu independentemente três capturas finais: `normal/normal-mfa-required.png`, `outage/outage-recovery-mfa.png` e `normal/normal-logged-out.png`, sob `.tmp/radius-browser/7a585b4bdf266b95/`. As duas primeiras exibem efetivamente a tela de verificação em dois fatores, com campo mascarado e conteúdo legível. A terceira exibe login com email mascarado e aviso **“Sua sessão expirou. Faça login novamente.”** depois do logout voluntário.

Esse aviso é um **achado UX pendente**, de feedback incorreto, apesar dos critérios de revogação aprovados: HTTP 204, armazenamento limpo e chaves Redis removidas. Possível interação com resposta 401 de requisição em segundo plano deve ser investigada; sem evidência temporal de rede, a causalidade não está confirmada. Não declarar logout sem avisos nem ausência de problemas de UX. Se o mesmo evento ocorrer durante uma sessão que deveria permanecer válida, requer investigação adicional de maior impacto.

O primeiro ensaio `8acee71ad796ef6f` passou nos checks funcionais, mas suas capturas MFA foram rejeitadas por mostrarem uma transição anterior. O executor passou a aguardar heading/controle numérico visíveis, senha oculta e fim do loading; as capturas finais acima resolvem esse defeito de evidência. Rodadas intermediárias não substituem o candidato final após definição de TMPDIR no workspace.

## Limites e próximo passo

Homologação humana, outras combinações de navegador/viewport, avaliação de produção e transporte seguro fora do laboratório permanecem pendentes. PAP/UDP não recebe aprovação de produção por este ensaio. O catálogo de segurança foi renovado somente para identidade, mediante revisão individual documentada em [security-catalog-review.md](security-catalog-review.md); não constitui atestado operacional.

Registrar e reproduzir focalmente o aviso de logout antes de corrigir o comportamento. Preservar evidências sanitizadas do candidato e conduzir homologação operacional/humana. **Sonar permanece pendente para fechamento da versão**, conforme decisão do usuário. Nenhum commit, push, merge ou fechamento está autorizado por este parecer.
