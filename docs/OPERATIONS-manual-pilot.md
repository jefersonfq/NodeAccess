# Manual integrado — piloto de 24/09/2026

## NA-0227 — 21/12/2026

Hosts revalidado sem mudança de procedimento. O repositório SSH consulta a configuração para o relatório de túneis. Terminal inclui publicação no agente pessoal e o efeito de editar ou excluir configurações. Manual em português revisto no Chromium, versão local 9.8.7-manual-test. As cinco capturas de demonstração foram verificadas. Apenas a captura do capítulo Terminal foi renovada. Passaram manual:capture, test:manual, manual:check-reviewed e os dois roteiros Playwright de túneis. Sem publicação.

## Revalidação de 30/11/2026 — NA-0210 / usuário RDP e sessão gráfica

Capítulo Hosts: passo 1 passa a citar o **Usuário RDP** opcional (com usuário e senha a sessão entra direto; sem usuário, aparece a tela de login do servidor) e o passo 5 deixa de afirmar que a sessão gráfica no navegador não existe. Texto aprovado pelo usuário em 30/11/2026; `reviewedAt`/`reviewedSourceHash` atualizados depois da aprovação. Ran: `test:manual` 3+18 PASS e `manual:check-reviewed` PASS. Skipped: `manual:capture` (as cinco capturas demonstrativas não exibem o formulário RDP alterado). Manual: reteste de RDP/VNC pelo usuário após publicação.

Revalidação sem impacto no procedimento (mesmo dia): o campo **Usuário RDP** passou para o componente `HostRdpUserField.vue` com os mesmos textos e comportamento; texto do capítulo inalterado. Hash de revisão atualizado com autorização do usuário para este assunto; `manual:check-reviewed` PASS.

## Revalidação de 24/11/2026 — NA-0201 / itens pessoais na extensão

Capítulo Hosts documenta cadastro pessoal, edição de metadados sem revelar a senha, substituição explícita do valor, gerador, importação PEM sem exportação e recuperação de erros. Corrigida a descrição antiga que limitava revelar/copiar ao portal. Mapeadas fontes da extensão no manifesto. Testes do manual: 2 Node +18 Vitest PASS. Chromium da extensão: 44 verificações PASS; formulário real inspecionado em captura clara, sem overflow. `manual:capture` PASS no frontend isolado 5174, versão esperada NA-0201: cinco capítulos, mobile, busca, ajuda sem reconexão, erros/recuperação, 60 estados de compartilhamento e dois ciclos de tenant. Cinco capturas regeneradas e inspecionadas: controles legíveis, dados fictícios e enquadramento preservado; demais procedimentos revalidados sem alteração funcional.

Evidências privadas em `.tmp/NA-0201/browser` e `.tmp/nodeaccess-harness-1000-869308a222af`. Tentativas iniciais falharam por frontend ausente, versão esperada divergente e porta de compartilhamento padrão 5178; execução final usou `FRONTEND_BASE=http://127.0.0.1:5174`, `MANUAL_EXPECTED_VERSION=NA-0201`, TMPDIR no workspace. Hash atualizado após revisão por `loadManual()`. Sonar local e homologação humana E3/Windows Hello permanecem pendentes; este registro não declara deploy.


## Revalidação de 16/11/2026 — NA-0179 / revelar e copiar

Capítulo Hosts documenta desbloqueio local, permissões independentes, revelação temporária, confirmação de cópia, recuperação de erros e limites de privacidade/clipboard. Mapeados componente e serviços do fluxo. Ensaio HTTPS sintético confirmou19cenários; catálogo14cenários e terminal completo passaram (snapshot documental final ainda exige gate). `manual:capture` executado nofrontendlocal5199, versão9.8.7-manual-test; validou cinco capítulos, mobile, ajuda sem reconexão,60estados de compartilhamento e2ciclos de tenant. As cinco imagens foram inspecionadas: controles legíveis, enquadramento preservado, dados fictícios. Somente três PNGs tiveram bytes diferentes; outros dois permaneceram idênticos. `test:manual` passou (2 Node +18 Vitest) e `manual:check-reviewed` confirmou os cinco capítulos atuais. Hash de Hosts recalculado por `loadManual()` após revisão. Demais procedimentos não alterados. Não houve alteração de área útil, resize ou transporte SSH; ensaioPTYreal não é requisito desta mudança. Sem produção, deploy ou homologação humana de frontend presumidos. Evidências privadas em `.tmp/NA-0179` e `.tmp/nodeaccess-harness-1000-869308a222af`.


### Complemento NA-0179 — HTTP e proprietário PEM

Manual explica o alerta e as ações desabilitadas em HTTP, o bloqueio durante uma operação e a identificação do proprietário PEM por nome cadastrado+ID. O contrato usa User.name/createdByName e não expõe e-mail. Mapeados schema público e serviço/repositório PEM. `manual:capture` foi repetido em frontend isolado5199 com versão9.8.7-manual-test: cinco capítulos,60estados compartilhados e dois ciclos de tenant sem reconexão passaram; todas as imagens foram inspecionadas. O ensaio HTTPS instrumentado também comprovou o alertaHTTP/ações desabilitadas/zeroentregas, com captura privada inspecionada. `test:manual`20PASS e `manual:check-reviewed`5/5PASS. Atualização editorial mantém os demais procedimentos e não representa deploy. O novo subcaso de proprietário no navegador será repetido pelo gate do SHA final; a apresentação e o contrato real foram verificados por testes direcionados e typecheck.

Revalidação técnica adicional: adequação de tipos no adaptador PEM preserva o procedimento e a chamada legada;14testesfocais,lint:changed e typecheckbackendPASS, revisãoindependentePASS. HashHostsrecalculado; as capturas revisadas acima permanecem representativas. A conversãoPPKlegada não foi homologada por esses testes de contrato.

## Revalidação de 15/11/2026 — NA-0175 / VaultNAccess fase 1A

Hosts documenta a entrada VaultNAccess, busca, ações específicas de Secrets/PEM, usos em hosts/snippets e recuperação de falha parcial. Incluídos os fontes do catálogo e editores no mapa editorial. Captura executada com frontend local5199 e versão9.8.7-manual-test; cinco imagens inspecionadas quanto a legibilidade/enquadramento, sem dados reais. Manual/captura verificou60 estados de compartilhamento e retorno de tenant em2 ciclos sem reconexão. `test:manual` passou (2 Node +18 Vitest); `test:terminal-experience:web` passou com transporte simulado. Sem mudança em resize/SSH/WebSocket, ensaio PTY real não aplicável a este incremento. Hash de Hosts recalculado por `loadManual()` após essas verificações; check-reviewed registrado no diário da frente. Demais capítulos mantêm procedimentos. Capturas geradas pelo helper legado inicialmente em /tmp, copiadas para public/manual-assets; evidências novas do trabalho em `.tmp/NA-0175`. Homologação humana e publicação ainda pendentes.


## Revalidação de 28/10/2026 — NA-0080 / Mouse do terminal

Terminal e Compartilhamento mantêm os procedimentos. Corrigido encaminhamento de eventos binários de mouse, condicionado à conexão e à concessão de controle no participante. Testes de bytes e permissões, regressão Chromium, tipos e manual passaram. `manual:capture` passou com `MANUAL_EXPECTED_VERSION=dev` e frontend 5174 após ajustar a expectativa de versão do ensaio. As cinco capturas foram inspecionadas; evidências novas em `/tmp/nodeaccess-manual-review` e `/tmp/nodeaccess-shared-viewer-review`, mantendo imagens versionadas por não haver mudança visual. Hashes dos dois capítulos revalidados por `loadManual()` e `manual:check-reviewed` passou. HTTP/WebSocket simulados; naquele momento, PTY real estava pendente por ausência de `HOST_ID` descartável. Complemento de 29/10/2026: ensaio SSH descartável com top/htop e clique real no cabeçalho do htop passou antes da entrega, conforme diário e recibos privados preservados. Registro completo em `changes/2026/10/NA-0080-terminal-mouse/implementation.md`.


## Complemento de 24/10/2026 — NA-0068 / Ampliação do laboratório

Hosts documenta solicitação de máquinas adicionais e cadastro próprio opcional, com quotas, IPv4 público, credenciais e remoção apenas do cadastro. Os componentes `TrialResourcesPanel.vue` e `TrialCustomHosts.vue` passaram a compor o hash editorial. A jornada real validou expansão de1 para3 máquinas, cadastro/edição/exclusão em SQL e atualização do catálogo sem aguardar TTL. O menu de edição/exclusão do card usa o fluxo próprio do trial; formulário administrativo normal passou na matriz de seis combinações. SMTP/VM seguem simulados; o host público do teste foi somente metadado, sem conexão externa. Nova captura completa e inspeção das cinco imagens foram concluídas após isolar o cache Vite; `test:manual` e `manual:check-reviewed` repetidos. Evidências na frente `frontend-evidence.md` e `/tmp/na0068-live-resources-browser.log`.

## Revalidação de 24/10/2026 — NA-0068 / Degustação coexistente

Hosts e Terminal mantêm o procedimento normal. As notas explicam o laboratório pré-cadastrado, o prazo, os recursos configurados e a indisponibilidade de links JIT. O frontend evita consultas de agentes, túneis e JIT no perfil de teste, preservando as consultas normais. O menu apresenta o prazo e acesso à gestão da degustação.

Executados com Node 24.21.0 e dependências do lock: `manual:capture` no frontend isolado 5188, versão `dev` (`MANUAL_EXPECTED_VERSION=dev`), `test:manual` (18 testes e compilador), `test:terminal-experience:web` e `test:terminal-pty:real` com `top` e `htop` no SSH descartável local. A primeira captura falhou por expectativa de versão do próprio ensaio; a repetição com versão explícita passou. As cinco imagens foram inspecionadas para legibilidade, enquadramento e dados fictícios. Capturas e testes do manual simulam HTTP/WebSocket; o ensaio PTY usa gateway e SSH reais, sem certificar isolamento de VMs. O wrapper PTY agora fecha somente sua aba de teste após cada caso, evitando que a sessão anterior bloqueie o caso seguinte em tenants sem multi-connect.

Evidências locais: `/tmp/na0068-manual-capture.log`, `/tmp/na0068-manual-tests.log`, `/tmp/na0068-terminal-experience.json`, `/tmp/na0068-pty-real/top.json`, `/tmp/na0068-pty-real/htop.json`. Hashes de Hosts e Terminal recalculados por `loadManual()` após revisão do texto e da interface. Nenhuma captura ou alteração em produção.


## Revisão de 22/10/2026 — NA-0058 / Cadastro de hosts em abas

O capítulo Hosts passa a orientar cadastro e edição por Conexão, Acesso, Organização e Recursos, com Conexão como abertura padrão. Documenta navegação por teclado, preservação dos dados ao alternar abas, pasta pessoal versus acesso corporativo, recursos condicionados ao protocolo/permissão, teste TCP em RDP/VNC e recuperação de erros. O formulário foi observado nas capturas demonstrativas da frente; ações próprias de recursos continuam independentes do salvamento do cadastro.

Validações executadas no frontend isolado em `http://127.0.0.1:5178`, versão `dev`: `test:manual` (18 testes e duas verificações do compilador) e `manual:capture`, incluindo busca, ajuda contextual sem reconexão, versão, mobile, falhas de configuração, 60 estados de compartilhamento e dois ciclos de tenant. A regressão completa `test:terminal-experience:web` também passou em tema escuro, incluindo geometria mobile, foco, input, navegação de sessões e copiar/colar, sem erros de execução. As cinco capturas de `apps/frontend/public/manual-assets/` foram regeneradas e inspecionadas quanto à legibilidade, enquadramento e uso de dados fictícios. A primeira tentativa de captura encontrou uma falha de compilação transitória do formulário; a execução após sua correção passou.

Evidências locais: `/tmp/na0058-test-manual.log`, `/tmp/na0058-manual-capture.log`, `/tmp/na0058-terminal-experience.json`, `/tmp/nodeaccess-manual-capture-review.json`, `/tmp/nodeaccess-manual-capture-tenants.json` e `/tmp/nodeaccess-manual-review/`. HTTP/WebSocket são simulados; esta validação não equivale à homologação de conexões reais ou produção. Após revisão do procedimento e das evidências, o manifesto de Hosts foi atualizado em 22/10/2026 com o hash calculado por `loadManual()`, incluindo o componente de abas e seu tipo compartilhado. `manual:check-reviewed` passou para os cinco capítulos. O ajuste final de contraste do texto auxiliar no formulário escuro foi revalidado sem mudança no procedimento; o hash foi recalculado após esse CSS. As capturas do manual mostram a lista de Hosts, não afetada por esse ajuste. O polimento final de alinhamento de campos e transição entre abas foi inspecionado na captura `dark-1440-create-connection.png` da matriz `host-form-tabs-after-polish`; o CSS desativa a animação quando há preferência por movimento reduzido. O procedimento permanece válido, com hash recalculado e gate editorial repetido após esse polimento.

## Revalidação de 08/10/2026 — NA-0045 / Tailwind 4

Terminal e Compartilhamento mantêm os procedimentos existentes. A migração preserva os outlines acessíveis e corrige a sintaxe das colunas do painel de detalhes: com Tailwind 4, a vírgula entre colunas impedia o layout lateral e reduzia a altura útil do terminal. Cinco capturas demonstrativas regeneradas e inspecionadas com versão `dev`; o harness aguarda o aviso de configuração desaparecer antes de fotografar Hosts.

Validações: `manual:capture`, 60 estados do compartilhamento nos dois temas, dois ciclos de tenant sem reconexão, experiência do terminal, PTY real com top/htop em OpenSSH descartável, 18 testes do manual e dois do compilador, além do gate editorial. Revisão de texto preservada por não haver mudança nos procedimentos; hashes de Terminal e Compartilhamento atualizados após validar o comportamento. Evidências da etapa em `docs/changes/2026/10/NA-0045-frontend-build/`. Nenhuma implantação ou alteração no guacd.

## Uso e escopo

O manual fica em `/manual`, com cinco capítulos: Hosts, terminal, compartilhamento ao vivo, arquivos/SFTP e troca de tenant. Tem busca no conteúdo, exemplos, permissões, recuperação de erros, diagramas, capturas demonstrativas ampliáveis e impressão do capítulo. O conteúdo do piloto é em português; a interface informa essa condição quando outro idioma estiver selecionado.

Um administrador habilita o piloto em **Configurações do tenant → Manual e ajuda**. O padrão é desativado. O controle pertence ao tenant identificado na sessão, sem seleção de tenant por parâmetros fornecidos pelo navegador. Usuários comuns podem consultar a disponibilidade, mas não alterá-la. A mudança é auditada como `UPDATE_TENANT_MANUAL`.

Quando habilitado, o menu Manual e os ícones contextuais aparecem. Em Hosts e terminal, os acessos antigos de ajuda do piloto dão lugar ao manual; fora do piloto, a ajuda anterior continua disponível. Ajuda de campo e orientações de confirmação não foram removidas. Links contextuais abrem outra aba do navegador, preservando a sessão. O próprio manual mostra um estado indisponível quando desligado; o controle é de exibição de documentação genérica, não uma barreira para conteúdo confidencial.

A alteração passa a ser vista nos demais navegadores ao recarregar ou entrar novamente no tenant. Não há sondagem periódica no terminal. Falha na consulta do manual desabilita seus acessos e oferece nova tentativa na tela do manual; não dispara recuperação global da aplicação. Respostas atrasadas de outro tenant são descartadas. Em falha de confirmação de gravação, a interface consulta o estado atual para não afirmar indevidamente que houve rollback.

## Implantação

Aplicar a migração `apps/backend/prisma/migrations/20260924180000_add_tenant_manual_settings/migration.sql` pelo fluxo habitual de migrations. Ela cria a tabela de configuração, sem habilitar o piloto em tenants existentes. Frontend e backend devem ser entregues juntos. Esta implementação não foi publicada em produção nem ativada para clientes.

## Fonte e geração

- Fonte editorial: `docs/manual/*.md`.
- Mapa capítulo/implementação/data de revisão: `docs/manual/manifest.json`.
- Figuras: `apps/frontend/public/manual-assets/`.
- Compilação: `tools/manual/build.cjs`, integrado ao Vite. O compilador Markdown é dependência de desenvolvimento explícita e não precisa ser executado no navegador.
- Interface integrada: `apps/frontend/src/views/ManualView.vue` e `components/manual/`.
- Skill: `.agents/skills/nodeaccess-manual/SKILL.md`, vinculada pelo AGENTS.md aos fluxos mapeados.

A proposta inicial de um portal VitePress foi adaptada ao pedido de uma tela dentro do produto: o piloto usa Vue/Naive UI e a navegação já existentes, sem manter um segundo aplicativo de documentação. Os capítulos continuam em Markdown e podem alimentar um portal externo posteriormente.

## Versão em todo build

A versão do manual é a mesma variável `VITE_APP_VERSION` utilizada pelo frontend. No build Docker, `APP_VERSION` alimenta essa variável; o script de release já passa a versão da release. Builds locais sem uma versão explícita mostram `dev`, como a identificação existente do frontend. Não há número de versão fixado nos capítulos.

O build emite `manual-version.json` com versão, horário UTC da geração, hash do conteúdo/figuras e estado de revisão dos capítulos. A data de revisão editorial permanece separada da data do build: gerar uma imagem nova não equivale a revalidar todos os procedimentos. Os Markdown também são copiados para o pacote da release.

## Rotina de atualização

1. Durante a alteração do produto, a skill identifica os capítulos mapeados e atualiza o conteúdo afetado.
2. `npm run manual:capture` executa três cenários demonstrativos (manual, compartilhamento e troca de tenant). Só substitui as cinco capturas quando todos passam. Não usa produção nem dados reais.
3. Após revisar texto e imagens, atualizar `reviewedAt` e `reviewedSourceHash` no manifesto. O hash de referência vem de `loadManual()` e não deve ser avançado sem essa revisão.
4. `npm run manual:check-reviewed` acusa capítulos cuja implementação mudou desde a revisão. `npm run test:manual` valida geração, configuração e isolamento.
5. Cada build recompila o manual e sua versão. O workflow `.github/workflows/manual-pilot.yml` verifica a revisão, executa testes, gera capturas e disponibiliza evidências da execução como artefato.

A automação cobre geração, versão, capturas e detecção de desatualização. A skill orienta a atualização editorial durante o desenvolvimento; o build não inventa novos procedimentos nem publica texto gerado por IA sem revisão. Não foi configurada uma execução autônoma de IA com credenciais externas. O workflow foi criado no repositório; a execução remota depende do envio dessas alterações ao serviço de CI.

## Comandos de validação local

```sh
npm run test:manual
npm run manual:check-reviewed
# Servidor de teste separado, iniciado em apps/frontend:
VITE_APP_VERSION=9.8.7-manual-test npx vite --host 127.0.0.1 --port 5178
# Em outro terminal, na raiz:
FRONTEND_BASE=http://127.0.0.1:5178 npm run manual:capture
FRONTEND_BASE=http://127.0.0.1:5178 npm run test:terminal-experience:web
npm run typecheck -w apps/frontend
npm run typecheck -w apps/backend
```

`MANUAL_EXPECTED_VERSION` permite conferir outra versão no cenário de navegador. No CI, usa-se uma versão de teste vinculada ao commit. `PLAYWRIGHT_EXECUTABLE_PATH` permite usar o Chromium instalado pelo Playwright.

As capturas e os cenários usam HTTP/WebSocket simulados com Vue/xterm reais. Isso não equivale a homologação de uma instalação de produção. Não houve alteração de resize remoto, transporte SSH ou protocolo WebSocket nesta entrega.

## Evidências da validação local

- 18 testes de configuração, permissão, isolamento e estado do frontend aprovados, além das verificações de geração e versionamento do compilador.
- Playwright: ativação/desativação, ajuda contextual, busca, capítulos, responsividade, contraste, ampliação das figuras, recuperação de falhas e preservação da conexão do terminal.
- Impressão do guia de compartilhamento validada em PDF de três páginas, com diagrama, captura e conteúdo até o resultado esperado. As imagens são incorporadas antes da impressão.
- Compartilhamento: 60 estados de geometria, controle, falhas e recuperação nos dois temas, com o acesso ao manual habilitado.
- Troca de tenant: dois ciclos completos, preservando a sessão e restaurando a identidade original.
- Regressão `test:terminal-experience:web`, typechecks de frontend/backend e validação Prisma aprovadas.
- Build Docker do frontend concluído com `APP_VERSION=9.8.7-manual-test`; artefato contém os cinco capítulos revisados, as imagens e a mesma versão.

Os relatórios e imagens da execução ficam em `/tmp/nodeaccess-manual-review/` e nos arquivos `/tmp/nodeaccess-manual-capture-*.json`. No CI são disponibilizados como artefatos. Os cenários não acessaram produção.

## Revisão de 26/09/2026 — Destaques na barra superior

O capítulo Terminal descreve o botão Destaques na barra superior, foco de regras, busca, filtro de novas ocorrências e ocultação dos controles mantendo as cores. `TerminalPane.vue` passou a integrar os arquivos monitorados pelo capítulo. A captura do terminal mostra o painel aberto; as cinco capturas foram regeneradas e inspecionadas em ambiente demonstrativo.

Validações: typecheck do frontend; `test:manual` (18 testes e 2 verificações do compilador); `manual:capture` com a versão `terminal-highlights-toolbar`; regressão completa `test:terminal-experience:web` em temas claro/escuro, com controles por teclado, Escape, ocultação, mobile, geometria e atualização de cores. A rodada final usou frontend limpo em 5179. O teste de autocomplete passou a separar bytes de entrada de mensagens de controle, evitando falso negativo causado por ping entre teclas. Nenhuma alteração no transporte SSH, WebSocket ou lógica de resize remoto. Produção não foi acessada.

## Revisão de 28/09/2026 — Diagnóstico de acesso

Capítulo Terminal atualizado com etapa, causa, orientação, referência para suporte, falha de clipboard, recolhimento e reconexão manual. O manifesto também monitora o componente de diagnóstico e seu catálogo. Cinco capturas demonstrativas regeneradas e inspecionadas com versão `connection-diagnostic`; revisão editorial avançada após validar texto e comportamento.

Validações aprovadas: 20 testes da lógica de diagnóstico; 18 testes do manual e 2 do compilador; typecheck do frontend; `manual:capture` (incluindo 60 estados de compartilhamento e dois ciclos de tenant); regressão completa `test:terminal-experience:web`; cenários específicos com `CONNECTION_DIAGNOSTIC_REVIEW=1` em temas claro/escuro, desktop/mobile. Foram simulados sete códigos, interrupção de socket, falha de cópia, recolhimento, recuperação manual e saída normal. Relatórios `/tmp/nodeaccess-connection-diagnostic*.json` e `/tmp/nodeaccess-diagnostic-terminal-regression.json`. Não houve mudança de transporte/resize remoto nem acesso a produção.

## Revisão de 03/10/2026 — Correções SFTP

Capítulo SFTP atualizado com árvore recolhível, menu explícito de ações, navegação por teclado, recuperação de erro de listagem, proteção de leitura truncada e permissões de backup/restauração. As cinco capturas demonstrativas foram regeneradas e inspecionadas; a captura de SFTP aguarda conexão, controles disponíveis e término da transição da tela. O manifesto foi atualizado após essa revisão.

Validações: 218 testes unitários/regressões e seis testes opt-in com OpenSSH descartável; Playwright e Chromium CDP para SFTP, auditoria e configurações; 18 testes do manual e duas verificações do compilador; `manual:capture` com versão `dev`, 60 estados de compartilhamento e dois ciclos de tenant; regressão completa `test:terminal-experience:web`; typechecks de frontend/backend e `manual:check-reviewed`. Evidências e limites em [correções SFTP](reviews/2026-10-03-sftp-fixes.md). Não houve mudança de transporte/resize remoto, implantação ou acesso a produção.


## Revisão de 03/10/2026 — Utilitários de arquivos no terminal

Capítulos Terminal e SFTP descrevem entrada pelo menu, contexto reaproveitado, cópia de até 2 MiB, home da conta, conexão do destino, comando direto e editor pessoal Windows com salvamento automático, conflito, recuperação e limites. Manifesto SFTP monitora componente/serviço e núcleo de operações/observador do agente. Cinco capturas demonstrativas regeneradas e inspecionadas com versão dev; revisão editorial atualizada após validar fluxos e texto.

Validações: 52 testes backend/frontend, 16 do agente, oito testes reais com OpenSSH e protocolo de edição, sete cenários do editor no Windows mais interface do agente, Playwright/Chromium CDP de utilitários e regressões SFTP/auditoria/configurações, terminal completo e PTY real top/htop; 18 testes do manual e duas verificações do compilador; 60 estados de compartilhamento e dois ciclos de tenant; typechecks e lint dos arquivos centrais. Escopo e limites em [evidências de implementação](reviews/2026-10-03-terminal-file-utilities-implementation.md). Sem implantação ou acesso a produção.


## Revalidação — 2026-10-05 / NA-0038

Terminal: recuperação localizada do painel de arquivos com sessão SSH preservada. SFTP: quota preventiva do editor externo (20 backups por arquivo, 64 MiB reconhecidos na pasta, leitura limitada a 1.024 entradas); rascunhos e backups não são removidos automaticamente. Cinco capturas recertificadas com frontend local `engineering-hardening-local`, usando dados fictícios; imagens revisadas quanto à legibilidade e enquadramento. Harness do manual, 60 estados de compartilhamento e dois ciclos de tenant concluídos; `test:manual` e gate editorial passaram. Evidências em `docs/reviews/evidence/2026-10-05-engineering-hardening/` e reports de captura `/tmp/nodeaccess-manual-capture-*.json`.

Revalidação final NA-0038 (2026-10-05): Chromium confirma que falha de painel em segundo plano preserva o foco do terminal, retry por teclado recupera o FileManager sem nova conexão e timeout HTTP não recarrega a página. SFTP possui deadline por cinco minutos sem progresso. Capturas demonstrativas refeitas em frontend `engineering-hardening-local` e capítulos terminal/SFTP revisados após observar as telas. Evidências: `docs/reviews/evidence/2026-10-05-engineering-hardening/`; relatório: `docs/reviews/2026-10-05-engineering-hardening-implementation.md`.


## Revalidação — 2026-10-10 / NA-0054

Consolidação de stack e correções de lint: os procedimentos de Hosts, terminal,
compartilhamento, SFTP e troca de tenant permanecem válidos. Os ícones do terminal
agora são SVGs estáticos de um componente Vue; o manual renderiza apenas elementos
semânticos permitidos, sem HTML ativo. A versão continua injetada pelo build.

Executados em frontend local isolado (versão `na54-review`): experiência completa
do terminal, captura do manual, 60 estados de geometria/controle de compartilhamento
e dois ciclos de troca de tenant, sem reconexão. As cinco capturas demonstrativas
foram revistas quanto a legibilidade, enquadramento e ausência de dados reais.
Textos e permissões dos cinco capítulos foram revalidados antes de atualizar o
manifesto. O renderizador RichText passou oito grupos de verificações Chromium,
incluindo markup ativo/protocolos bloqueados, navegação e atualização reativa.

Evidências locais: `reports/NA-0054` no diretório operacional do workspace WSL;
artefatos definitivos por SHA e status de CI no PR #33. Não houve mudança funcional
de resize/transporte SSH nesta correção de lint; ensaio PTY real não foi repetido.
Homologação humana de release e implantação permanecem futuras.


## Revalidação — 2026-10-22 / NA-0059
Cards de acesso rápido compactados; capítulo Hosts explica relógio por hover, foco e toque, Esc e status ativo. QuickAccessHostCard.vue foi incluído no manifesto e seu hash foi atualizado após revisão de texto, capturas e testes.

Executados: typecheck frontend, lint do componente, regressão focada de cards em 1440/1024/390px, test:manual (2 Node + 18 Vitest), manual:capture com MANUAL_EXPECTED_VERSION=dev e manual:check-reviewed. Captura oficial validou manual, 60 estados de compartilhamento e dois ciclos de tenant sem reconexão; cinco imagens foram inspecionadas. Evidências adicionais dos cards: /tmp/nodeaccess-quick-access-after. Dados simulados, sem conexão com hosts reais.

Limitação: suíte completa de acessos recentes falhou na espera do erro de recuperação de pastas; a regressão focada dos cards passou. Não houve alteração de área útil do terminal nem transporte SSH.


### Ajuste complementar — 2026-10-22 / NA-0059
Relógio/data DD/MM após a pasta, tooltip com data por extenso, protocolo à direita e máscara _root_ → Raiz. Capítulo Hosts atualizado e hash recalculado após revisão. Reexecutados typecheck, lint, regressão focada em três larguras, test:manual (20 testes), manual:capture com versão dev. Capturas oficiais e novas capturas dos cards revisadas; evidências em /tmp/nodeaccess-quick-access-v2. Sem mudança no procedimento de conexão ou transporte.


### Correção de raiz — 2026-10-22 / NA-0059
Identificador real __root__ incluído na máscara Raiz, preservando _root_. Texto do capítulo revalidado sem mudança. Chromium sem cache confirmou antes/depois; regressão focada em três larguras, typecheck, lint, test:manual e manual:capture passaram. Cinco capturas oficiais e captura da raiz revisadas. Evidências: /tmp/nodeaccess-root-fix. Hash de Hosts atualizado após revisão.


### Ícones de protocolo — 2026-10-22 / NA-0059
Capítulo Hosts atualizado para SVG de SSH/RDP/Telnet/VNC antes do nome, tooltip e foco por teclado; selo inferior removido e sessão ativa preservada. HostProtocolIcon.vue incluído no manifesto. Typecheck, lint, regressão focada em três larguras/quatro protocolos, manual:capture e test:manual passaram. Cinco capturas oficiais e quatro cards de protocolo revisados. Evidências em /tmp/nodeaccess-protocol-icons. Hash atualizado após revisão.


### Posição do protocolo — 2026-10-22 / NA-0059
Ícone movido para logo após o nome, preservando tooltip e teclado. Texto de Hosts ajustado. Regressão focada em três larguras/quatro protocolos, lint, manual:capture e test:manual passaram; cinco capturas revisadas e hash atualizado. Evidências em /tmp/nodeaccess-protocol-right.


### Tooltips — 2026-10-22 / NA-0059
Revalidado capítulo Hosts sem mudar procedimento. Duplicação corrigida por estado único e remoção do title nativo nos gatilhos customizados; PointerEvent preserva toque, e largura respeita viewport. Regressão focada, lint e typecheck passaram. manual:capture e test:manual passaram antes do refinamento final de eventos/largura; imagens oficiais revisadas e ajustes finais confirmados pela regressão e captura mobile. Evidências em /tmp/nodeaccess-tooltip-fix; hash atualizado após revisão.


### Caminho de pastas — 2026-10-22 / NA-0059
Capítulo Hosts explica tooltip com Raiz → Banco de dados → Dbs e possibilidade de hierarquia parcial. Utilitário incluído no manifesto e hash revalidado após inspeção. Testes unitários (4), typecheck, lint, regressão focada incluindo árvores corporativa/pessoal e ancestrais ausentes, manual:capture e test:manual passaram. Cinco imagens oficiais e captura do fluxo revisadas. Evidências em /tmp/nodeaccess-folder-path.


### Protocolo no canto superior direito — 2026-10-22 / NA-0059
Capítulo Hosts atualizado para posição fixa no canto superior direito. Regressão focada em três larguras/quatro protocolos, lint, manual:capture e test:manual passaram. Cinco imagens oficiais e captura desktop revisadas; hash atualizado após revisão. Evidências em /tmp/nodeaccess-protocol-corner.


### 2026-10-22T20:27:22-03:00 — NA-0060 snippets e macros
Atualizado capítulo Terminal com editor de ações, Enter automático, espera literal/regex, timeout/cancelamento, fila, biblioteca/transferência e limitações do relatório do cliente. Fontes mapeadas ampliadas; hash editorial recalculado após revisão. manual:capture passou (manual, compartilhamento em 60 estados e tenant em dois ciclos); cinco PNGs demonstrativos inspecionados. test:manual passou (2 Node + 18 Vitest), terminal-experience:web passou, manual:check-reviewed passou. Playwright de snippets/editor/executor com fixtures passou; sem SSH/PTY real ou produção.

### 2026-10-23T00:50:34-03:00 — NA-0060 notificações de macros
Terminal documenta controle compacto e resultado temporário, sem histórico persistente sobre a sessão. test:manual, terminal-experience:web e manual:capture passaram; cinco PNGs revisados. Manifesto editorial Terminal atualizado após revisão. Captura usou MANUAL_EXPECTED_VERSION=dev; conexões simuladas, sem SSH real.

### 2026-10-23T00:58:28-03:00 — NA-0060 correção do formulário expect-send
Revalidado capítulo Terminal após correção do placeholder i18n, sem alteração de procedimento. test:manual e manual:capture passaram; cinco imagens revisadas. Playwright confirmou seleção/salvamento/reabertura e execução simulada. Manifesto recalculado após validação. Sem SSH real.

### 2026-10-23T08:15:38-03:00 — NA-0060 rodapé do formulário
Revalidação visual após unificar cor do rodapé Cancelar/Salvar com modal. Texto preservado; procedimento inalterado. test:manual/manual:capture passaram, cinco capturas inspecionadas. Hash Terminal atualizado após revisão; prints específicos desktop/mobile em /tmp/new-snippet-after-*.png.

### 2026-10-23T08:19:49-03:00 — Sugestão de preset do terminal
Manual atualizado: detecção usa plataforma do navegador; aplicar preset fecha/persiste sugestão. Simulação Windows/macOS/Linux, regressão terminal, test:manual e manual:capture passaram. Cinco imagens revisadas; hash editorial Terminal atualizado. Sem SSH real.


### 2026-10-23T08:35:46-03:00 — NA-0062 duplicação de host
Capítulo Hosts documenta origem/destino, ambos os menus, revisão do rascunho e limites de cópia. Macro mantém vínculo; links são cópias manuais; senha local/identidade/confiança/ACL específica não são copiadas. test:manual, manual:capture e manual:check-reviewed passaram; cinco capturas inspecionadas. Fonte host-duplicate.ts mapeada no manifesto e hash Hosts atualizado após revisão. Playwright de duplicação e regressão do formulário passaram com API simulada; sem cadastro em produção.

### 2026-10-23T08:56:38-03:00 — NA-0063 dashboard
Manual Hosts documenta acesso rápido do dashboard e mapeia DashboardView. manual:capture, test:manual, typecheck e regressão Playwright claro/escuro em 390/1024/1440 passaram. Cinco capturas do manual e capturas desktop/mobile do dashboard inspecionadas. Caminhos, tooltips, ACL e fallback simulados; sem SSH real. Hash editorial Hosts atualizado após revisão.

### 2026-10-23T11:43:23-03:00 — NA-0060 consolidação de macros
Capítulo Terminal atualizado para modelos, passos recolhíveis, amostra por espera, menu Mais ações, formatos anteriores e rascunho em memória. Cinco capturas do manual e capturas editor/biblioteca claro/escuro revisadas. manual:capture, test:manual e test:terminal-experience:web passaram. Playwright editor/executor, 66 testes específicos, suíte geral e MySQL descartável passaram. Ensaio OpenSSH/PTY descartável passou diretamente com MacroRunner; não certifica gateway/Vault/browser juntos. Hash editorial Terminal atualizado após revisão; sem publicação.

### 2026-10-23T14:50:58-03:00 — NA-0065 consulta rápida de IA
Terminal documenta @ia/@ai digitados, pergunta, escolha e inserção sem Enter, execução explícita e contexto separado. manual:capture (dev), test:manual e manual:check-reviewed passaram; cinco PNGs oficiais e capturas da consulta inspecionados. Playwright claro/escuro em três larguras, regressão terminal, typechecks e build passaram. Hash Terminal atualizado após revisão. Provider/SSH simulados; sem publicação.

### 2026-10-23T15:23:06-03:00 — NA-0065 pergunta junto ao cursor
Manual Terminal atualizado para foco automático, pergunta local, alternativas com ↑/↓, Enter de escolha separado da execução e @ia-ass/@ai-ass para análise contextual. manual:capture (dev), test:manual e manual:check-reviewed passaram; cinco imagens oficiais e capturas claro/escuro desktop/mobile inspecionadas. Regresão terminal e Playwright de IA passaram. Manifesto inclui contrato de alternativas e normalização; hash Terminal atualizado após revisão. Build/typechecks sem erro; sem provider/SSH real ou publicação.

### 2026-10-23T15:32:20-03:00 — NA-0065 motivos de recusa da IA
Manual Terminal distingue formato, bloqueio, aprovação e inserção não autorizada; documenta revisão da resposta e normalização de Markdown de uma linha. manual:capture (dev), test:manual e regressão terminal passaram; cinco capturas oficiais inspecionadas. Playwright validou motivos/conteúdo recusado. Teste com Ollama local passou pelo serviço e policy usando host de teste; sem SSH real. Hash editorial atualizado após revisão.

### 2026-10-23T15:59:02-03:00 — NA-0065 confiabilidade de consulta e assistente
Manual Terminal documenta erro/retry, cancelamento, rascunho, dica de atalhos, contexto explícito limitado e revisão conservadora por plataforma remota. manual:capture (dev), test:manual e regressão terminal passaram; cinco capturas oficiais e contexto desktop/mobile revisados. Ajuste final de contraste validado pelo Playwright claro. Manifesto ampliado e hash Terminal atualizado após revisão. Testes de HTTP descartável e modelo Ollama local sem comandos SSH; adapters externos simulados.

### 2026-10-23T16:44:34-03:00 — Revalidação da diversidade no @ia
Manual Terminal esclarece recomendação principal, alternativas úteis e situações de opção única. manual:capture (dev), test:manual (18 Vitest e verificações Node) e manual:check-reviewed passaram; cinco imagens demonstrativas inspecionadas. Hash editorial permanece atual; alteração localizada nas instruções backend não modifica fontes mapeadas. Teste real de portas confirmou pelo menos duas opções aprovadas pela política. Capturas usam fixtures; nenhum comando SSH executado.

### 2026-10-23T17:25:54-03:00 — NA-0066 importação Royal TS\nHosts documenta exportação CSV Royal TS, cabeçalhos, protocolo, hierarquia opcional, consentimento de credenciais e recuperação de erros. Parser/detecção/modal/contrato mapeados; hash Hosts atualizado após revisão. manual:capture dev, test:manual (2 Node + 18 Vitest), manual:check-reviewed e simulações Playwright passaram. Cinco capturas oficiais e nova aba em desktop/mobile revisadas. Fixtures sintéticas e API simulada; sem Royal TS instalado, importação em banco real ou SSH.\n
### 2026-10-24T14:43:31-03:00 — NA-0069 integração final
Hosts e Terminal revalidados após integração e formatação/tipagem exigida pelo CI. Procedimentos de duplicação, importação Royal TS, acesso rápido, macros e IA preservados; Terminal esclarece biblioteca somente leitura no trial. A atualização de ACL em pasta recarrega o bootstrap, sem mudar o procedimento. Cinco capturas de `manual:capture` dev já aprovadas e inspecionadas permanecem representativas; a formatação posterior não altera a renderização. Regressões de navegador normal/trial, macros, IA claro/escuro e terminal passaram; jornada local com SQL/API/MFA/SSH/SFTP e PTY top/htop passou. Revisor independente confirmou acesso recente completo em Vite frio após o ajuste de ACL. Hashes de Hosts/Terminal recalculados somente após essa revalidação. SMTP e provisionador simulados na jornada local; SSH descartável não comprova isolamento de VM real. Resultados em `docs/changes/2026/10/NA-0069-release-integration/frontend-evidence.md`.

### 2026-10-24T23:47:00-03:00 — NA-0073 nomenclatura do teste
Hosts e Terminal usam “teste” em vez de “degustação”, acompanhando menu, painel de laboratório e auditoria. Procedimentos, permissões, quota e prazo permanecem iguais. Alterações Vue limitadas a seis rótulos nos mesmos elementos: sem CSS, geometria útil do terminal, resize ou transporte. Não se justificou novo PTY por essa troca textual; a captura obrigatória verificou ajuda sem reconexão, compartilhamento e retorno entre tenants.

`test:manual` passou (2 testes Node e 18 Vitest). `manual:capture` passou em preview local frio5274, versão esperada2.1.0: cinco capítulos, piloto desligado por padrão, controles administrativos, ajuda integrada, mobile e falhas/retry; compartilhamento60 estados nos dois temas; troca tenant2 ciclos com sessão preservada e sem reconexão. Cinco PNGs demonstrativos foram inspecionados quanto a leitura/enquadramento; quatro diferiram dos arquivos anteriores. Fixtures sintéticas, API/SSH simulados, nenhuma captura ou conexão de produção. Duas tentativas anteriores não foram consideradas prova: versão esperada padrão incompatível e timeout no popup do preview compartilhado; a execução fria completa terminou com exit0. Hash Hosts recalculado por `loadManual()` somente após revisão; Terminal revalidado com hash de fonte inalterado. Lint dos três componentes passou. `manual:check-reviewed` executado após atualização do manifesto.

### 2026-10-25T22:43:21-03:00 — NA-0074 tenant de teste completo
Hosts diferencia o perfil completo, com cadastro e menus normais sujeitos a permissões/cotas, do perfil guiado legado. Recursos e limites ficam em seção recolhível; a preparação usa status real com consulta automática e atualização manual. Hosts demo permanecem gerenciados pelo sistema. Terminal distingue ferramentas normais do perfil completo das restrições guiadas. Prazo no menu recebe destaque dentro da janela configurada, sem acrescentar faixa à área útil do terminal.

Baseline frontend102 testes; após implementação105 passaram. `test:terminal-experience:web` passou tanto com tenant normal como com perfil full explícito. Browser Hosts full passou8cenários; painel guided/full passou390/768/1440 incluindo consulta automática e recuperação de erro. `manual:capture` passou em preview5275 com versão explícita2.1.0: ajuda, compartilhamento60estados e troca de tenant2ciclos sem reconexão. Cinco PNGs demonstrativos foram inspecionados e atualizados; não representam produção. `test:manual` passou (2Node+18Vitest). API/SSH/infraestrutura desses harnesses são simulados; não comprovam provisionamento, transporte remoto ou integração externa. Não houve alteração de resize/transporte; PTY real não foi executado nesta validação frontend. Hashes Hosts/Terminal recalculados por `loadManual()` após revisão; arquivos comuns da experiência e menu foram mapeados. Revisão independente e gates globais permanecem separados.

Complemento da mesma revisão: flags explicitamente desligadas no full ocultam snippets/túneis e bloqueiam o atalho; a presença não consulta túneis desabilitados.106 testes frontend passaram; browser dirigido confirmou os dois recursos ocultos e atalho bloqueado. Terminal normal/full e manual:capture foram repetidos após esses gates, com sucesso; as cinco imagens finais foram novamente inspecionadas. Onboarding6variações passou, incluindo matriz administrativa full e preservação de perfil salvo. Limites de IA foram acrescentados ao formulário administrativo conforme contrato backend (padrões100 solicitações e1 simultânea, sem alterar valor persistido existente). Esses ensaios continuam sintéticos; revisão backend independente é registrada separadamente pelo responsável da frente.

### 2026-10-28T09:01:44-03:00 — NA-0079 Hosts, disponibilidade e dashboard

Manual de Hosts atualizado para ícones acessíveis, disponibilidade de Agent/conector, conexão pelo dashboard e investigação de atenção/auditoria. Mapeados novos helpers, indicador e HostDashboard no manifesto. `manual:capture` passou em frontend local5284 com versão2.1.0: cinco capítulos, ajuda, compartilhamento60estados e troca de tenant. Cinco PNGs sintéticos inspecionados quanto a enquadramento/leitura; nenhuma captura de produção. `test:manual` passou (2Node+18Vitest), `test:terminal-experience:web` passou. Browser Hosts quatro cenários mobile/desktop cobriu rota obrigatória, DIRECT/AUTO, ACL, erro/retry e nova invalidação do cache após503; essa última correção não altera geometria. Hash de Hosts recalculado por `loadManual()` depois da revisão; `manual:check-reviewed` passou para os cinco capítulos. Transporte/resize não foram alterados; não se executou PTYSSH como parte desta revisão editorial. Reprodução de Ctrl+R em BashPTY local consta nas evidências NA0079.

### 2026-11-03 — NA-0087 / revisão Sonar frontend

Revalidados Hosts, terminal e tenants no worktree `/tmp/nodeaccess-NA-0087`, base `3aa5513789d63ef24b3e268c5f2077fde7db616e`. Texto mantido: os procedimentos não mudaram. Ajustes tratam associação acessível, papel do indicador de acesso e varreduras de texto; nenhum transporte/resize remoto foi alterado.

`manual:capture` passou com frontend local 5197 e `MANUAL_EXPECTED_VERSION=dev`: ajuda, busca, mobile, falha/retry, compartilhamento e retorno de tenant sem reconexão. Cinco PNGs reais da simulação foram revistos (legibilidade, enquadramento e ausência de dados reais); `test:manual` passou (Node TAP e 18 testes Vitest). `test:terminal-experience:web` e fluxo de licenças desktop/mobile passaram. Hashes editoriais dos três capítulos atualizados após revisão; nenhuma homologação humana ou publicação foi inferida.

### 2026-11-03 — NA-0113 / saneamento de lint frontend

Capítulo terminal relido e revalidado no worktree `/tmp/nodeaccess-NA-0113`, base `47f06b51e693d91f5ed724b7b86e5362af75bc35`. Texto mantido: as alterações de tipos dos helpers geram JavaScript idêntico e não mudam procedimentos. Terminal experience completo e plataforma/licença desktop/mobile passaram. `manual:capture` passou em Vite isolado5198 com `MANUAL_EXPECTED_VERSION=dev`, após corrigir a expectativa de versão do primeiro ensaio; validou ajuda, busca, mobile, erros/retry, compartilhamento e retorno de tenant sem reconexão. Cinco imagens demonstrativas reais da simulação revistas por legibilidade e enquadramento, sem dados de produção. Hash editorial terminal atualizado por `loadManual()` após evidências; `manual:check-reviewed` passou. Nenhum transporte/resize remoto alterado; PTYreal não aplicável. Integração/publicação e homologação humana não inferidas.


## NA-0148 — 2026-11-04

Revalidados Hosts (IPv6 completo e feedback parcial) e Terminal (modo texto somente leitura com foco visível). Execução em /tmp/nodeaccess-NA-0148, Vite5198 versão dev, Chromium1234; manual:capture passou após versão esperada explícita, cinco imagens abertas e revisadas. test:manual:2Node+18Vitest PASS; manual:check-reviewed:5 capítulos PASS. Terminal web completo PASS com geometria invariável do modo texto. API/SSH simulados; sem homologação humana ou leitor de tela real. Hashes hosts/terminal atualizados após revisão; integração com NA0147 exige recalcular hash combinado.


## NA-0093 — revisão integrada NA-0147 + NA-0148 — 2026-11-04T13:36:15.554Z

Fontes congeladas em /tmp/nodeaccess-NA-0093 após integração das duas frentes. Vite local5310, versão dev, Nodev24.22.1, Chromium1234 e dados de demonstração. manual:capture passou (ajuda/busca/mobile/erro-retry,60 estados de geometria/compartilhamento,2 ciclos tenant com sessão restaurada sem reconexão). Cinco PNGs foram abertos e revisados: legibilidade, enquadramento e controles preservados, nenhum dado de produção. test:manual passou:2 testes Node+18Vitest. Hashes dos arquivos mapeados permaneceram iguais antes/depois da captura; somente o hash editorial terminal precisava atualização, aplicada após revisão. Texto combinado dos capítulos Hosts/Terminal conferido, sem nova edição de procedimento. Nenhuma fonte de produto, build ou scanner alterado/executado por esta validação. API/SSH simulados; sem homologação humana ou leitor de tela formal. Registros privados: /tmp/NA0093-integrated-manual-{capture,tests,reviewed}.log e /tmp/NA0093-integrated-manual-summary.json.

manual:check-reviewed final passou nos cinco capítulos após a atualização editorial.

### 2026-11-04T11:22:45-03:00 — NA0093 integração final dos destaques

Ran: nova captura conjunta após rótulo visível de pausa NA0147 (53d136fbb), cinco imagens abertas/revisadas pela raiz; 2 contratos Node e18 Vitest manual PASS, check-reviewed cinco capítulos PASS. Apenas hash editorial do terminal atualizado após validação. API/SSH simulados; prints são demonstrações, não homologação humana nem teste de produção.

## Revalidação NA-0172 — 06/11/2026

Entrada Central de Segurança adicionada junto ao Manual sem alterar seus procedimentos. Captura em /tmp/nodeaccess-NA-0172 com frontendlocal:cinco fluxos/capturas aprovados e imagens revisadas. Primeira tentativa usou versãoesperada diferente do servidor; repetição com MANUAL_EXPECTED_VERSION=dev PASS, sem mudar asserção. test:manual2Node+18Vitest e manual:check-reviewed5capítulosPASS. Somente Hosts referenciaAppLayout e recebeu novo hash/data após revisão; texto mantido. Evidência do candidato, não execução na pasta principal nem homologação humana.

## NA-0084 — Histórico de frente não integrada: revalidação local em 2026-10-30T12:07:20-03:00

Novo capítulo integrado de passagem de pendências e notificações; Hosts referencia o procedimento. Seis capítulos revisados, testes do manual (2 Node + 18 Vitest), manual:capture e manual:check-reviewed passaram. Capturas desktop/mobile, navegação de teclado, erro/retry, retorno sem reconexão e regressão completa terminal validados no checkout NA-0084. [Evidências](changes/2026/10/NA-0084-shift-handover/test-results.md). Não equivale a homologação humana.

## NA-0084 — Histórico de frente não integrada: evolução do quadro (2026-10-30T14:35:29-03:00)

Capítulos Hosts e Plantão revalidados, com prazos, filtros, concessões de leitura, quadro, CSV, lembretes e resumos dos dashboards. Manual:capture, test:manual e regressão terminal passaram; seis capítulos com hash editorial vigente. Capturas demonstrativas revisadas e vinte capturas do fluxo disponíveis no [roteiro](changes/2026/10/NA-0084-shift-handover/evolution-ux.md). Validação visual técnica não é homologação humana.

## 2026-10-30 — NA-0084: consulta de plantão no terminal (frente não integrada)

Atualizados capítulos terminal/handover e mapeamento de fontes; captura demonstrativa executada, cinco imagens revisadas, test:manual (2Node+18Vitest) e regressão terminal PASS. Revisão editorial dos dois capítulos com hash calculado por loadManual; manual:check-reviewed PASS. Revisão visual independente: PASS_WITH_WARNINGS. Novos12prints sem bloqueios funcionais; pequena faixa de texto junto ao cabeçalho sticky é cosmética. Capturas gerais do manual têm ressalvas preexistentes de fixture: hosts mostra1no cabeçalho e237na paginação; sharing contém textos técnicos do harness. Capítulos terminal/handover revisados; gate editorial PASS não representa eliminação dessas ressalvas nem homologação humana. [Evidências](changes/2026/10/NA-0084-shift-handover/terminal-indicator-test-results.md).

## NA-0171 — Histórico da PR62 não integrada — 2026-11-05T11:24:32.375586-03:00

Revalidado o capítulo SFTP após mudança do carregamento Monaco para assets locais com CSP de nonce. Procedimento mantido: abrir, revisar, salvar e recuperar falhas. Ran: manual:capture contra Nginx real127.0.0.1:18171/builddev, cinco capturas abertas e revisadas (Hosts, Terminal, SFTP, Tenants, Compartilhamento); legibilidade e enquadramento preservados. test:manual aprovado (2 contratosNode e18Vitest); manual:check-reviewed aprovado nos cinco capítulos após atualizar apenas hash/data editorial SFTP. Lifecycle com Monaco real validou erros503/502/403, conflito409, transporte indisponível e escrita atrasada sem perda de rascunho/SSH. Terminal completo sob CSP aprovado. Dados/API/SSH simulados; sem homologação humana, produção ou validação formal com leitor de tela. Primeira captura reprovou versão esperada padrão; repetida com MANUAL_EXPECTED_VERSION=dev conferido no build, sem alterar asserção. Evidências privadas /tmp/NA0171-manual-*.log. Fonte validada no worktree /tmp/nodeaccess-NA-0171, base745253d1e com alterações de trabalho; gates no SHA final ainda pendentes.

### 2026-11-05T12:16:02.601801-03:00 — NA-0171 revalidação final
Após ajuste de tipagem do modal e carregamento efetivamente sob demanda, manual:capture repetido contra build final: aprovado. Tenants manteve PNG idêntico; demais quatro capturas reabertas e revisadas, sem regressão visual. Hash/data SFTP recalculados somente após essa validação; manual:check-reviewed cinco capítulos aprovado.

### NA-0172 — revalidação após ajuste de âncoras
Em 06/11/2026, o layout passou a preservar a instância da Central em mudanças de fragmento. O procedimento de Hosts permaneceu igual. Ran: cinco capturas demonstrativas revisadas, 2 testes Node +18 Vitest e cinco capítulos com revisão atual aprovados; apenas hash editorial de Hosts atualizado por depender de AppLayout. Capturas preservam marcas e contagens de fixtures, não são dados de uso real. Não houve mudança de área útil/resize/transporte do terminal; regressão completa integra a validação Sonar da frente.


## NA-0174 — identidade SSH e revogação (15/11/2026)

Hosts e SFTP passam a explicar confiança do bastion, regularização do Host de origem e
transferências interrompidas sem rollback automático do arquivo parcial. Adicionadas fontes
backend relevantes ao manifesto para detectar mudanças futuras nesses contratos.
Ran: manual:capture com VITE_APP_VERSION/MANUAL_EXPECTED_VERSION=NA-0174-candidate,
Chromium1248 e frontend isolado. Cinco capturas revisadas visualmente, legíveis e com dados
sintéticos; preservam marcas/contagens das fixtures. Compartilhamento60 estados e retorno
de tenant2ciclos PASS, sem reconexão. Primeira tentativa falhou por shared não compilado;
outra falhou aguardando o controle de configurações; diagnóstico seguinte encontrou versão esperada
não configurada. Builds/configuração corrigidos, asserções preservadas. Não houve alteração
de interface ou procedimento dos demais três capítulos. Hash/data Hosts/SFTP atualizados
após captura/revisão. PTY real da aplicação/SSH descartáveis também PASS top/htop; evidência
da frente NA-0174. Não representa homologação humana nem execução em produção.

## NA-0184 — confirmação do cofre por método de login (19/11/2026)
Capítulo **hosts**, seção "Revelar ou copiar uma senha": requisitos e passo 2 atualizados (local/LDAP com senha + TOTP; OIDC/Google com **Confirmar no provedor de login** e TOTP quando pedido; break-glass nunca destrava), tolerância de foco durante a confirmação no provedor e novas recuperações (pop-up bloqueado, confirmação não concluída). Validado por testes do painel e do serviço do cofre, teste real no navegador (`npm run test:vault:frontend`) e Keycloak real. `npm run test:manual` PASS. Capturas não refeitas: o painel do login local não mudou e o botão do provedor só aparece para sessões SSO; não há captura do diálogo do cofre no conjunto demonstrativo. `reviewedSourceHash` atualizado pelo `loadManual()` após a revisão do texto.


## NA-0183 — extensão VaultNAccess, fatia E1 (20/11/2026)
Capítulo **hosts**: nova seção "Conectar a extensão do navegador (piloto)" (requisitos: recurso ligado pelo operador, permissão **Usar extensão** por dois gestores, HTTPS/TOTP/confirmação do método; procedimento de conexão com conferência do código do dispositivo entre portal e extensão; validade de 30 minutos sem renovação e cortes por logout, permissão, dispositivo ou mudança de política; lista **dispositivos conectados** com **Revogar**; recuperações). A frase que dizia que a extensão não fazia parte da entrega foi ajustada. Fontes da página de consentimento, da lista de dispositivos e dos helpers adicionadas ao manifesto.
Ran: testes de componente da página de consentimento e da lista de dispositivos, `test:extension:web` (Chromium real com a extensão desempacotada contra portal simulado em HTTPS local), `npm run test:manual` e `npm run manual:check-reviewed`. Capturas não refeitas: `hosts.png` mostra a lista de Hosts, que não mudou, e não há captura do cofre nem da página de consentimento. Não representa homologação humana nem execução contra o backend real no navegador.

21/11/2026: capítulo **hosts** ganhou "Conceder permissões do cofre (gestores)" (seção só para gestores; propor e aprovar por gestores distintos em até 2 minutos; confirmação de 1 minuto por ação; cada aprovação bloqueia o cofre para todos; retirar **Usar extensão** desconecta os dispositivos). Fontes `VaultAdministration.vue` e `useVaultProviderStepUp.ts` adicionadas ao manifesto. Ran: testes de componente da seção e do serviço, `test:vault:real`, `test:vault:frontend`, `npm run test:manual` e `npm run manual:check-reviewed`. Sem captura nova; não representa homologação humana.

23/11/2026 (NA-0188): capítulo **hosts** — "Conceder permissões do cofre (gestores)" passa a cobrir **Gestor do cofre** como permissão por usuário (dois gestores; ninguém altera a própria gestão; admin/superadmin não promovem sozinhos), os avisos de pendência (**Usuários** com **Revisar** e aviso no VaultNAccess), a etiqueta **Gestor do cofre**, botões desabilitados quando não há terceiro gestor e a mensagem "Nenhum outro gestor poderia aprovar"; nova seção "Validade das propostas (gestores)" (2 min a 24 h). Ran: testes de componente/serviço/view, `test:vault:real`, `test:vault:frontend`, novo `test:vault-administration:web` (Chromium HTTPS com quatro pessoas sintéticas; capturas privadas revisadas), `npm run test:manual` e `npm run manual:check-reviewed`. Sem captura pública nova; não representa homologação humana.

23/11/2026 (NA-0191): capítulo **hosts** — recuperação "Não foi possível confirmar sua identidade" (senha ou código do autenticador da conta conectada não conferiram; vale também na página de conexão da extensão), separada de "Acesso negado". Ran: testes de transporte/componentes, `test:vault:frontend` (senha errada mostra a mensagem nova), `npm run manual:check-reviewed`. Sem captura nova; não representa homologação humana.

23/11/2026 (NA-0192): capítulo **hosts**, seção da extensão — busca enquanto digita, atalhos (**Alt+Shift+V**, **/**, **↑/↓**, **Enter**, **Esc**) e idioma do portal. Ran: testes da extensão e da página de conexão, `test:extension:web` (teclado, busca ao digitar e idioma no Chromium real), `npm run manual:check-reviewed`. Sem captura nova; não representa homologação humana.

23/11/2026 (NA-0193): capítulo **hosts**, seção da extensão — navegador confiável por 7 dias após a autorização pelo portal: reconexão automática enquanto o login do portal estiver ativo, **Código do autenticador** quando não estiver, e o que encerra a confiança. Ran: testes do serviço/rotas/MySQL real, da extensão e `test:extension:web` (reconexão automática, por código, código errado e **Desconectar** no Chromium real), `npm run manual:check-reviewed`. Sem captura nova; não representa homologação humana.

23/11/2026 (NA-0194): capítulo **hosts**, seção da extensão — cartão **Instalar a extensão VaultNAccess** (versão, ID, SHA-256, **Baixar pacote**, passo a passo) e política de instalação gerenciada para administradores; fonte `ExtensionInstall.vue` adicionada ao manifesto. Ran: teste do cartão, empacotador (`node --test`), `test:extension-package:web`, `npm run manual:check-reviewed`. Sem captura nova; não representa homologação humana.

### NA-0201 UX — 2026-11-24

Validação local de formulário evita redigitação de material em erro anterior ao envio. Capítulo Hosts atualizado; Chromium extensão 46 checks PASS, manual:capture PASS (cinco imagens revistas), test:manual 2 Node + 18 Vitest PASS. Hash atualizado após revisão. Artefatos .tmp/NA-0201/ux-browser e ux-manual-*.log. Sonar bloqueado no preflight.

### NA-0203 retomada — 2026-11-24

Capítulo Hosts explica retomada de item/ação após confirmação no portal por até dois minutos, reconsulta de ACL, clique explícito e Verificar em falha transitória. manual:capture PASS, cinco imagens revistas; test:manual 2 Node + 18 Vitest PASS. Hash editorial atualizado após revisão do texto e das evidências. Evidências .tmp/NA-0203/manual-*.log. Sonar bloqueado no preflight.

### NA-0203 hosts associados — 2026-11-24

Hosts/Secret/PEM: consulta sob gesto, lista de nomes autorizados, paginação sem total oculto e abertura no portal. manual:capture PASS, cinco imagens revistas; test:manual 2 Node + 18 Vitest PASS. Mapeadas fontes backend de ACL e adaptador; hash revisado após validação. Chromium hosts-browser-final 52 checks PASS, incluindo nome longo e item pessoal visível após correção flex. Evidências .tmp/NA-0203/hosts-*.log e hosts-browser-final/result.json. Sonar segue bloqueado.

### NA-0203 — Sites, preenchimento piloto e conexão integrada — 2026-11-24

Atualizados procedimentos de Secrets compartilhados, cadastro/edição de sites, concessão independente de fill, diagnóstico e link de conexão consumido uma vez. Links de sites já registrados nos hosts são reconhecidos por origem HTTPS exata sob ACL existente. Mobile NA-0202 integrado. manual:capture PASS (incluindo geometria/compartilhamento/retorno de tenant), cinco imagens revistas visualmente: legíveis, destinos sintéticos e enquadramento preservado. test:manual PASS: 2 testes Node + 18 Vitest. Capturas adicionais reais do popup em .tmp/NA-0203/sites-browser/run-CEpjzc revistas, 28 checks PASS com manifesto de produção; formulário não enviado automaticamente. Hash do capítulo hosts recalculado após revisão; demais capítulos revalidados sem alteração de procedimento. Sonar/homologação Windows Hello/pentest seguem pendentes, sem publicação. Evidências .tmp/NA-0203/program-manual-*.log.

Revalidação final NA-0203: motivos mobile descritos junto ao nome; contraste claro/escuro e mobile/desktop do portal validados em 40 checks, popup final em 28 checks (run-Li1SdN). Harnesses HTTPS administração administration-8JHGFO e frontend frontend-VfWaeW PASS, incluindo regressão terminal. Ajustes finais de input-props, tema e estado de preenchimento não alteram os procedimentos capturados. Cinco capturas anteriores revistas; hash hosts recalculado após estas evidências e congelamento do código. Metadados editoriais atualizados depois dos fingerprints dos harnesses, sem alegar identidade do manifesto com o snapshot anterior.

### NA-0203 — Robustez da extensão e gestão do cofre — 2026-11-24

Revisados procedimentos: administrador não equivale a gestor, indicação/dupla aprovação, ativação inicial pelo operador, política+concessão+item, limite de login em etapas, descarte após mudança de identidade, retry de paginação e foco de teclado. Geração persistente adicionada ao mapeamento hosts; revisão baseada em SQL72PASS, matriz95 checks/21 cenários e admin14cenários PASS. manual:capture PASS no servidor isolado versão NA0203-hardening, incluindo60estados geométricos e retorno de tenant sem reconexão. Cinco imagens revistas: destinos sintéticos, legibilidade e enquadramento preservados; demais capítulos revalidados sem mudar procedimento. Projeção do manual agora publica apenas campos da UI; hashes/caminhos internos ficam no processo editorial. Teste Node3PASS e revisão independente estática PASS. Manifesto atualizado depois das evidências; test:manual/manual:check-reviewed registrados no log final. Sem homologação Windows Hello físico, Sonar aprovado ou pentest.

### NA-0203 — Revalidação após correção de remount em Hosts — 2026-11-24T21:23:37-03:00

Após a correção da chave de conteúdo de Hosts pelo main (consumo de `connect` sem desmontar a conexão em andamento), captura local versão `NA0203-hardening` PASS no servidor isolado: cinco capítulos, 60 estados de geometria e dois ciclos de tenant sem reconexão. Cinco imagens revistas: dados sintéticos e ações legíveis; o painel de Destaques no terminal é intencional no roteiro, e o aviso transitório de atualização em tenants fica acima da tabela, sem encobrir Gerenciar ou as demais ações. Nenhuma imagem foi mascarada.

Somente Hosts estava stale: `reviewedSourceHash` atualizado para `30c9dee8b5974938ff9f9a2e912e7320c21c6a61b1d12021925329e98bbd54d5` após captura/revisão; demais hashes e datas editoriais preservados. `test:manual`: 3 Node + 18 Vitest PASS; `manual:check-reviewed`: 5 capítulos PASS; build frontend com versão explícita PASS; scan do bundle PASS em 158 arquivos JS. Avisos de tamanho de chunks e anotações de dependências permanecem.

Tentativas anteriores falharam na montagem do terminal e importação dinâmica de Hosts. O diagnóstico posterior registrou `ERR_NETWORK_CHANGED` em módulos no ambiente, sem HTTP 500 de transformação Vite; não comprova a causa das tentativas anteriores. Asserções e prazos não foram relaxados; nenhuma produção foi alterada nesta revalidação. Evidências em `.tmp/NA-0203/`: `hardening-manual-isolated-capture.log`, `manual-post-remount-tests.log`, `manual-post-remount-reviewed.log`, `manual-post-remount-build.log`, `manual-post-remount-bundle.log` e `manual-post-remount-hashes.json`. Sonar permanece bloqueado conforme fechamento do main; sem alegação de homologação.

### NA-0203 — Assistência de sites e continuidade de edição — 2026-11-24

Atualizados os seis procedimentos em Hosts: sugestões opcionais por 120 segundos, revisão de captura sem presumir sucesso do login/troca, preenchimento em duas etapas com gestos separados, gerador de 8–128 caracteres e classes, favoritos/recentes limitados aos itens autorizados carregados e rascunho transitório durante confirmação no portal com salvamento final explícito. Mapeados oito helpers de produção de core/adapters; nenhuma produção ou roadmap foi alterada nesta tarefa.

`manual:capture` PASS no servidor isolado `NA0203-adoption`, porta efêmera, cache/env privados: cinco capítulos, 60 estados de geometria e dois ciclos de tenant sem reconexão. As cinco capturas foram revistas: dados sintéticos, enquadramento e ações legíveis; o painel Destaques aberto no terminal integra o roteiro. Demais capítulos revalidados sem mudança de procedimento. `test:manual`: 3 Node + 18 Vitest PASS.

Revisão de Hosts avançada somente após captura/revisão e evidência final independente de adoção: `.tmp/NA-0203/adoption-browser/run-Vt1yie/result.json`, 31 verificações/5 seções PASS, fontes estáveis e cleanup confirmado. Hash de Hosts: `e885ed99922c8a301bd9d10e95f6436456b20d97b75e273b3c37d07f312fbd9e`; demais hashes/datas preservados. `manual:check-reviewed`: 5 capítulos atuais. Evidências locais: `.tmp/NA-0203/adoption-manual-{capture,tests,reviewed}.log` e `adoption-manual-hashes.json`.

A validação é sintética; não constitui homologação de Windows Hello físico, pentest com senhas reais ou aprovação Sonar. O cenário de confirmação no portal não prova aceitação de login ou troca de senha por um site externo.

Build frontend `NA0203-adoption` PASS (`vue-tsc` e Vite); scan do bundle PASS em 159 arquivos JavaScript, sem hashes/caminhos internos mapeados do manual, versão explícita e cinco capítulos atuais. Avisos de chunks grandes e anotações de dependências permanecem; nenhum limite foi alterado. Logs `adoption-manual-build.log` e `adoption-manual-bundle.log`. Checagem editorial final repetida PASS; servidor próprio PID 496523 encerrado, porta 38705 livre.

### NA-0203 — Revalidação final após alternância do destino da captura — 2026-11-24T22:10:43-03:00

O main corrigiu o preenchimento de usuário ao alternar entre os destinos A, B e novo login quando a captura não contém usuário, preservando alterações explícitas feitas pelo usuário. Não houve mudança de layout ou de procedimento do capítulo. Fonte SitePanel validada: SHA-256 `9ff37cfaa5efaddfdbf1fbe7c2f95fbc075f6289ea78403dcfef274ae3dc9238`. Evidência independente final: `.tmp/NA-0203/adoption-browser/run-RTDwbx/result.json`, 39 checks PASS, fontes estáveis e cleanup confirmado; inclui A→B→novo, edição explícita e gravação apenas no destino escolhido. Captura atual `review-target-b-explicit-username.png` inspecionada: destino B e usuário explicitamente revisado legíveis, senha mascarada pelo harness. Main também reportou E7 final 99 PASS em `run-6OAS5n`; esse resultado não substitui os gates do manual.

As cinco imagens do manual foram preservadas por autorização expressa: são anteriores a este pequeno ajuste e não representam uma nova execução sobre a fonte final. As oito capturas da extensão no ensaio final documentam a regressão do fluxo alterado. Os resultados e o hash da seção anterior permanecem históricos, não são o último snapshot. Nenhuma recaptura do portal foi executada nesta revalidação.

Após o PASS independente, Hosts recebeu hash `b543b8840774d5ff2bf31b3fa95b4d1fa6d60eb5497aef8fae3184a60ccbb7fd`; demais capítulos preservados. `test:manual` repetido: 3 Node + 18 Vitest PASS; `manual:check-reviewed`: cinco capítulos atuais. Evidências finais `.tmp/NA-0203/adoption-p2-manual-{hashes.json,tests.log,reviewed.log}`. Sem edição de UI, roadmap ou nova alegação de homologação/pentest/Sonar.

Gates finais pós-correção: build frontend `NA0203-adoption` PASS (`vue-tsc` + Vite); scan do bundle PASS em 159 arquivos JS e cinco capítulos atuais, sem os hashes/caminhos internos mapeados. `manual:check-reviewed` repetido após build PASS. Logs `adoption-p2-manual-build.log`, `adoption-p2-manual-bundle.log` e `adoption-p2-manual-reviewed.log`; avisos de chunks grandes e anotações de dependências permanecem sem redução de limites. Nenhum servidor foi iniciado nesta rodada.

### NA-0203 — Revalidação sem impacto no procedimento: assistência de sites — 2026-11-25T15:45:58-03:00

Revalidado o capítulo Hosts após a correção Sonar de `site-assistance.ts`: envio assíncrono com `await` dentro de `try/catch`, preservando consumo único antes da espera, descarte de falhas síncronas/assíncronas e ausência de repetição automática. Não muda procedimento, layout, permissões ou mensagens; o texto do capítulo foi mantido. Helper SHA-256 `b7fda2600f6df702f1b850f86ec47c12be0eea3860d0a95172d06958cc0b7436`.

Evidências conferidas: 31 testes DOM PASS em `.tmp/NA-0203/sonar-assistance-final.log`; adoção 39 checks PASS em `.tmp/NA-0203/adoption-browser/run-ZnIiXO/result.json`, fontes estáveis e cleanup confirmado, com o mesmo hash do helper no snapshot. `test:manual` repetido: 3 Node + 18 Vitest PASS (`sonar-helper-manual-tests.log`); só então atualizados data/hash de Hosts para `57fed45766a9746f20d1f4bf6def354b5a077687cd9bba2a8bb33b79389cd8ae`. `manual:check-reviewed`: cinco capítulos atuais (`sonar-helper-manual-reviewed.log`); registro do hash em `.tmp/NA-0203/sonar-helper-manual-hashes.json`.

Por autorização específica de revalidação sem impacto no procedimento, as cinco capturas do portal foram preservadas: antecedem este ajuste e não representam captura nova sobre a fonte atual. Layout inalterado; nenhum `manual:capture` ou build foi executado nesta rodada. Resultados de captura/build anteriores continuam históricos. Sem mudanças de produção, roadmap ou alegação de aprovação Sonar nesta revalidação.

### NA-0204 — Identificar gestores do cofre em Usuários — 2026-11-25T20:01:35-03:00

Atualizado somente o procedimento em Hosts: administradores, mesmo sem gestão do cofre, identificam gestores ativos pela etiqueta somente leitura; **Somente gestores do cofre** combina-se com a busca e filtra antes da paginação. **Sobre os gestores do cofre** explica o papel independente de Administrador, a nomeação inicial de dois gestores pelo responsável pela instalação e a dupla aprovação posterior. Uma busca vazia não prova ausência de gestores. Avisos de propostas e ações de permissão continuam restritos aos gestores. Nenhuma autorização foi alterada pelo manual.

Evidência independente conferida: `.tmp/NA-0188/administration-nlH3Xl/execution.json`, 16 cenários, 27 capturas e oito propostas/aprovações PASS, cleanup confirmado. As imagens PT desktop e EN mobile do selo, filtro e ajuda foram revistas. UsersView final SHA-256 `c66a109dfc47ed4817f8b587331d8d6f5628216a2ef3f406a3d4753b51827164` permaneceu igual antes/depois da captura.

`manual:capture` PASS com frontend/cache privados, versão `NA0204-users`: cinco capítulos, 60 estados de geometria em ambos os temas e dois ciclos de tenant sem reconexão. As cinco imagens foram recapturadas e revistas, com dados sintéticos e ações legíveis. O menu Destaques aberto no terminal e os marcadores demonstrativos de compartilhamento pertencem ao roteiro; não foram mascarados. A tentativa inicial não abriu Chromium por caminho de executável ausente; a execução completa usou o Chromium instalado, sem alterar asserções.

`test:manual`: 3 testes Node + 18 Vitest PASS. Só depois da evidência e revisão, Hosts recebeu hash `067105bebe8b0310bdcd53d2f4210b8496284c4d4a20dc390809e551de1c872b`; datas/hashes dos demais capítulos foram preservados. `manual:check-reviewed`: cinco capítulos atuais. Logs e hashes em `.tmp/NA-0204/manual/{capture,tests,reviewed}.log` e `hashes.json`. Validação local sintética; sem alegação de homologação ou aprovação Sonar nesta operação.

### NA-0204 + NA-0205 — Integração canônica do manual — 2026-11-26T14:22:33.414Z

Integrados somente o procedimento **Fechar a extensão** (X separado de Desconectar, descarte de campos não enviados, conferir a lista antes de repetir uma gravação enviada, rolagem e movimento reduzido) e o rótulo **Novo secret**. Preservados integralmente a seção de identificação de gestores da NA-0204 e os avisos de propostas restritos a gestores. O manifesto de Hosts passou a mapear PopupIcon.vue e popup/main.ts, mantendo UsersView e os demais arquivos existentes. Não foram copiados o manifesto ou as imagens do worktree.

Evidência da extensão integrada: .tmp/NA-0205/integration/browser/result.json, 61 verificações PASS; captura de ações em tema claro revista, com X, Novo secret e Importar PEM visíveis. O main informou 111 testes focais, tipos e lint aprovados. Esses resultados não substituem o validate:sonar combinado.

manual:capture PASS no checkout canônico, frontend e cache privados, versão NA0204-NA0205-integrated: cinco capturas novas, 60 estados de geometria nos dois temas e ciclos de tenant sem reconexão. As cinco imagens foram revistas; menu Destaques e marcadores sintéticos de compartilhamento pertencem ao roteiro. A primeira tentativa falhou por nome incorreto da variável de versão esperada na chamada; corrigido para MANUAL_EXPECTED_VERSION, sem modificar asserções.

test:manual PASS (3 testes Node e 18 Vitest). Após evidência e revisão, somente Hosts recebeu novo reviewedAt/source hash: 38acb6fdc7bde546b266bbb8f044359a7fd1b261bb1b78472d3c998045eeb404. Logs em .tmp/NA-0205/integration/manual/{capture-final,tests,reviewed}.log e hashes.json. Capturas do portal usam dados sintéticos; não são homologação real da extensão nem aprovação Sonar. Nenhum build frontend adicional foi executado nesta operação.

manual:check-reviewed PASS: cinco capítulos atuais após a revisão combinada.

### NA-0206 — Guia de instalação e atualização da extensão — 2026-11-26T16:59:28.953Z

Hosts descreve o cartão Extensão VaultNAccess, Versão disponível e download visíveis, os guias recolhíveis de primeira instalação e atualização e os detalhes técnicos de ID/SHA. Atualização manual: conferir ID, baixar/descompactar ZIP na mesma pasta, não desinstalar, recarregar e conferir versão/ID. Recarregar não baixa arquivos; o portal não detecta a versão instalada. Política corporativa segue restrita a administradores. Preservados os procedimentos NA-0204/0205.

UI: baseline 7 → 9 testes focais PASS, tipos frontend e lint PASS. Browser independente: .tmp/NA-0206/install-guide/run-X8YjYx/result.json, 91 verificações PASS, PT/EN em 1280 e 390px, teclado nos details, download same-origin, política admin/não-admin, respostas indisponível/estrangeira/503 ocultas e HTTP sem API. Revisadas capturas PT390 recolhida e EN1280 expandida, sem overflow e com versão/download legíveis.

manual:capture PASS no frontend/cache privados, versão NA0206-distribution-guide: cinco capturas canônicas novas, 60 estados de geometria em ambos os temas e ciclos de tenant sem reconexão. Cinco imagens revistas; menu Destaques e marcadores de compartilhamento são dados do roteiro. test:manual PASS: 3 testes Node e 18 Vitest. Após evidência e revisão, somente Hosts recebeu data/hash atualizado: aaeef05bd55923b6987a6240eaf1e363ce263b921e0f387890da24e0ddc272b0. O componente já era mapeado; nenhum helper de empacotamento pertence aos sourceFiles de Hosts. Logs em .tmp/NA-0206/manual/{capture,tests,reviewed}.log e hashes.json. Sem build frontend adicional, deploy remoto ou alegação de aprovação Sonar/homologação Windows.

manual:check-reviewed PASS: cinco capítulos atuais após a revisão NA-0206.

## NA-0221 — revisão SFTP, 2026-12-04
Procedimentos atualizados para upload/colar/drop de arquivos, clipboard interno e Enviar para com conferência de pasta, limite32MiB e sem sobrescrita. Download é a alternativa explícita para saída ao sistema operacional. Manual:capture versão dev passou; cinco capturas e duas capturas adicionais desktop/mobile revisadas visualmente. Test:manual passou; terminal-experience passou. Capítulo sftp teve reviewedAt/sourceHash atualizados após testes funcionais e revisão; outros capítulos revalidados sem alterar procedimentos. Ensaio real10API+1browser em rodadas separadas, detalhes NA-0221/test-results.md. Local, sem publicação; gate Sonar em execução.

NA-0221, revalidação após correções (2026-12-04): manual:capture dev repetido com sucesso; cinco imagens revistas novamente e screenshot de destino atualizado. Colagem sem arquivo oferece Upload/arraste; foco na área vazia e ajuda por botão foram testados. Hash SFTP recalculado após revisão; gate integral ainda em execução.

- 2026-12-04T07:49:29-03:00 — NA-0221: revalidação do capítulo SFTP após remoção de async semawait no registro de rotas, contrato Promise<void>/schemas/handlers preservados. Sem mudança de procedimento ou UI; capturas anteriores mantidas.54tests controller/review e manual:check-reviewed PASS.

## Complemento de 04/12/2026 — NA-0221 / Download pela sessão

Capítulo SFTP revisado: download pela sessão SSH existente (inclusive rota pelo agente), limite32MiB, progresso, interrupção por mudança de contexto, nenhuma conexão direta alternativa, gateway compatível e atualização de backend/gateway antes ou junto do frontend. Novos serviços frontend/backend mapeados no manifesto. Terminal mantém procedimento; o delta de useTerminal registra capability e fixa o transporte proprietário da sessão, sem novo gesto de usuário.

UI sintética validou27campos de prova, incluindo binário65537bytes, vazio, Unicode, erros, capability antiga, troca de proprietário, cancelamento e390px; 7capturas de cobertura preservadas. A prova final fresca tem runId a83b0409-34f2-40e1-8dad-6f899ec5aa75. Testes do coletor/guard/diagnóstico102PASS; manual2Node+18VitestPASS. manual:capture no frontend privado5194, versão dev, passou com cinco capítulos,60estados compartilhados e2ciclos de tenant; cinco imagens revisadas, três PNGs alterados. Capturas extras de progresso e mensagens mobile revistas. As fixtures de UI não comprovam SSH real.

Regressão terminal-experience fornecida pelo agente principal: PASS (rodadas anteriores com setup404 e ERR_NETWORK_CHANGED registradas como falhas). Evidência PTY real fornecida pelo principal em .tmp/NA-0221-pty/summary.json confirmou ok:true,exitCode0,browserCleanup:true; execução real não foi feita por este revisor. Hashes editoriais de SFTP e Terminal calculados por loadManual após revisão; manual:check-reviewed PASS5/5. Demais capítulos preservados. Evidência detalhada em changes/2026/12/NA-0221-sftp-transfers/session-download-ui-review.md. Nenhuma aprovação integral/Sonar ou publicação inferida.

- 2026-12-20T18:00:07-03:00 — NA-0226: revalidação do capítulo Hosts sem mudança de procedimento. Mudaram fontes mapeadas: `AppLayout.vue` (aviso flutuante de login em dispositivo novo, oculto nas rotas de terminal, gráfico, sessão compartilhada e arquivos; não altera altura da página nem a área útil do terminal), `ssh.repository.ts` (grava a referência da sessão de login ao abrir o terminal) e `ExtensionDevices.vue` (expõe a disponibilidade da extensão ao Perfil). Texto e capturas mantidos; nenhum `manual:capture` nesta rodada. `test:terminal-experience:web` e `test:terminal-pty:real` PASS; `test:manual` e `manual:check-reviewed` registrados no implementation.md da frente.

## NA-0222 — Upload durável, fila/retomada e auditoria — 2026-12-04T19:07:49-03:00

Capítulo SFTP revisado após validação funcional: fila de oito, limite mantido de 32 MiB, pausa/cancelamento após confirmação do chunk, reseleção com prefixo, limpeza/resultado desconhecido, acesso configurado no Host distinto de credenciais só da sessão, relatório histórico e ações autorizadas de backup/consulta. Relay continua até 32 MiB no browser e não oferece retomada. D de 32 MiB levou 967155 ms no laboratório; custo O(n²) da releitura do prefixo impede inferir capacidade maior. Manifesto ampliado para novas fontes B/C/D pelo principal; somente data/hash de SFTP avançados por esta revisão.

Evidência independente B/C: 12 casos de browser com API sintética PASS, zero pageerror, 1440/768/390 px, temas, teclado, erro/vazio, respostas tardias, fila/pausa/cancelamento/conflito/reseleção; modais corrigidos para820/358 px e calendário com color-scheme claro/escuro revalidados focalmente. Última alteração dos cinco catches da view foi inspecionada após essas capturas: decodifica erro assíncrono antes de revalidar geração/abort, sem mudar procedimento/layout. Não foi executada nova captura por esse ajuste; cobertura runtime específica cabe aos gates do candidato.

`manual:capture` PASS com Vite5193 e versão explícita `NA-0222-review`: cinco capítulos, ajuda/versão/mobile/erros, 60 geometrias compartilhadas e dois ciclos de tenant sem reconexão. Captura SFTP revisada e promovida; quatro capturas não relacionadas restauradas byte a byte a partir do estado imediatamente anterior. Dados sintéticos; `sftp.png` ilustra o file browser, enquanto screenshots privados adicionais cobrem fila/auditoria. `test:manual`: 3 Node + 18 Vitest PASS.

Após revisão e cálculo por `loadManual()`, SFTP recebeu reviewedSourceHash `7b9393f00fe9a4bbba4bf4060226830fe8a7c1112e4612ccc5e0b53987b74be3`, reviewedAt `2026-12-04T22:07:49.493Z`; demais capítulos preservados. `manual:check-reviewed`: cinco capítulos atuais. Evidências em `.tmp/NA0222BC-visual/{manual-review.json,manual-reviewed-hash.json,manual-capture.log,manual-tests.log,manual-reviewed.log,final-visual-report.json,restored-assets.json}` no workspace canônico; fontes/documentos/assets alterados pertencem somente ao worktree `.tmp/NA-0222` até sincronização pelo orquestrador.

Limitações: zoom CSS2× é aproximação, não zoom nativo200%; sem leitor de tela/contraste instrumental ou homologação de produção. Sonar, terminal/PTY aplicável e demais gates finais continuam pendentes. Browsers/Vite próprios encerrados, exclusividade liberada ao próximo validador. Nenhum workbook, commit ou publicação alterado por esta revisão.

NA-0222 — complemento 2026-12-04T19:24:40-03:00: limitação anterior de zoom nativo resolvida por APIChromium2, viewport1440→720 e DPR1→2 com CSSzoom1; contraste do blocoDiff16,296:1 em ambostemas, sem certificação global. Relatório `NA0222BC-visual/native-zoom-report.json`. Header multipart do relay revisado sem mudança de procedimento após cinco testes de contrato e browserrelay PASS informados pelo principal. Novo hashSFTP `1a9d330ae6ab2dcf709ae9b6fd54612f3e29aa6d3690e052a5098f628d87cc77`; manual:check-reviewed PASS5/5, demais capítulos preservados. Sem recaptura manual por esse ajuste não visual; capturas focais nativas adicionais disponíveis. Leitor de tela/homologação humana continuam pendentes; browser/Vite encerrados antes de Sonar.

### 2026-12-04T20:04:42-03:00 — Revalidação focal pós-diagnóstico Sonar

Novo candidato B: labels host/ator associados a INPUT real por for/id; Origem associado a SELECT nativo com três opções. Browser independente3/3PASS: label.control e clique/foco, tecladoHome/ArrowDown/Tab, filtroqueryhostId10/actorId20/source=transfer, resultado Pausado separado. Mobile390 claro/escuro: altura34px,color-scheme correto,semoverflow. Zoom nativo200% novamente comprovado chrome.tabs.getZoom2,innerWidth1440→720,DPR1→2,CSSzoom1; contraste apenas do texto pre.diff16,296:1. Fontes estáveis/zero pageerror; captura mobile inspecionada, browser/Vite encerrados. Evidência canônica privada `.tmp/NA0222BC-visual/labels-paused-report.json` e screenshots `B-final-select-390-{light,dark}.png`.

Revisão de fontes de caminho preservou recusa NUL/CR/LF e separadores; trim backend por while/slice é linear e mantém validação posterior, sem mudança de procedimento manual. ApósPASS focal, somente SFTP recebeu hash editorial `4782bd8f82ba0c4bbcafd0f0f20cd2f2583d12b1200aaaab71346fba0cea486f` em `2026-12-04T23:04:42.413Z`; manual:check-reviewedPASS5/5 (`manual-reviewed-labels.log`). Captura geral manual anterior preservada; estas capturas focais documentam delta visual, sem recaptura geral ou homologação real. Nenhum app, TLS, gate integral ou workbook alterado/executado por este revisor; Sonar integral anterior permanece FAIL até gate próprio válido.

### 2026-12-16T09:15:03-03:00 — Revalidação do candidato combinado NA-0222

manual:capture PASS com versão NA-0222-integration-review; test:manual PASS (3 Node + 18 Vitest). Primeira execução falhou só pela expectativa de versão ausente; reexecução focal usou MANUAL_EXPECTED_VERSION correspondente. Captura SFTP revisada visualmente: painel conectado, caminho/listagem e comandos legíveis, sem corte das ações; não mostra fila/auditoria. Capturas sintéticas dos demais capítulos também inspecionadas e seus arquivos de produto preservados. Procedimento SFTP revisto, limite32MiB/fila8 e limites de retomada/resultado desconhecido preservados. Manifesto SFTP atualizado somente após validação/revisão. manual:check-reviewed PASS. Evidências privadas em .tmp/NA0222-integration-pty e .tmp/nodeaccess-harness-1000-33a281a16c24. Não constitui homologação real de usuário.

### NA-0224 — Ações de sessão encerrada e descrição na aba (2026-12-18)

Capítulo Terminal: incluídos a descrição do host na dica da aba e o procedimento após término/falha (R reconectar, E corrigir credenciais quando aplicável, S salvar saída localmente, X fechar aba; demais letras ignoradas; faixa dispensável). Comportamento validado por `test:terminal-experience:web` (cenário novo: faixa, linha de ajuda, letra ignorada, download `.txt`, faixa removida ao reconectar) e unitários. `manual:capture` passou com `FRONTEND_BASE=http://127.0.0.1:5174` e `MANUAL_EXPECTED_VERSION=dev`; as capturas mostram sessão conectada, sem mudança visual desta frente, e as imagens versionadas foram mantidas. Hash do capítulo revalidado por `loadManual()`. Registro em `changes/2026/12/NA-0224-terminal-session-actions/implementation.md`.

### NA-0220 — Presença no terminal — 2026-12-03T20:56:35.625Z

Capítulo Terminal ampliado com contador, pessoas/sessões, horários, aviso de entrada, permissões e recuperação. Janela destacada fora do recorte. UI verificada em simulações dark/light, desktop/390px, foco e digitação. manual:capture PASS (versão dev): cinco capturas revistas, 60 estados de geometria compartilhada e dois ciclos de tenant sem reconexão. Imagem adicional de presença incorporada. test:manual: 3 Node +18 Vitest PASS. Apenas Terminal recebeu data/hash após revisão: 9c4c2f7dcf2d7be12c82946cbd840cf9e15c90dc2408c3741b24d4a81df6894c. PTY real top/htop PASS em host descartável. Nenhuma publicação presumida.

### NA-0230 — Integração local das frentes em 21/12/2026

Revisados Hosts, Terminal e SFTP com presença, ações ao encerrar, túneis e fila de transferências. Cinco capturas automáticas em laboratório. Atualizadas as de Hosts, Terminal e SFTP e incorporada a de presença da NA-0220. Preservadas as imagens anteriores de Empresas e Compartilhamento, sem mudança de procedimento. A nova captura de Compartilhamento exibia um aviso de falha da simulação. Ver [validações da integração](changes/2026/12/NA-0230-local-integration/implementation.md).

### NA-0230 · 22/12/2026 · PR #119

O lint alterou a formatação do terminal e a declaração de retorno de useTerminalPresence. O aviso e as ações de abrir o painel e dispensar o aviso continuam iguais. Em 260194993, conferidos os passos do capítulo e as capturas de demonstração em Chromium com a versão esperada. As cinco capturas foram geradas em cópia temporária e revisadas. Preservadas as imagens já publicadas, pois o procedimento não mudou. Passaram manual:capture, test:manual (3 Node e 18 Vitest), a experiência de terminal e o teste do terminal compilado. Recalculados apenas a data e o hash de revisão do capítulo terminal com loadManual().

### NA-0230 · 23/12/2026 · Seleção de host

Revalidado o capítulo Terminal. Um clique no navegador de sessões continua abrindo uma aba e Enter continua disponível. A repetição do clique duplo já identificada pelo navegador não deve abrir uma segunda aba, mesmo com atraso no processamento. Procedimento e aparência preservados. O componente não integra a lista de fontes do capítulo. Capturas demonstrativas da versão 2.3.0 geradas em diretório isolado e conferidas, sem substituir as ilustrações existentes. Passaram test:manual, manual:check-reviewed, manual:capture e test:terminal-experience:web com o frontend do workspace. A prova adicional simulou um intervalo de 650 ms e verificou separadamente o primeiro clique, a repetição, Enter e um novo clique.

### NA-0231 · 24/12/2026 · Espelhamento e fechamento de abas

Revisado o capítulo Terminal: novas seções sobre digitar em vários painéis e sobre fechar abas ou recarregar. Passaram manual:capture (versão dev), test:manual, a experiência do terminal nos dois temas e a divisão de tela, que cobre espelhamento, recarga e "Fechar outras". Conferida a captura do terminal, sem mudança visual; ilustrações existentes preservadas. Homologação humana pendente.

### NA-0236 · 27/12/2026 · Agente pessoal da extensão

Revisado o capítulo Hosts no worktree NA-0236. Incluídos registro do host nativo, permissão, seleção de rota, queda, recuperação e aprovação por dois gestores. Após uma primeira expiração na espera do menu de compartilhamento, passaram manual:capture (dev, cinco demonstrações conferidas), test:manual (18) e manual:check-reviewed. Popup conferido na demonstração da extensão, com os três modos exercitados no Chromium com o agente Linux empacotado e dados sintéticos. Sem validação de instalação em Windows ou macOS.
### NA-0232 · 24/12/2026 · Cartões de Hosts e menu de pessoas

Revisados os capítulos Hosts (busca ao digitar, copiar IP, detalhes do cartão, agente offline, Mais) e Terminal (conectados no menu de compartilhamento, contagem só das outras pessoas). Passaram manual:capture (versão dev), test:manual, test:hosts-cards:web e a revisão de presença do terminal. Atualizadas as ilustrações de Hosts, Terminal e conectados; as demais foram preservadas. Homologação humana pendente.

Revalidação em 26/12/2026: partes de Hosts e do terminal viraram componentes, sem mudança visual. A lista de pessoas conectadas também abre pelo teclado, com Enter; capítulo Hosts atualizado. Ilustrações preservadas.

### NA-0234 · 27/12/2026 · Padrão visual e telas de trabalho

Revisados Hosts (Início, menu lateral, cofre e usuários no padrão novo, sem mudança de procedimento), Terminal (menus **⋯** e **Mais**, filtros e recuperação da biblioteca de Snippets) e SFTP (**Novo**, **Enviar**, **Colar arquivo** e atualização da mesma pasta). Passaram manual:capture (versão dev), test:manual, a revisão das cinco telas e a de erros e instabilidade. Atualizadas as ilustrações de Hosts e SFTP. Preservadas as de Terminal, Compartilhamento e Empresas: sem mudança de procedimento, e a nova de Compartilhamento mostrava um aviso de falha da simulação. Homologação humana pendente.

### 2026-12-28T20:13:37-03:00 — NA-0237, candidato 2.4.0

Revisados os cartões e o acesso opcional ao cofre em Hosts, a recuperação de snippets no Terminal e as ações, colagem e recuperação de erros no SFTP. O ensaio local com dados demonstrativos confirmou busca, ajuda sem reconexão, tela estreita, troca de empresa e 60 estados de compartilhamento. O teste de experiência web do terminal passou. Atualizadas três capturas. Mantidas as capturas anteriores de compartilhamento e empresas porque as novas exibiam avisos transitórios dos cenários de falha. A captura não valida o instalador Windows nem o canal real do cofre.
