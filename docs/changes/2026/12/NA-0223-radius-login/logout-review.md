# NA-0223 / UX-01 — revisão independente do logout

Data: 2026-12-15, America/Sao_Paulo. Parecer: **PASS_WITH_WARNINGS** para a correção delimitada e validada localmente. Estado **LOCAL_WIP**, base `888474f73ca0e9010fd7697834d71caef47f6ff9`, branch `feature/NA-0223-20261214-radius-login`. Não autoriza publicação ou fechamento de versão.

## Problema, correção e escopo

Uma resposta 401 recebida depois de concluído o logout, quando access e refresh já estavam ausentes, acionava uma tentativa de refresh e o aviso de sessão expirada. O diff de produção examinado contém somente sete linhas adicionadas em `apps/frontend/src/services/api.ts`: ao entrar no interceptor de erro, um 401 com ambos os tokens ausentes rejeita o erro original sem novo refresh ou tratamento global de expiração.

O guard fica antes do ramo especial de refresh 401. Não foi colocado no handler global: uma falha definitiva de refresh pode limpar tokens antes do tratamento legítimo de expiração. Sessões com apenas access ou apenas refresh continuam seguindo o fluxo anterior. Não há alteração de store, backend, terminal ou procedimentos de manual.

Revisados independentemente o diff, os dez casos de `api-logout-race.test.ts` e o worker Chromium. Os testes utilizam interceptor, store Pinia e handler reais, com transporte/serviços auxiliares controlados. Cobrem respostas tardias comuns e de refresh, logout best-effort com erro, expiração legítima, refresh válido, access isolado, refresh isolado e falhas transitórias HTTP503/rede.

Execuções informadas pelo implementador: baseline inicial **3 FAIL / 2 PASS**; candidato final **10 testes focais PASS**. A rodada adjacente anterior teve **62 PASS**, composta por sete casos focais daquela revisão e 55 adjacentes. Esses números não representam uma execução única de 65 testes. Lint e build frontend vue-tsc/Vite passaram conforme evidências da frente; este revisor não repetiu essas execuções.

## Ensaio real examinado

Relatório `.tmp/radius-fullstack/218b5399e899e340.json`, relativo ao worktree, de `2026-12-15T14:08:07.340Z` a `2026-12-15T14:10:14.271Z`: **20 checks de aplicação/infraestrutura + 6 protocolares + 13 browser aprovados**, `passed=true`, `cleanupVerified=true`.

Nas fases normal e recuperação, o worker retém uma requisição real GET `/api/v1/settings/manual` antes de alcançar o backend; somente a libera após logout HTTP204, armazenamento local limpo e remoção das chaves Redis. A resposta real é 401; seu processamento finaliza sem evento de sessão expirada nem toast correspondente. Não há resposta fabricada, token injetado ou alteração do código do produto para criar esse cenário.

Ambas as fases registram Chromium `156.0.8078.4` fechado, temporários no workspace e zero requisições externas bloqueadas. Foram abertas independentemente as capturas finais `normal/normal-logged-out.png` e `outage/outage-recovery-logged-out.png` em `.tmp/radius-browser/218b5399e899e340/`: exibem retorno ao login com campo mascarado e sem aviso de sessão expirada. O achado visual do ensaio anterior é resolvido para este cenário delimitado. Este revisor não executou Docker.

## Correspondência independente do candidato

- **19/19 hashes diretos conferem**, sem divergência.
- **1.481 entradas rastreadas** conferem: `92006ffb0fea163a1076ce00fbd2e982d0fdc2b756394ab90f29bac0ab4a6c55`.
- **218 arquivos de build** conferem: `84de094d434a86b84e1d7f1507a0702e6b9058bec2155fbafcd5a37fbb1e5d0e`.
- Hash individual de `api.ts`: `ccf5435488a2bfec5d24b3ebdc265583555fe488b32a44866f46e375aa0b8e68`.
- Hash separado do teste novo, ainda não rastreado: `de11a2d34bea011430750484ad4f8c7ad5d2b40af2205d368d059746887d1f4a`.

Recalculados os hashes a partir dos arquivos atuais, reproduzindo delimitadores e ordenação do executor. O hash agregado rastreado não deve ser apresentado como cobertura automática do teste novo; seu hash está registrado separadamente acima.

## Ressalvas e próximos gates

O guard não resolve nem valida todos os cenários de concorrência: refresh já iniciado antes do logout e resposta antiga depois de um novo login permanecem fora desta correção. Logout best-effort com falha de servidor limpa estado local, mas não prova revogação remota bem-sucedida; essa semântica não foi ampliada. A retenção da requisição browser preserva seus headers, embora o worker não registre uma asserção específica de presença do Authorization; a regressão unitária complementa a evidência da chegada tardia.

Homologação humana, outros navegadores/ambientes e adequação do piloto RADIUS à produção continuam pendentes. **Sonar permanece pendente para fechamento da versão**, conforme autorização do usuário. A validação local permite prosseguir à homologação; não representa commit, merge, publicação ou encerramento da frente.
