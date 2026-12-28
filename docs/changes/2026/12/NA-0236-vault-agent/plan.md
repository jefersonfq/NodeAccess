---
change_id: NA-0236
title: Cofre da extensão pelo agente pessoal
type: feature
status: in-review
created_at: 2026-12-27T09:55:41-03:00
base_branch: master
base_sha: 3d7bd8d6f3e152b02a5b3040589412b9f02554dd
branch: feature/NA-0236-20261227-vault-agent
owner: jeferson
planner: Codex
risk: high
issue: null
---

# NA-0236 — Cofre pelo agente pessoal

Estado ready-for-tests · META-063 · 27/12/2026

## Contexto e situação anterior

A extensão do cofre fala com o servidor somente por HTTPS direto.

## Problema e objetivo

Avaliar um canal opcional para operações do cofre da extensão VaultNAccess quando houver agente pessoal vinculado. Sem agente, preservar o HTTPS atual. O agente continua usando a rede.

## Escopo

Oferecer a ativação após detectar um agente compatível. Usar Native Messaging restrito à extensão oficial, autenticar a comunicação local e criar um canal dedicado no WebSocket do agente. Restringir operações ao cofre. Exigir no servidor o mesmo usuário, organização e dispositivo, com vínculo revogável entre sessão da extensão e agente. Preservar DPoP, origem do portal, MFA e autorização por item. Manter a chave da extensão fora do agente e avaliar proteção do conteúdo contra leitura pelo intermediário. Excluir agentes compartilhados, proxies genéricos e portas locais abertas para a extensão.

## Critérios para um piloto

Comparar HTTPS direto e modo vinculado. Testar agente falso, vínculo divergente, revogação, reconexão e ausência de segredos em logs. Em modo vinculado, rejeitar uso direto da mesma sessão. Pausar em caso de queda, informar a rota e exigir escolha explícita para retornar ao HTTPS com nova sessão. Não repetir gravações automaticamente. Verificar separadamente login, atualizações e consulta de disponibilidade. Desativar o modo e invalidar o vínculo para reverter.

Referências técnicas em [Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) e [RFC 9449](https://www.rfc-editor.org/rfc/rfc9449.html).

## Estratégia técnica

Usuário aprovou implementar os três modos. Branch feature/NA-0236-20261227-vault-agent, base origin/master 3d7bd8d6f3e152b02a5b3040589412b9f02554dd. Preservar modo direto por padrão, opt-in individual com conexão nativa e modo obrigatório por organização com aprovação de dois gestores. Exigir nova autorização ao trocar a rota. Canal cifrado até a API, sem permissão para abrir destinos arbitrários. Limitar os impactos ao cliente MV3, agente pessoal, gateway, controles do cofre, administração e documentação.

Validar por testes de política, vínculos em acesso e renovação, WS e canal nativo, perda de conexão, origens e respostas falsas, bloqueio de acesso direto e aprovação por dois gestores. Riscos de incompatibilidade com clientes antigos e bloqueio corporativo. Habilitar só após distribuir o host. Para reverter, remover a exigência por proposta e voltar ao modo direto com nova autorização. Sem alteração de schema. Não modificar transporte de terminal.

## Entrega local

Implementados os três modos. A descoberta exige permissão opcional e registro do binário pelo usuário do navegador. Não há retorno automático à conexão direta. A recuperação quando o agente está indisponível usa consentimento novo e validação do servidor. Consulte o [registro](implementation.md) para evidências e limites. A publicação depende da validação em ambiente de homologação.

## Critérios de aceitação

- [x] HTTPS direto continua sendo o padrão, sem configuração nova.
- [x] Troca de rota pede nova autorização; queda pausa o cofre sem repetir gravações.
- [x] Agente compartilhado, conexão insegura e agente revogado são recusados.
- [x] Exigência por organização só com aprovação de dois gestores.
- [ ] Validação com certificado, proxy e revogação reais na VPS.
- [ ] Windows e macOS.

## Riscos e mitigações

Clientes antigos e bloqueio corporativo podem impedir o canal: a exigência fica desligada e a recuperação usa consentimento novo. Chave do canal: arquivo dedicado e igual em todas as réplicas.

## Matriz de testes e evidências

Política, vínculo, canal nativo, perda de conexão, recusas, MySQL descartável, Chromium com binário Linux e aprovação por dois gestores. Resultados no registro.

## Baseline

Extensão, agente e servidor da base indicada no cabeçalho.

## Rollback ou recuperação

Aprovar a permissão de HTTPS direto antes de retirar o gateway ou reverter o software. Sem migração de banco.

## Aprovação

Decisão: `GO_WITH_RISKS`. Implementação aprovada pelo usuário em 2026-12-27. Em 2026-12-28 o usuário pediu commit, PR, CI e inclusão na versão 2.4.0 para testar na VPS.
