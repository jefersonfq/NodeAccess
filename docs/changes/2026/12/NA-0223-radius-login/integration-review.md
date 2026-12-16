# NA-0223 — Revisão independente do incremento de integração

Data: 2026-12-14T18:48:49-03:00. Parecer: **PASS_WITH_WARNINGS**, limitado ao piloto local.
Base 888474f73ca0e9010fd7697834d71caef47f6ff9; branch
feature/NA-0223-20261214-radius-login; código LOCAL_WIP no worktree isolado.
Não aprova produção, homologação, publicação ou Sonar.

## Inspeção e achados resolvidos
Cliente/validador, configuração, provider, AuthService/MFA/refresh, política, wiring,
testes novos e [operação do piloto](pilot-operations.md) inspecionados. Nenhuma fonte
editada pelo revisor; nenhum Docker, suíte ou Sonar repetido. Somente este parecer.

1. Token MFA RADIUS agora captura sessionVersion; resolver MFA compara versão atual
   e issueTokens a revalida após TOTP/OTP antes de emitir tokens. Os três caminhos
   MFA encaminham expectedSessionVersion. Testes cobrem revogação após Accept e
   durante emissão. Achado anterior resolvido.
2. NUL em username/password recusado antes de encode; testes correspondentes.
   Limites em bytes, sem truncar/normalizar senha. Achado anterior resolvido.
3. Referência inadvertida a expectedSessionVersion em logoutAll removida. A falha
   anterior de regressão não é reclassificada; principal informa nova rodada236/236PASS.

## Pontos conferidos
- radius1.1.4 usado somente para encode; sem decode/verify_response da biblioteca.
  ResponseAuth MD5 e MessageAuth HMAC-MD5 usam Request-Authenticator corretamente;
  comparação binária constante, comprimento exato, TLV limitado, MA único comprimento18,
  ID/código esperado e recusa Proxy-State no perfil direto.
- UDP conectado ao endereço literal, uma tentativa, deadline e primeira resposta
  inválida fail-closed. Quotas por processo/tenant liberadas em finally.
- Arquivo bounded/regular/O_NOFOLLOW, owner root/euid, permissões e fstat antes/depois;
  erro não inclui segredo/configuração. Arquivo inválido impede startup.
- Conta cadastrada, estado/tenant/versão relidos após rede; Trials recusados.
  Apenas Reject autenticado conta senha errada; timeout/erro/Challenge não bloqueiam
  contas por indisponibilidade. Radius-only sem fallback local/LDAP.
- Break-glass validado local, SSO obrigatório preservado. Accept inicia apenas MFA;
  método radius segue no refresh/registro. Política reavaliada após rede, antes
  das ações MFA, na emissão e refresh. Vault mantém recusa explícita.

## Evidência conferida
Relatório privado .tmp/radius-login/0038201ad6d480e3.json relativo ao worktree,
2026-12-14T21:47:02.533Z–21:47:21.900Z: seis casos de protocolo PASS e seis
verificações de aplicação; isolamento e cleanup true. **Seis hashes de fontes
coincidem com o candidato atual** no momento da revisão.

Escopo real: FreeRADIUS + cliente UDP/provedor/política/TOTP + rotas HTTP por Fastify
inject; persistência, rate limit e identidade sintéticos. Demonstra MFA antes de
emissão, Reject sem fallback, seleção tenant, segredo incorreto e desativação
impedindo MFA/refresh. Não é ensaio com MySQL/Redis reais, navegador ou produção.

Principal informa regressões finais236/236PASS em17arquivos, lint/typecheck backend,
6testes do harness e diffcheckPASS. Este revisor não repetiu esses comandos; conferiu
fontes/testes e o relatório real com hashes. Fonte anterior de live falhou em uma
assertiva e outro candidato passou; usar exclusivamente run0038201ad6d480e3 para o
candidato atual, preservando histórico no diário principal.

## Limitações e pendências
Perfil PAP/UDP privado; sem RadSec, NPS, HA, Challenge interativo, JIT, grupos ou
Vault. Configuração estática exige restart; troca de servidor/segredo exige revogação
explícita quando necessária, não implica logout automático. Access tokens seguem
regras existentes. Override localLoginEnabled, break-glass e versões de revogação
estão documentados em pilot-operations.md. Quota64/8 é por processo, não cluster.

Próxima validação: ambiente descartável com persistência real e homologação de UX;
Sonar permanece adiado ao fechamento da versão. Resultado é revisão limitada do
candidato local, sem autorização de publicação.

Referências consultadas: [RFC2865 seção3](https://www.rfc-editor.org/rfc/rfc2865.html#section-3)
e [RFC2869 seção5.14](https://www.rfc-editor.org/rfc/rfc2869.html#section-5.14).
