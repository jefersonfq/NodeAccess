# NA-0223 — Operação do piloto de login RADIUS

Estado: código local e validação de laboratório. Não publicado nem homologado em
produção. Endereços de destino permanecem IPv4 privado ou loopback. Por decisão de
2026-12-16, **RadSec/mTLS é obrigatório na operação**. UDP existe apenas no laboratório
sintético explicitamente autorizado. TLS foi ensaiado com FreeRADIUS3.2.11; outros
servidores, PKI de produção e homologação humana permanecem pendentes.

## Administração em Integrações

No candidato LOCAL_WIP, administradores da organização encontram o cartão **RADIUS**
em **Administração → Integrações**. Validar primeiro a conta de recuperação na política
de autenticação. Informar IPv4 privado, porta TLS (padrão2083), tempo limite, nome do
servidor e material mTLS; salvar inicialmente desativado. Chave e certificados ficam
cifrados no banco e nunca são devolvidos pela API. Campos PEM omitidos preservam o material salvo.

UDP legado continua identificado como UDP e exige migração; não é renomeado silenciosamente
para TLS. O formulário prepara uma edição TLS ainda não salva, com novo material obrigatório.
Login e diagnóstico UDP operacional são recusados. O registro ativo permanece presente:
isso mantém o bloqueio e não libera fallback local/LDAP. Usar a conta de recuperação para
editar e testar TLS. Se a fonte for arquivo, o operador deve convertê-la e reiniciar.

**Testar autenticação** usa a configuração salva e credenciais temporárias de um usuário
do servidor RADIUS. Aceita, recusada e indisponível são resultados distintos; o teste
não cria sessão NodeAccess nem substitui MFA. Os campos de teste são limpos ao terminar.
O limite compartilhado via Redis é de cinco testes por minuto por organização/administrador,
com limite adicional de vinte por IP; tentativas adicionais prolongam a janela existente.

Habilitar exige recuperação válida e ausência de SSO obrigatório. A ativação desliga
login local comum na mesma transação. Mudanças efetivas de configuração ativa invalidam
a versão das sessões dos usuários, exceto a recuperação validada; isso pode incluir
o próprio administrador que está editando. Desativar não reativa login local: revisar
a política separadamente. A conta de recuperação permanece disponível com MFA.

Uma configuração por arquivo tem precedência e aparece somente leitura, inclusive
quando existe uma linha no banco. Segredo cifrado corrompido não é tratado como ausência
de configuração: o cartão indica corrupção e oferece recuperação à conta validada.

## RadSec/TLS e servidor secundário

Informar a porta TLS do servidor (padrão2083), o nome esperado no certificado,
a CA confiável, o certificado do cliente e sua chave privada PEM. O servidor precisa
aceitar esse cliente por mTLS. As credenciais ficam cifradas; a API devolve somente
indicadores de presença. Omitir os campos PEM em edição preserva o material salvo.
Usar o teste de autenticação antes de habilitar. TLS1.2 é o mínimo; validação da CA,
validade e identidade do servidor não pode ser desligada pela configuração.

O secundário é opcional. Informar IPv4/porta e, em TLS, seu nome no certificado.
Usa o mesmo transporte e CA/certificado cliente do principal. No laboratório UDP,
compartilha o segredo. Não existe conversão automática TLS→UDP. Só indisponibilidade técnica
permite uma tentativa no secundário; Reject, Challenge ou erro de integridade/certificado
encerram a consulta. O tempo configurado é um orçamento de rede compartilhado entre
as tentativas. Histórico tem espera limitada a100ms por tentativa e nunca muda o resultado.

O cliente abre uma conexão TLS por consulta; pooling, CRL/OCSP configurável e TLS-PSK
não fazem parte deste incremento. O valor protocolar interno de RadSec é fixo conforme
RFC6614; a confiança depende de TLS/mTLS, não desse valor público.

## Recuperar configuração corrompida

1. Entrar com a conta de recuperação já validada, mantendo MFA.
2. Em Integrações → RADIUS, usar a recuperação exibida para configuração corrompida.
   Informar novamente a senha dessa conta e um código TOTP atual; confirmar a operação.
   Outros administradores não podem executar essa recuperação. Código já utilizado
   é recusado durante a janela de proteção contra reutilização.
3. O sistema remove o conteúdo inválido e mantém um marcador de recuperação: login
   comum continua bloqueado, inclusive LDAP/local. A conta de recuperação permanece válida.
4. Preencher nova configuração completa, salvar desativada e testar. Esse salvamento
   ainda mantém o bloqueio. Ativar uma configuração válida remove o marcador.

O banco precisa estar disponível e a conta de recuperação precisa continuar válida.
O procedimento não contorna uma chave de criptografia perdida para outras integrações
nem modifica configuração por arquivo. Versões de sessão são invalidadas na transação;
senha, TOTP, chaves e certificados não entram nos eventos de auditoria.

## Histórico operacional

O cartão apresenta as últimas90tentativas de consulta aos servidores, retidas por até
7dias em Redis. Inclui data, origem login/teste, transporte, principal/secundário,
resultado, duração e categoria de falha. Não inclui usuário, senha, endereço, chave,
certificado ou erro bruto. Atualizar histórico não refaz autenticação.

É diagnóstico operacional de consultas RADIUS, não trilha durável de todas as etapas
do login. Falha anterior ao envio RADIUS não produz tentativa de transporte. Se Redis
estiver indisponível, o histórico pode não ser gravado; o resultado da autenticação
não é alterado pelo registrador. A tela informa falha ao consultar histórico.

## Habilitação por arquivo (legado do piloto)

1. Usar ambiente descartável e usuários já cadastrados no tenant. O provedor não cria
   usuários, não vincula contas automaticamente e não importa privilégios do RADIUS.
2. Validar previamente a conta administrativa local de recuperação pela funcionalidade
   break-glass existente. Sem uma conta válida, os logins de senha do tenant piloto
   ficam bloqueados. Essa conta continua usando senha local e MFA, independentemente
   da disponibilidade do RADIUS.
3. Na política existente, manter MFA e desabilitar login local para as contas comuns.
   O arquivo do piloto impõe RADIUS exclusivo mesmo se `localLoginEnabled` estiver
   marcado; o cartão RADIUS mostra a fonte somente leitura. `ssoRequired=true` bloqueia
   RADIUS de senha comum; não modificar essa política para contornar SSO obrigatório.
4. Criar arquivo JSON privado (owner root ou usuário do backend, sem permissões para
   grupo/outros; recomendado 0600), fora do repositório versionado. Não usar symlink.
   Exemplo de formato, com placeholders que precisam ser substituídos:

   ```json
   [
     {
       "tenantId": 7,
       "address": "127.0.0.1",
       "port": 2083,
       "transport": "tls",
       "tls": {
         "serverName": "radius.example.test",
         "caCert": "<certificado CA PEM>",
         "clientCert": "<certificado cliente PEM>",
         "clientKey": "<chave privada cliente PEM>"
       },
       "timeoutMs": 3000
     }
   ]
   ```

5. Definir `AUTH_RADIUS_CONFIG_FILE` com o caminho desse arquivo no backend e reiniciar
   o candidato de laboratório. Configuração inválida ou ilegível impede a inicialização;
   não é tratada como desabilitação silenciosa. Sem a variável, vale a configuração
   persistida; sem nenhuma fonte ativa, vale a política existente.
   Arquivo até64KiB/256tenants; IDs únicos, porta1..65535, timeout500..5000ms.
6. Usar o e-mail completo cadastrado como User-Name no RADIUS. Senha1..128bytes UTF-8,
   sem NUL; sem truncamento ou remoção de espaços. O servidor deve exigir e retornar
   Message-Authenticator. Um Access-Accept inicia MFA NodeAccess; não substitui TOTP.
7. Exercitar Accept, Reject, indisponibilidade, recuperação local, tenant errado e
   MFA. O laboratório automatizado com DB/Redis reais passou; ver
   [evidência](fullstack-validation.json). Homologação humana da interface permanece pendente.

Configuração por arquivo é carregada no início do processo e exige restart para mudar.
Configuração pela interface é consultada dinamicamente no banco.

## UDP exclusivamente laboratorial

Os runners descartáveis definem simultaneamente `NODE_ENV=test`, `AUTH_RADIUS_UDP_LAB=true`
e `AUTH_RADIUS_UDP_LAB_ENDPOINTS` como JSON de até64objetos `{address,port}` dos endpoints
próprios (principal, secundário e porta de indisponibilidade quando aplicáveis). Somente
IPv4 privado/loopback e portas exatas são aceitos, sem curingas; entrada inválida nega
toda a lista. Produção e desenvolvimento recusam UDP mesmo com essas variáveis presentes.
O guard roda antes de codificar credenciais ou criar socket, inclusive em chamadas diretas.
Não configurar uma instalação operacional como `NODE_ENV=test` para contornar TLS.
Os resultados do laboratório nesse perfil não substituem homologação da PKI de produção.

## Falha, alteração e recuperação

- Reject conta como tentativa incorreta. Timeout, resposta inválida, segredo incorreto
  e Challenge não suportado negam login sem contar como senha errada. Mensagem pública
  é genérica e não inclui host, segredo ou atributos. Sem fallback local/LDAP.
- Apenas a conta break-glass validada tem caminho local. Se perder sua validade, o
  piloto bloqueia senha comum; restaurar a recuperação antes de habilitar novamente.
- Desabilitar o tenant RADIUS na configuração bloqueia seus tokens MFA/refresh RADIUS
  após restart. Access tokens já emitidos seguem a política normal de expiração e
  revogação. Remover configuração não implica logout imediato de todos os dispositivos.
- Ao trocar servidor/segredo, revogar explicitamente as sessões dos usuários envolvidos
  (sessionVersion) e reiniciar a configuração de forma coordenada. Restart sozinho
  não revoga sessões quando RADIUS continua configurado. MFA RADIUS captura a versão
  de revogação e a confere antes de ações MFA e da emissão final de tokens.
- Rollback do piloto: restaurar configuração/política anterior com recuperação válida,
  revogar sessões conforme necessário e reiniciar. Sem migração de banco nesta etapa.

## Limites conhecidos

Sem JIT, mapeamento de grupos, accounting, balanceamento/pooling, Challenge interativo
ou certificação NPS. Failover permite um único secundário. Tenants de avaliação pública
são recusados antes de tráfego.
Vault/extensão não aceitam origem RADIUS neste piloto; não reinterpretar como local/LDAP.
Quota do cliente:64tentativas simultâneas por processo e8por tenant; sem fila ou retry.
Limite não é global entre réplicas; rate limits HTTP existentes continuam aplicáveis.

`radius@1.1.4` está fixado e é usado apenas para codificar requisições. O verificador
do pacote não é utilizado: as respostas passam por validação binária própria estrita
e primitivas Node. Isso limita dependência de código antigo, mas não elimina a necessidade
de revisão de segurança independente e Sonar no fechamento da versão.

## Repetição do laboratório

No worktree `.tmp/NA-0223-radius-worktree`, com dependências/shared/Prisma gerados:

```sh
NODEACCESS_RADIUS_LOGIN_LAB=true npx --no-install vitest run apps/backend/src/modules/auth/radius-login.live.test.ts
```

Usar o executor `bin/dev` com usuário que tenha acesso ao Docker local. O teste cria
FreeRADIUS descartável em rede interna sem portas publicadas, usa HTTP Fastify inject,
cliente RADIUS/TOTP reais e repositórios/Redis/rate-limit sintéticos. Não aponta para
banco existente. Relatórios privados em `.tmp/radius-login/`, com hashes e cleanup;
segredos sintéticos são removidos ao final. Não equivale a teste de navegador nem
implantação completa do produto. Instruções de protocolo em `tools/radius/README.md`.

## Reprodução do laboratório completo

No worktree da frente, após dependências/Prisma/shared preparados e imagens locais
disponíveis: `NODEACCESS_RADIUS_FULLSTACK_LAB=true node tools/radius/fullstack-lab.mjs`.
Procedimento e pré-requisitos específicos em `tools/radius/README.md`; não executar o
worker de casos diretamente contra uma instalação existente. O runner cria/removerá
apenas seus recursos sintéticos, sem publicar portas. Evidência em `.tmp/radius-fullstack`.

## Validação automatizada da interface

Compilar o frontend do candidato e adicionar `NODEACCESS_RADIUS_BROWSER_LAB=true` ao
comando acima. O ensaio percorre login/MFA/logout e recuperação pelo Chromium real,
com capturas mascaradas. [Resultado e hashes](browser-validation.json).
O aviso indevido causado por401 após a limpeza dos tokens no logout foi corrigido;
[evidência da correção](logout-validation.json). O teste entrega uma resposta real401
depois da revogação e confere ausência do aviso nos dois fluxos. Refresh já em curso
antes do logout permanece fora dessa correção. Não equivale a homologação humana.
