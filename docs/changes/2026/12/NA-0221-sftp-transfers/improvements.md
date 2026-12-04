# NA-0221 — Melhorias mapeadas para SFTP

Propostas para avaliação, sem prazo, responsável ou prioridade atribuídos. Não são funcionalidades publicadas.

| Necessidade observada | Proposta | Benefício | Dependência / validação |
|---|---|---|---|
| Nome existente bloqueia o envio para preservar dados | Oferecer renomear destino / manter ambos; substituição somente com confirmação e controle de versão | Resolver conflito sem sair do fluxo | Criação exclusiva no nome novo, corrida e arquivos especiais |
| Transferência depende da janela e recebe conteúdo em memória | Streaming com backpressure, fila no servidor e limites por usuário/tenant | Arquivos maiores e memória previsível | Arquitetura de jobs, quotas, auditoria, revogação durante job |
| Repetir após queda pode encontrar arquivo parcial | Temporário privado + rename atômico; retomada com checksum | Recuperação sem dúvida sobre conteúdo completo | Suporte SFTP, espaço, cleanup, concorrência, identidade da origem |
| Operar muitos arquivos individualmente é repetitivo | Seleção múltipla, fila com estados/cancelamento e resumo por arquivo | Menos cliques e feedback preciso | Limite de concorrência, confirmação por conflito, resultado desconhecido após cancelamento |
| Caminhos frequentes precisam ser digitados | Favoritos e recentes de pastas por host/conta | Navegação mais rápida | Isolamento tenant/usuário e invalidação de acesso |
| Pastas ainda não são transferidas | Cópia recursiva com simulação prévia de quantidade/tamanho | Migrar conjuntos de arquivos | Symlinks, ciclos, profundidade, permissões, limites e tratamento parcial |
| Upload confirma escrita, mas não compara checksum remoto pós-envio | Verificação opcional de integridade | Evidência adicional para arquivos críticos | Custo de leitura, suporte do servidor, tempo e cancelamento |
| REST usa credenciais cadastradas; sessão pode ter credencial temporária | Transferência unificada via canal de sessão com protocolo limitado | Evitar alternar Enviar para e Copiar para outro host | Autorização contínua, limites de frames/buffers, multiprocessos e regressão PTY |
| Clipboard interno não atravessa janelas destacadas | Compartilhamento seguro por origem e contexto entre janelas | Copiar entre workspace e pop-out | Canal autenticado, expiração, logout/tenant e revogação; não colocar conteúdo/segredos em storage |

## Decisões desta frente
Manter download explícito para saída ao sistema operacional; não prometer suporte universal a arraste/clipboard de arquivos fora do navegador. Copiar para outro host via sessão permanece disponível com limite anterior. O novo envio pelo navegador não grava em Downloads nem cria credenciais novas.
