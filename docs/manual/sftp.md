## Quando usar
O painel de arquivos permite navegar e transferir arquivos de um destino compatível com SSH/SFTP. A disponibilidade depende do protocolo, da conta remota e da política do ambiente.

## Antes de começar
Confira a sessão e o diretório atual. As permissões de leitura, escrita e remoção são as do acesso remoto autorizado. Para arquivos importantes, mantenha uma forma de recuperação aprovada pela sua equipe.

## Passo a passo
1. Na sessão desejada, abra o painel de arquivos e aguarde o estado conectado.
2. Navegue pelas pastas e confira o caminho. Em painéis estreitos e telas menores, use **Pastas** para abrir ou recolher a árvore. Atualize a listagem quando precisar refletir mudanças realizadas por outros operadores.
3. Use o botão de ações **⋯** ao lado do nome para editar, baixar, renomear ou excluir. O menu de botão direito continua disponível. Por teclado, use Tab para alcançar a linha ou o botão de ações; Enter abre uma pasta ou o menu de ações. Use **Novo** e escolha **Nova pasta** ou **Novo arquivo** para criar um item no diretório atual.
4. Ao editar, revise o conteúdo antes de salvar e acompanhe a confirmação. Respeite os avisos de conflito, preservação de atributos ou limitações do editor.
5. Para enviar arquivos, abra a pasta de destino e use **Enviar**, arraste arquivos do computador ou cole arquivos com **Ctrl/Cmd+V** com o foco no painel. Você também pode soltar sobre uma linha de pasta. O limite é **32 MiB por arquivo**; pastas recursivas não são aceitas. Selecione até **8 arquivos na fila**. O envio usa o acesso configurado no Host, incluindo sua rota pelo agente; credenciais informadas somente na sessão SSH não são herdadas. Acompanhe a fila até **Publicado**. Um nome existente exige escolher **Manter ambos** ou informar outro nome; os demais itens da fila continuam.
6. Confirme ações de remoção somente após verificar nome e caminho.

## Exemplo de uso
Antes de ajustar uma configuração, consulte o conteúdo e prepare sua recuperação. Faça uma alteração pequena, salve, confira o resultado informado e valide o serviço remoto pelo procedimento da equipe.

## Se algo não funcionar
**Permissão negada:** verifique o usuário remoto e os direitos da pasta. Uma permissão administrativa no NodeAccess não equivale automaticamente a acesso de escrita no sistema remoto.

**Arquivo alterado por outra pessoa:** examine o aviso de conflito e compare as versões quando a interface oferecer essa opção. Evite sobrescrever mudanças que ainda não revisou.

**Erro ao listar uma pasta:** a lista anterior é removida para evitar confundir os caminhos. Confira o erro, tente novamente ou navegue para outra pasta; **Novo** e **Enviar** ficam indisponíveis enquanto a pasta não puder ser listada. **Atualizar** a mesma pasta mantém a lista na tela até a resposta chegar.

**Falha ao preservar atributos:** siga o aviso apresentado. Dependendo da política, a operação pode ser bloqueada para evitar alterar permissões, proprietário ou horários indevidamente.

**Falha na conexão ou na transferência:** use **Consultar estado / limpeza** antes de repetir. **Resultado não confirmado** não significa falha nem autoriza publicar outra cópia. Reservas de operações incertas permanecem até uma resolução autorizada; aguardar não libera automaticamente outro escritor.

**Visualização indisponível:** nem todo formato ou tamanho é adequado para edição no navegador. Use a alternativa autorizada indicada pela sua equipe.

**Arquivo truncado:** arquivos maiores que 1 MiB ficam somente para leitura no editor. Baixe o arquivo completo para editar pela ferramenta aprovada da equipe.

**Recuperação por backup:** na auditoria SFTP, um administrador com acesso ao host pode consultar as ações disponíveis para o backup, comparar ou restaurar após confirmação. Backups novos são criados com permissão restritiva; a restauração preserva os atributos do arquivo atual conforme a política do tenant. Arquivos que contenham segredos em blocos podem ter o diff textual omitido. Essas proteções não alteram automaticamente backups antigos.

## Resultado esperado
A operação apresenta confirmação ou erro compreensível. Abrir o editor e consultar arquivos não deve exigir recarregar toda a aplicação nem encerrar a sessão de terminal.



## Baixar, copiar e colar
- Use **⋯ → Download** para salvar o arquivo no computador. O navegador define a pasta e a apresentação do download; a aplicação não informa a conclusão antes de receber e verificar o conteúdo.
- Quando o painel está associado a uma sessão SSH, o download usa essa sessão e sua conta remota, incluindo a rota pelo agente. O limite é **32 MiB por arquivo**; acompanhe o progresso na área de transferências. Uma falha não abre outra conexão direta como alternativa. Sem sessão associada, permanece o download pelo acesso SFTP cadastrado no Host.
- Mudar de usuário, tenant ou sessão interrompe o download em andamento e impede salvar conteúdo recebido no contexto anterior. Aguarde a conexão correta e inicie o download novamente; não há retomada automática.
- **Download pela sessão indisponível:** peça ao administrador para atualizar o backend/gateway antes ou junto do frontend e reconecte o terminal depois da atualização. Um gateway antigo não oferece essa função; estar conectado para navegar não garante sua disponibilidade.
- **Limite excedido ou acesso negado:** escolha um arquivo de até 32 MiB e confira a permissão de leitura da conta conectada. Para arquivos maiores, use uma ferramenta de transferência aprovada pela equipe.
- Use **⋯ → Copiar arquivo** ou **Ctrl/Cmd+C** com foco na linha do arquivo. Abra a pasta de destino e escolha **Colar arquivo** (o botão aparece quando há um arquivo copiado). O clipboard interno funciona entre painéis desta mesma janela; não sincroniza janelas destacadas.
- Também é possível arrastar um arquivo remoto para outro painel ou sobre uma pasta. Antes da cópia, abre-se **Enviar para…** para conferir e confirmar o destino.
- Para copiar do computador, cole arquivos no painel ou arraste-os para ele. O navegador e o sistema operacional determinam quais arquivos são disponibilizados ao colar; se nenhum arquivo for recebido, a interface orienta usar **Enviar** ou arrastar os arquivos. Colar texto em campos/editor mantém o comportamento normal; o terminal não recebe esses atalhos do painel.
- Arrastar um arquivo remoto para Explorer/Finder ou colá-lo como arquivo fora do navegador não é oferecido neste fluxo. Use **Download** como alternativa explícita. Não é necessário habilitar permissões extras de clipboard.

## Enviar para outro servidor
1. No arquivo, use **⋯ → Enviar para…**. Confira a origem.
2. Busque e selecione o servidor de destino permitido à sua conta. Este fluxo usa o acesso SFTP cadastrado no Host; para credenciais informadas apenas na sessão SSH, utilize a alternativa **Copiar para outro host** descrita abaixo.
3. Informe o caminho absoluto da pasta. Use **Listar e conferir destino** para ver subpastas, navegar e confirmar que a pasta pode ser lida e o nome ainda está disponível.
4. A conferência não grava arquivos nem garante permissão de escrita futura. Ao mudar host ou pasta, confira novamente.
5. Use **Enviar arquivo**. O navegador recebe o conteúdo da origem e o envia ao destino, sem criar uma cópia em Downloads. Limite de **32 MiB por arquivo**. Acompanhe **Baixando da origem** e **Enviando ao destino**; só a confirmação final indica publicação verificada. O destino é preparado em área privada antes de aparecer com o nome final.
6. Um nome já existente bloqueia a cópia, inclusive se aparecer depois da conferência. Escolha outra pasta ou renomeie a origem. Arquivos novos deste fluxo recebem permissão restrita (0600); atributos especiais da origem não são copiados.

**Falha ou interrupção:** um temporário privado pode permanecer reservado. Consulte o relatório antes de repetir; uma resposta perdida pode ter ocorrido após a publicação. O nome publicado não é excluído para desfazer a operação. Este fluxo de cópia recebe até 32 MiB no navegador e não oferece retomada. A transferência depende da janela aberta e dos acessos válidos; mudar de usuário/tenant impede iniciar a etapa seguinte.

## Copiar para outro host (sessões SSH)
1. Na sessão SSH conectada, escolha **⋯ → Copiar para outro host**. Pela barra **Utilitários**, informe o caminho completo do arquivo.
2. Selecione sua sessão de destino e confira a conta `usuário@host`. Sessões da mesma pasta cadastrada aparecem primeiro. Para outro destino, expanda **Conectar outro host**, pesquise e conecte pelo fluxo normal; informe credenciais somente se solicitado.
3. Deixe a pasta vazia para usar o home da conta conectada ou informe uma pasta absoluta existente.
4. Use **Copiar arquivo** para um arquivo regular de até 2 MiB. A cópia não sobrescreve arquivo existente e apresenta confirmação com caminho e conta. **Cancelar cópia** interrompe o envio; confira o destino antes de repetir se houve perda de conexão.
5. Para arquivos maiores, selecione **Comando direto**, prepare e copie o comando. Revise antes de executar na origem: ela precisa alcançar e autenticar no destino e ter cliente OpenSSH 8.7+ com suporte SFTP (`scp -s`). O comando pode sobrescrever arquivo e o NodeAccess não confirma sua conclusão.

## Editar no aplicativo local
1. Tenha o agente pessoal atualizado e conectado no Windows. Em **NodeAccess Agent → Editor de arquivos…**, escolha o aplicativo desejado; o padrão é Notepad. Agente de serviço não oferece essa função. Se a abertura estiver indisponível, conecte/atualize o agente e use **Verificar agente**.
2. No arquivo, use **⋯ → Editar no aplicativo local → Abrir editor local**. Aceita texto UTF-8 de até 2 MiB, com nome compatível com Windows, sem extensão ou com extensão textual conhecida (inclui `hosts`, `sshd_config` e `.bashrc`). Este limite é diferente do editor no navegador, de 1 MiB.
3. Salve normalmente no aplicativo e acompanhe **Enviando** e **Sincronizado com o servidor**. Cada salvamento verifica alterações remotas, cria backup e preserva os atributos básicos; falta de suporte ou permissão bloqueia a troca.
4. Fechar o painel permite continuar editando. Reabra a ação do mesmo arquivo para consultar o estado. Use **Encerrar edição** quando terminar.

**Conflito na edição local:** os envios pausam. Preserve sua cópia, compare com o arquivo remoto e encerre/reabra uma revisão atual. Não existe sobrescrita forçada automática.

**Queda ou falha no envio:** mantenha a cópia local em `%LOCALAPPDATA%\NodeAccess\Edits`. Falhas recuperáveis oferecem **Tentar envio novamente**; desconexão encerra o acompanhamento e exige reabrir. Uma escrita em andamento pode ter concluído; confira o remoto. As cópias permanecem após encerrar e devem ser removidas manualmente quando não forem mais necessárias.

**Destino ausente na lista:** conecte-o com sua conta e aguarde confirmação. Em instalações com vários gateways, a lista desta entrega contém apenas sessões no mesmo gateway. Para outro gateway, use o comando direto ou o fluxo de transferência aprovado pela equipe.

**Arquivos com atributos especiais:** o editor local preserva modo, dono/grupo e horários, mas não garante ACLs estendidas, xattrs ou hardlinks. Não use esse fluxo para arquivos que dependam desses atributos. Evite edição concorrente com serviços ou outros operadores.


**Falha ao conectar o destino:** feche o painel do utilitário, abra a aba criada e use o diagnóstico/reconexão normal. A origem continua aberta.

**Temporários após queda:** uma interrupção pode impedir remover temporários privados no servidor. Confira a operação e remova somente artefatos reconhecidos do utilitário. Os backups do editor local não são apagados automaticamente: o envio pausa ao atingir 20 backups desse arquivo ou 64 MiB de backups reconhecidos na pasta. Preserve os arquivos necessários e revise `.nodeaccess-backups` antes de usar **Tentar envio novamente**. Uma pasta com mais de 1.024 entradas também bloqueia o envio para limitar o custo da conferência. A verificação não é uma quota atômica contra edições concorrentes. Os drafts locais permanecem para recuperação e devem ser removidos manualmente quando não forem mais necessários.

**Transferência sem progresso:** uploads e downloads HTTP usam um prazo de cinco minutos sem progresso, em vez de um limite fixo de duração. Uma transferência ativa pode durar mais. Em uma interrupção, confira o destino antes de repetir; o resultado remoto pode ser desconhecido.


**Chave SSH desconhecida ou alterada:** confirme a identidade do servidor no Host antes de
repetir a operação. Em rotas com bastion, valide também a chave do Host de origem do salto;
não aceite a chave do bastion como se fosse a do destino.

**Acesso revogado durante a transferência:** o canal é encerrado quando a revogação é
processada. Novas operações exigem acesso válido. Bytes já gravados não são desfeitos
automaticamente: preserve a cópia local e peça ao responsável autorizado para conferir o
arquivo remoto antes de repetir ou remover um arquivo parcial. Sair de todas as sessões ou
ter a conta desativada também impede continuar usando os acessos anteriores.

![Enviar para com servidor e pasta conferidos antes da cópia.](/manual-assets/sftp-transfer.png)


## Pausar, retomar e repetir envios do computador
- **Pausar** aguarda o trecho em andamento e só apresenta **Pausado** depois da confirmação. **Cancelar** também aguarda essa confirmação; uma publicação já concluída não é desfeita.
- Use **Retomar** para continuar um item pausado. Depois de recarregar a página, **Reselecionar arquivo** verifica o conteúdo já confirmado antes de continuar. Se o arquivo não corresponder, selecione a cópia correta; nome e tamanho iguais não bastam.
- A retomada pertence à mesma sessão autenticada. Trocar de usuário/tenant ou entrar novamente não transfere automaticamente a operação antiga. A perda da rota pelo agente também pode impedir continuação segura.
- **Repetir como novo envio** só é permitido após resolver o resultado e a limpeza do envio anterior. Um resultado desconhecido não é repetido automaticamente.
- A verificação da retomada relê conteúdo remoto. Arquivos próximos de 32 MiB podem levar vários minutos; o percentual mostra bytes confirmados, não publicação concluída.
- A pasta precisa permitir temporário privado e publicação segura sem sobrescrita. Se o servidor ou a pasta não oferecerem essas garantias, escolha um diretório próprio autorizado, como o home. Não altere permissões compartilhadas apenas para contornar o aviso.

## Consultar a auditoria SFTP
1. Abra **Auditoria SFTP** com um perfil administrativo. Filtre por servidor/usuário (ID), origem dos eventos e período; o fuso aparece na tela. Use **Próxima**, **Anterior** e **Atualizar** para navegar.
2. Cada resumo mostra operação, arquivo disponível, servidor e resultado. Nomes atuais são identificados como atuais; não são apresentados como nomes históricos. Registros antigos sem tenant gravado não são atribuídos ao tenant atual do usuário.
3. Abra **Detalhes** para ver contexto, erro, origem/destino, tamanho e evidências existentes. Permissão revogada ou host removido pode tornar detalhes indisponíveis, preservando o resumo permitido.
4. **Iniciado**, **Resultado desconhecido**, **Falha registrada** e **Publicação confirmada** têm significados distintos. Campo ausente não vira falha nem zero. No download pela sessão, **Leitura remota concluída** não confirma entrega ao navegador ou salvamento no computador.
5. Quando houver backup aplicável, abra o diff ou baixe o backup. **Restaurar** continua exigindo confirmação; confira caminho de origem e destino. Um erro de diff não apaga o contexto do evento.
6. Para sua própria transferência e sessão ainda válida, **Consultar estado atual e limpar temporário confirmado** consulta a operação e solicita apenas a limpeza que o servidor autorizar. O evento histórico continua separado desse estado atual. Limpeza pendente não desfaz publicação confirmada.
