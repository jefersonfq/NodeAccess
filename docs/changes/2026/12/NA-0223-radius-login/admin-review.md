# NA-0223 — Revisão independente da administração RADIUS

Parecer independente: **PASS_WITH_WARNINGS**, 2026-12-15 (America/Sao_Paulo).
Base: `888474f73ca0e9010fd7697834d71caef47f6ff9`, branch
`feature/NA-0223-20261214-radius-login`, candidato não commitado LOCAL_WIP.

## Escopo e revisão

Plano administrativo comparado com serviço, rotas, configuração dinâmica, provedor,
política, guards de sessão, componente Vue, testes e harness. Sem bloqueador funcional
ou de segurança identificado na inspeção. A fonte em arquivo prevalece somente leitura;
persistência usa Integration por tenant, segredo cifrado e DTO público allowlisted.
Transação Serializable agrupa configuração, restrição local e incremento sessionVersion;
conflito P2034 vira409. Recuperação validada fica preservada; SSO obrigatório impede ativação.
has mantém enabled independente da decodificação, impedindo fallback com dado corrompido.
Provider lê versão antes da configuração e revalida após rede. Guards conferem versão
nas requisições subsequentes. Diagnóstico usa cliente real sem emitir sessão e rate limit
Redis com identidade/tenant da sessão. Testes de rotas cobrem401/403 em todos os métodos,
tenant forjado, limitação e não execução do diagnóstico após429.

## Evidência conferida

- Run completo `17c8cbab15f99d47`:21checks aplicação/infra,23browser(7+8+8),6protocolo PASS;
  cleanupVerified=true. FreeRADIUS/MySQL/Redis e frontend compilado reais.
- Manifesto agregado1499arquivos conferido e idêntico, incluindo fontes novas não commitadas.
  Build218arquivos conferido e idêntico.20/21hashes diretos idênticos; exceção documentada:
  `admin-browser-cases.mjs` alterado somente para melhorar captura mobile após o run.
- Suplemento final `f9b394874b218cd0`:8checks administrativos PASS, cleanupVerified=true;
  21/21hashes diretos conferidos e idênticos. Árvore1499 e build218 iguais ao run completo.
  Orquestrador revisou visualmente desktop, arquivo somente leitura e duas capturas mobile
  finais (configuração/diagnóstico), legíveis e mascaradas; revisor conferiu manifestos.
  Suplemento intermediário `4f23...` passou comportamento mas máscaras de outros cartões
  cobriam textos: substituído pelas capturas finais, sem mudança de runtime.
- Frontend executado pelo revisor:9/9PASS, `.tmp/admin-frontend-independent.log`.
  Evidências backend:108testes iniciais,46de bordas e11de rotas finais são execuções
  sobrepostas, não soma de testes únicos. Log `.tmp/admin-edges.log` inspecionado.
- Primeiro run `1e19fdcdb1c9a245` e diagnóstico subsequente falharam na associação
  de aria-label ao wrapper NaiveUI em vez de input nativo. Correção input-props e
  regressão focal precederam o run completo aprovado; falhas não foram apagadas.

## Limitações

Homologação humana e publicação não realizadas. Sonar pendente para fechamento da versão.
PAP/UDP continua escopo de laboratório/piloto; RadSec/produção não foram aprovados.
Configuração cifrada corrompida exige recuperação operacional, pois UI falha fechada.
Diagnóstico Accepted comprova autenticação upstream, não sessão/MFA NodeAccess.
Revogação não promete encerramento instantâneo de conexão SSH já aberta; próximo acesso
HTTP, MFA pendente e refresh seguem os controles existentes. Captura mobile inicial
recortou parte inferior do cartão pelo scroll container; evidência substituída pelo
suplemento final, preservando o registro da limitação original.
