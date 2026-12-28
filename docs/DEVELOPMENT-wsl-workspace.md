# Desenvolvimento no WSL e backup OneDrive

## Pasta de trabalho

Siga o [guia de versões e worktrees](fluxo-worktrees.html). Abra a pasta física da
NA no VS Code conectado ao WSL e no agente. Confira a branch e o HEAD antes de
editar. Use o diretório do candidato para testar a combinação das frentes.

| Local | Responsabilidade |
|---|---|
| `/home/jeferson/projects/NodeAccess-current` | Destino da versão consolidada após homologação e merge. |
| `/home/jeferson/projects/NodeAccess-worktrees/NA-XXXX` | Worktree da frente ou do candidato, em uma pasta própria por ID. |
| `/home/jeferson/projects/NodeAccess-releases` | Pacotes oficiais com checksums e proteção separada. |
| `/home/jeferson/projects/NodeAccess-temp` | Temporários e arquivos de transição. Confira dependências antes da limpeza. |
| `/home/jeferson/projects/NodeAccess` | Checkout histórico preservado e repositório Git que mantém os metadados dos worktrees. |
| `/home/jeferson/nodeaccess-workspace` | Suporte do ambiente: launcher, toolchain, configuração/agendamento de backup, relatórios e arquivo do VS Code. |
| `NodeAccess-WSL-Backup` no OneDrive | Arquivos completos/incrementais e metadados para restauração. |
| Pasta antiga `NodeAccess` no OneDrive | Cópia anterior preservada; não é o checkout ativo. |

`nodeaccess-workspace` não é uma segunda cópia do código. Seu comando `bin/dev`
entra na `NodeAccess-current` e seleciona o toolchain configurado na pasta de suporte.
Para a rotina atual, use **Node 24.22.1 e npm 12.2.1**, alinhados aos pins do CI e à
`.nvmrc`. Node 24.22.1 é uma [release de segurança oficial](https://nodejs.org/en/blog/release/v24.22.1/).
O launcher externo não é atualizado automaticamente por este repositório: confira
`node -v` e `npm -v` antes das validações e ajuste a seleção local quando necessário.
O intervalo em `engines` e as guardas de versão representam compatibilidade funcional;
não substituem os pins corrigidos da rotina de segurança.
O arquivo `NodeAccess.code-workspace` abre o ambiente no VS Code.
Não remova o checkout histórico Linux: a `current` é um worktree e depende dos
metadados Git dele. Não remova a pasta de suporte: isso afetaria launcher e backup.

## Executar

Para testar a frente, substitua NA-XXXX pelo nome da pasta registrada. Execute
o bloco de inicialização só após conferir o caminho físico, o runtime e as portas
3000, 3001 e 5173. Banco de dados e Redis podem ser compartilhados.

```bash
git -C /home/jeferson/projects/NodeAccess worktree list
cd /home/jeferson/projects/NodeAccess-worktrees/NA-XXXX && git status --short --branch
```

```bash
cd /home/jeferson/projects/NodeAccess-worktrees/NA-XXXX && npm run dev
```

Para executar especificamente o `current`, confira a versão do launcher e use
`/home/jeferson/nodeaccess-workspace/bin/dev npm run dev`.

Use seu usuário normal, sem `sudo`. O dev lê `apps/backend/.env`; o `.env` da raiz
atende ao Compose. Não sobrescreva esses arquivos para atualizar uma branch.
Confira [recursos locais](OPERATIONS-dev-resources.md) e
[warm-up](DEVELOPMENT-warmup-lite.md) quando houver lentidão ou falha de início.

## Branches e documentação

Crie a nova branch em uma worktree dedicada. Para retomar uma frente, abra a
árvore já registrada. A pasta `current` pode conter trabalho pendente. Confira
o estado no diretório de destino antes de qualquer sincronização.

```bash
git status --short --branch
git branch --show-current
git log -1 --oneline
```

Após homologação e merge autorizado, com o trabalho local preservado, o current limpo e a master disponível, confira o destino e sincronize em modo fast-forward.

```bash
git -C /home/jeferson/projects/NodeAccess-current fetch origin &&
git -C /home/jeferson/projects/NodeAccess-current switch master &&
git -C /home/jeferson/projects/NodeAccess-current merge --ff-only origin/master
```

Não force essas operações se houver alterações locais ou divergência. Preserve
a branch anterior e comece novas mudanças em uma branch própria. Atualize README,
guias operacionais e manual quando o comportamento/instruções mudarem; planos e
evidências históricos conservam os SHAs e resultados da época. O backlog atual
fica em [engineering-backlog.md](engineering-backlog.md).

## Backup e OneDrive

O timer do WSL executa o backup a cada hora enquanto a distribuição está ativa.
A política na-v5-worktrees1 descobre as árvores Git registradas diretamente em
`NodeAccess-worktrees`. O espelho inclui Git e trabalho local conforme os filtros.
Confira o próximo backup após criar ou retirar uma árvore. A pasta `.tmp` do
current e das novas árvores fica fora do backup de desenvolvimento. Mantenha
fontes e planos visíveis ao Git. Dependências são reinstaláveis. Bancos,
volumes Docker e pacotes oficiais exigem proteção separada.

Esse fluxo é uma cópia de segurança de Linux para OneDrive, não edição bidirecional
de arquivos soltos. O WSL verifica a cópia no disco Windows; o envio à nuvem depende
do cliente OneDrive aberto e sincronizado. Confira o indicador no Windows.

```bash
systemctl status nodeaccess-workspace-backup.timer
python3 /home/jeferson/nodeaccess-workspace/bin/backup.py status
```

Para rotinas de backup/restauração, exclusões e retenção, consulte
`/home/jeferson/nodeaccess-workspace/LEIA-ME.txt`. A restauração exige uma pasta nova
e verifica a cadeia de checksums. Backups incluem configurações privadas e não
devem ser publicados no repositório ou compartilhados como artefatos públicos.
