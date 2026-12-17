# NA-0223 — Revisão independente do laboratório

Data: 2026-12-14T21:29:49.976Z. Resultado: **PASS_WITH_WARNINGS**, restrito ao laboratório de protocolo; não aprova integração de login nem entrega da frente.

Base: 888474f73ca0e9010fd7697834d71caef47f6ff9. Execução revisada: ebad86764e2494da, 2026-12-14T21:27:39.568Z–21:27:56.243Z. Fontes lab.mjs e lab.test.mjs conferidas por SHA-256 contra o relatório, ambas idênticas. Sem nova execução Docker ou Sonar por este revisor.

## Evidência conferida

Relatório privado no worktree: .tmp/radius-lab/ebad86764e2494da.json. FreeRADIUS 3.2.11, imagem oficial fixada por digest. Seis expectativas correspondem aos resultados: Accept para senha válida; Reject para senha incorreta e usuário inexistente; ausência de resposta para segredo incorreto, ausência de Message-Authenticator e porta indisponível. Isolamento e limpeza verificados pelo executor: true.

Código usa rede interna sem portas publicadas, recursos nomeados/rotulados por execução, segredos sintéticos em arquivos host privados, cópia de configuração em tmpfs com proprietário freerad e modo 0600, sem segredo em argumentos. Logs Docker desabilitados e relatório restrito a campos conhecidos.

## Achados anteriores e correções

Preflight foi movido para o try; cleanup trata cada recurso independentemente; tentativa de criação da rede é registrada antes do comando. Isso resolve os três achados da revisão anterior. Testes de falha foram inspecionados; resultado 6/6 unitários informado pelo executor principal, não reexecutado por este revisor.

Timeout do cliente passou de 1 para 3 segundos; os resultados esperados Reject e no_reply permanecem distintos. A ausência de atributo no texto não basta no radclient atual: o caso negativo agora usa Message-Authenticator !* 0x00, suprimindo explicitamente a inserção automática. Comportamento confirmado na [fonte oficial release_3_2_11, radclient.c](https://raw.githubusercontent.com/FreeRADIUS/freeradius-server/release_3_2_11/src/main/radclient.c), bloco 1003–1027. Não houve relaxamento da expectativa do caso negativo.

## Limites

Não valida AuthService, tenant, MFA, sessão HTTP, UI ou provedor RADIUS de produção. nodeAccessLoginIntegrated=false está correto. Testes de resposta adulterada, Access-Challenge e recuperação administrativa da integração continuam planejados. Cancelamento pode aguardar operação Docker síncrona limitada por timeout; não garante interrupção imediata ou cleanup sob SIGKILL. Uma execução de laboratório não certifica capacidade, compatibilidade externa ou homologação. Sonar permanece adiado ao fechamento da versão.
