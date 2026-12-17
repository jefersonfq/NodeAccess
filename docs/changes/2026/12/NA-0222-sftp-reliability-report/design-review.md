# NA-0222 — Revisão independente do desenho A–D

Data: 2026-12-04T08:28:58-03:00. Revisor: /root/ci_security_review. Base inspecionada:100c950a5992c8c9be8d34fe3be75e26d86b43c7. Escopo: design.md e contratos locais relacionados; nenhuma edição de aplicação ou execução de testesNA-0221.

**Parecer: GO_WITH_RISKS para implementação incremental após integrar NA-0221.** A direção é viável; não é aprovação de todas as garantias nem autorização para implementar A–D como uma mudança indivisível. Resolver as condições técnicas de entrada abaixo no contrato/plano da etapa correspondente. Não são pedidos adicionais de permissão ao usuário para escolhas rotineiras já autorizadas.

## Aspectos sólidos

Publicação por hardlink de arquivo verificado é uma opção coerente para hosts compatíveis, com falha fechada quando indisponível; não usar rename POSIX como fallback sem overwrite. O desenho distingue confirmação de publicação, integridade e limpeza; conserva unknown após ACK perdido; não confunde hash igual com autoria. Reconhece que lease/TTL no banco não impede um escritorSFTP antigo, e limita a confiança em conta/diretório remoto. Esses limites devem continuar visíveis no produto.

O protocolo primário confirma hardlink versão1 para arquivo regular, executado como link(oldpath,newpath); o método público instalado de ssh2 verifica versão1. Isso confirma a interface, não a capacidade do host/filesystem nem um ensaio real: https://github.com/openssh/openssh-portable/blob/master/PROTOCOL (seções4.3–4.6, consultado nesta revisão).

## Contratos mínimos a fechar por etapa

| Etapa | Condição de entrada / evidência de saída |
|---|---|
| A — temporário/publicação/conflitos | Fixar tabela de transições e invariantes; admissão e quotas atômicas já emA; vínculo auditável imutável ao tenant; teste real de capacidade/no-overwrite antes de oferecer garantia. Proibir qualquer escrita após ready/verifying final ou publicação. Exercitar também perda de ACK ao criar diretório/temporário/close, não somente hardlink. |
| B — relatório | Fixar parser v1/v2 com allowlist e matriz de estados; autorização por tenant/ator/host em consulta, detalhe e ações. Eventos históricos não podem herdar o tenant atual de um ator que mudou de tenant. Exibir resultado desconhecido/ausente separadamente de erro; metadados/diffs e erro contextual permanecem acessíveis. |
| C — fila | Reutilizar IDs e máquina de estadosA, sem segundo estado autoritativo no browser. Fixar política visível para continuar após conflito, cancelar sem confirmar efeito e retry por fase. Reseleção/reload/troca de identidade não retoma automaticamente. |
| D — streaming/retomada | Protocolo de chunks/idempotência/identidade da fonte e fencing validado antes de aumentar limites. Capacidade de baixar localmente sem Blob depende do browser; limitar explicitamente fallback novo. Testar memória/proxy/worker parado/revogação antes de habilitar1GiB ou quotas candidatas. |

### Condições específicas de A

1. **Não adiar limites para D.** Mesmo32MiB permite criar muitos temporários pausados/expired. Definir limite de operações abertas e bytes reservados por tenant/ator, com admissão transacional; paused/unknown/expired com dados remotos pendentes continuam consumindo a reserva até resolução definida. Recusar sobrecarga, não confiar apenas em contador em memória ou TTL. Números permanecem candidatos de laboratório.
2. **Um estado autoritativo e invariantes.** state/phase/outcome/publicationStatus não devem ser quatro campos livremente graváveis. Preferir state único, phase/outcome derivados onde possível, e estados ortogonais estritamente necessários de integridade/cleanup. Persistir somente distinções não deriváveis e definir combinações válidas, unicidade de evento/revisão e condição de transição. Isto reduz estados contraditórios sem remover funcionalidades.
3. **Idempotência e conflito devem ter versões claras.** O fingerprint da criação é imutável; renomear/manter ambos é comando versionado, não reaproveitamento ambíguo da chave inicial com corpo alterado. Aceitar somente size inteiro finito0..limite, limites de nomes em bytesUTF-8 e identidades atuais verificadas. sessionId e transferId não concedem autorização.
4. **Registro auditável com tenant imutável e índice.** AdminLog atual possui adminId/targetId inteiro/detailsText e não tenantId nem relação tipada com UUIDde transferência. Escolher um vínculo tipado aditivo (relação/tabela de eventos de transferência) e consulta autorizada antes de prometer auditoria transacional. Não usar apenas JSON ou relação ao tenant atual do usuário. Evitar migrar todos os logs legados nesta etapa.
5. **Escritor e cleanup.** Depois de close/verificação, bloquear novos PUTs/chunks antes de publicar. Resultado incerto de criação também gera recursos possivelmente órfãos; não limpar por prefixo. Ausência de marcador/propriedade ou escritor antigo não encerrado implica pendência, não takeover/remoção automática. Definir prazo finito para os efeitos remotos desdeA e o comportamento de falhaDB antes/depois de cada efeito.

## Redução de complexidade sem retirar escopo autorizado

- EntregarA como registro durável+motor pequeno por operação, usando o caminhoSFTP atual e banco como única fonte autoritativa. Não adicionar Redis como segundo lock/estado, workerpool, reconciliação em background ou tabela de chunks antes de necessidade comprovada.
- ImplementarB sobre projeção/parser dedicado e componentes existentes, com testes de dados antes da apresentação. Não reorganizar auth, gateway ou todos os relatórios para esta tela.
- ImplementarC como orquestração cliente limitada sobreA; não criar uma fila distribuída apenas para seleção múltipla.
- Adicionar chunks e relaybackend emD, com interfaces preparadas mas sem colunas, rotas ou estados fictícios emA. Deixar verificação final por releitura/hash como opção simples e conservadora até medir custo, sem persistir crypto.Hash.
- Congelar contratos e testar um incremento antes do seguinte. A/B podem compartilhar release se evidências permanecerem separadas. C/D continuam no escopo autorizado, com gates técnicos próprios.

## Precisão de compatibilidade

O download legado atual só aplica32MiB quando bounded=true (sftp.controller.ts90–99); não há limite universal no download comum. Portanto, “fallback atual mantém limite” precisa significar fallback do contrato novo com bounded explícito, não descrição do legado. Não mudar silenciosamente o contrato antigo nem alegar memória constante enquanto ele usaBuffer/Blob.

Ressalva para B: mostrar nome atual do host não prova o nome no momento do evento; conservar rótulo e ID histórico. “Publicado” não equivale a fsync durável após crash; “cancelado” depende de confirmação de ausência de publicação, como já previsto no desenho.

## Validação desta revisão

Ran: leitura de design.md/plan.md, AdminLog no schemaPrisma, downloadcontroller e método público ssh2 instalado; consulta do protocoloOpenSSH. Nenhum teste, benchmark, migration ou laboratório foi executado nesta revisão. Planned: matriz do desenho por etapa e revisão independente de código/evidência. Não antecipar gateSonar, capacidade real dos servidores ou homologação.
