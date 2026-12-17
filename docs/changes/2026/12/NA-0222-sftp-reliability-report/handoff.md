# Handoff histórico da NA-0222 — anterior à retomada

Este handoff registra a decisão anterior à retomada. **Não é o estado atual:** A–D foram implementados em LOCAL_WIP no worktree `.tmp/NA-0222`, com validações locais parciais e gates ainda pendentes. Consultar primeiro [implementation.md](implementation.md) e [plan.md](plan.md); preservar abaixo as premissas históricas sem reiniciar trabalho já realizado.

Na elaboração original, a implementação A–D estava autorizada, NA-0221 já MERGED + MASTER_SYNCED pelo PR114 e ainda não havia código/migração/teste NA-0222. Essa ausência foi superada pela retomada documentada. Artefatos atuais `.tmp/NA0222…` residem sob `/home/jeferson/projects/NodeAccess-current/`, não dentro de `.tmp/NA-0222/.tmp/`.

## Ponto de partida histórico

- Ler o resumo de [implementation.md](implementation.md) e [plan.md](plan.md), seguindo AGENTS.md. Consultar [design.md](design.md) e [design-review.md](design-review.md) apenas para o incremento em execução.
- Baseline integrada: `888474f73ca0e9010fd7697834d71caef47f6ff9` (PR114); candidato validado `ad8a833d3ff1fec2bab4c8dccc8cf05463431183`. Conferir master ao iniciar. Ver [registro NA-0221](../NA-0221-sftp-transfers/implementation.md).
- A: estado durável/idempotência, eventos com tenant imutável, quotas, temporário privado e publicação sem sobrescrita. Fechar primeiro o contrato do provedor SFTP: upload/editor/relay REST ainda não herdam o transporte do agente.
- B: relatório com resumo compacto e Detalhes, estados reais, contexto/erro preservados, nomes autorizados e filtros/paginação. Usar [ux-review.md](ux-review.md) e [validation-plan.md](validation-plan.md) sem repetir a pesquisa inicial.
- C: seleção múltipla, fila limitada, cancelamento/repetição por item.
- D: streaming/retomada com limites finitos; manter 32 MiB nos novos fluxos até validação própria.

## Restrições já decididas

Download da sessão foi corrigido na NA-0221: usa a SSH ativa, sem fallback REST. Não refazer como entrega da NA-0222. Evento started+success=false significa iniciado; completed com deliveryVerified=false confirma leitura remota, nunca arquivo salvo no computador.

Não permitir takeover somente por TTL, excluir destino publicado ou liberar reservas de temporário incerto. Preservar ACL/tenant/revogação e decisões da revisão. Testes, manual, Sonar e homologação pertencem ao novo candidato; evidências da NA-0221 não os substituem. Autorização de publicação da NA-0221 não se estende automaticamente à NA-0222.

## Economia de execução

Uma conversa por Change ID, leituras curtas, teste focal por risco e um monitor por rodada. Conferir hashes/evidências/metadata antes do gate integral; não repetir suíte sem mudança ou diagnóstico que justifique. Ver [retrospectiva](../../../../DEVELOPMENT-token-efficiency.md). Preservar documentos e código de NA-0220/NA-0208.
