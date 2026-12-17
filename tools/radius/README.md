# Laboratório RADIUS — NA-0223

Ensaio de protocolo FreeRADIUS descartável. **Não habilita login RADIUS no NodeAccess.**
Requer Docker local e Node; nenhuma dependência npm adicional. O harness usa
explicitamente `unix:///var/run/docker.sock`, sem consultar contextos remotos.

Na raiz deste checkout, sob usuário com acesso ao Docker:

```sh
docker pull freeradius/freeradius-server@sha256:41846934e7c38c17ac43be6a9e66413849a63d76d6457c1683822063f8392219
node --test tools/radius/lab.test.mjs
NODEACCESS_RADIUS_LAB=true node tools/radius/lab.mjs
```

O pull é explícito; o harness exige imagem local. Versão do binário conferida: 3.2.11.
O relatório sanitizado fica em `.tmp/radius-lab/<runId>.json`, com cópia do último em
`report.json`. Execuções falhas permanecem identificadas por runId. Inclui SHA base,
hashes de fontes, versão, expectativas/observações e resultado da limpeza.

Casos: credenciais válidas, senha incorreta, usuário inexistente, segredo compartilhado
incorreto, ausência de Message-Authenticator e porta UDP sem resposta. Somente o
primeiro deve produzir Access-Accept. Os dois seguintes devem produzir Access-Reject;
os restantes devem terminar sem resposta autenticada, dentro do prazo do cliente.

`radclient -b` verifica Message-Authenticator nas respostas. FreeRADIUS exige esse
atributo nas requisições. O negativo usa `Message-Authenticator !* 0x00`, pois omitir
a linha não basta: radclient 3.2.11 adiciona o atributo automaticamente. Timeout do
cliente: 3 segundos, uma tentativa; evita empate com o atraso padrão de rejeição.

Rede própria `--internal`, nenhuma porta publicada, logs Docker desativados. Credenciais
aleatórias enviadas por stdin/arquivos 0600 sob diretório privado. O servidor lê cópias
0600 pertencentes a freerad em tmpfs. Nenhum segredo é exibido ou versionado.

Cleanup verifica labels próprias antes de remover contêineres/rede e apaga arquivos
privados. Falha de limpeza reprova o ensaio. SIGINT/SIGTERM são tratados, mas operações
Docker síncronas podem atrasar o tratamento até seu timeout. SIGKILL, queda do daemon
ou máquina não garantem cleanup; confira os recursos pelo label `nodeaccess.radius-lab`
e pelo runId do relatório antes de remover somente os pertencentes à sua execução.

Este teste não prova integração HTTP, MFA, isolamento multi-tenant, RadSec, HA,
compatibilidade com NPS ou prontidão de produção. Não reutilizar radclient como
provedor de autenticação da aplicação. Sonar permanece pendente para fechamento de versão.

Referências oficiais: [imagem](https://hub.docker.com/r/freeradius/freeradius-server/),
[segurança](https://www.freeradius.org/security/),
[radclient 3.2.11](https://github.com/FreeRADIUS/freeradius-server/blob/release_3_2_11/src/main/radclient.c).

## Integração com persistência real

`NODEACCESS_RADIUS_FULLSTACK_LAB=true node tools/radius/fullstack-lab.mjs` executa
um ensaio separado com a entrada real `server.ts`, FreeRADIUS, MySQL e Redis.
Requer dependências instaladas, Prisma gerado e shared compilado neste checkout.
As três imagens adicionais são fixadas no harness; o runtime local por image ID
é pré-requisito específico deste ambiente, não uma distribuição portátil do produto.
O código executado e suas dependências são montados deste candidato, somente leitura.
O engine Prisma do runtime deve corresponder à versão6.19.3 do cliente.

O runner aplica migrations numa base nova, gera usuários sintéticos e exige MFA
antes de conferir tokens e persistência. Exercita Reject, bloqueio, tenant/usuário
inelegível, trial, revogação, rate limit real, indisponibilidade e recuperação local.
Refresh segue o contrato atual: renova accessToken, sem rotação de refreshToken.
O worker é interno ao runner; não apontar seu arquivo de configuração para ambientes existentes.

Todos os serviços compartilham uma rede Docker internal, sem portas publicadas.
O processo de testes no host acessa somente IPs privados obtidos da inspeção dos
contêineres próprios. Docker28 não disponibiliza publicação loopback em rede internal.
Nenhum `.env` existente é montado; ambiente e dotenv vazio são explícitos.
Logs da API ficam no Docker apenas durante a execução e são removidos com o contêiner;
o relatório expõe somente códigos de erro e nomes fixos dos casos, nunca tokens/senhas.
Demais serviços não mantêm logs Docker. Credenciais temporárias0600 são removidas.

Evidência sanitizada: `.tmp/radius-fullstack/<runId>.json`, com hashes, casos, migrations
e cleanup. Recursos adicionais recebem `nodeaccess.radius-fullstack=<runId>`;
o relatório registra também o runId do FreeRADIUS. Cleanup remove apenas recursos
com nomes e labels próprios, incluindo volume anônimo MySQL. Uma falha de cleanup
reprova o ensaio. SIGKILL/queda do daemon continuam exigindo inspeção manual por label.
Este ensaio automatizado não substitui navegador, homologação humana, RadSec ou Sonar.

## Ensaio de navegador

Após compilar `apps/frontend` neste candidato, adicionar `NODEACCESS_RADIUS_BROWSER_LAB=true`
ao comando do laboratório completo. O runner serve esse build em `127.0.0.1` numa porta
aleatória e encaminha `/api/v1/` exclusivamente à API descartável inspecionada. O browser
percorre descoberta de tenant, senha, MFA, sessão e logout; repete recuperação administrativa
com RADIUS indisponível. Chamadas da aplicação não recebem respostas simuladas.
Para reproduzir401 tardio, retém uma GET real de `/api/v1/settings/manual` até o logout
confirmar204, tokens locais removidos e sessão Redis revogada. Libera a requisição
original e exige401 real sem evento/aviso de expiração. Não cobre refresh já iniciado
antes do logout ou todas as corridas com novo login.

Requer Chromium do Playwright instalado no usuário executor. Cada fase usa contexto
efêmero; não grava storage, traces, HAR ou vídeos. Requests externos são bloqueados.
O perfil temporário Chromium usa o diretório privado `.tmp` do runner; o worker
recusa configuração cujo diretório temporário do sistema aponte fora desse local.
Capturas mascaradas ficam em `.tmp/radius-browser/<runId>/`; o relatório do laboratório
registra resultados, versão Chromium, hashes das fontes e do build. Capturas precisam
de inspeção visual antes de serem usadas como evidência. Não confundir validação
automatizada com homologação humana ou publicação do frontend.

O navegador também verifica o cartão RADIUS em Integrações: fonte por arquivo somente
leitura, indisponibilidade do diagnóstico, gravação cifrada no banco, testes Accept/Reject,
ativação, persistência após reload, desktop/celular, MFA usando a configuração salva,
recusa de não administrador e desativação com revogação de refresh e recuperação preservada.
`NODEACCESS_RADIUS_LAB_PHASE=outage` ou `admin` restringe uma investigação à fase indicada;
o relatório registra `phaseSelection`, e uma execução focal não substitui todas as fases.
O padrão `all` executa o conjunto. Manifesto de fontes inclui arquivos novos não versionados.

## RadSec e resiliência

`NODEACCESS_RADIUS_TLS_LAB=true node --import tsx tools/radius/tls-lab.mjs` executa
o cliente NodeAccess contra FreeRADIUS com mTLS real. Esse runner testa transporte,
não o fluxo completo de login. A PKI sintética é gerada em diretório privado, com
CA explícita e verificação da cadeia antes de iniciar o servidor. TLS2083 e UDP1812
permanecem na rede Docker internal, sem portas publicadas; cleanup remove certificados
e chaves, além dos recursos próprios. Não usar a PKI do laboratório fora dele.

Para validar API, persistência, MFA e telas com TLS, acrescentar
`NODEACCESS_RADIUS_RESILIENCE_LAB=true` ao laboratório completo com navegador.
`NODEACCESS_RADIUS_LAB_PHASE=resilience` restringe um diagnóstico a essa fase;
`all` mantém UDP normal/indisponível, administração e adiciona resiliência.
Inclui certificado cliente cifrado em Integration, failover técnico, Reject sem
alternância, histórico sanitizado, corrupção somente do registro sintético do laboratório,
recuperação com senha/TOTP e recusa de replay em Redis real. Substituição desativada
mantém o bloqueio de login comum até ativação válida. Não toca banco existente.

Capturas usam apenas controles visíveis do cartão para mascarar inputs e textareas,
incluindo PEMs, e aguardam notificações transitórias antes de registrar a tela.
Inspecionar as imagens: executar um teste não garante que uma captura esteja legível.


## UDP exclusivo do laboratório

O runner fullstack executa a API descartável com NODE_ENV=test e configura explicitamente
AUTH_RADIUS_UDP_LAB=true e AUTH_RADIUS_UDP_LAB_ENDPOINTS. A lista contém somente o IPv4
inspecionado do contêiner FreeRADIUS próprio, sua porta UDP1812 e a porta de falha18120.
Nenhum wildcard, porta0 ou destino externo é autorizado. O mesmo conjunto é passado aos
workers do host; configurações herdadas não ampliam a lista. RadSec continua disponível
sem esse opt-in. Produção e desenvolvimento devem recusar UDP mesmo se flags forem definidas.

NODE_ENV=test é uma condição necessária, não evidência suficiente de isolamento: a rede
Docker internal, labels de propriedade, ausência de portas publicadas e endpoints exatos
continuam obrigatórios. O laboratório não simula um perfil de produção. MFA, autorização,
limitação de tentativas e revogação continuam exercitados com serviços reais.
