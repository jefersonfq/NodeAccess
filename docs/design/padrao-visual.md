# Padrão visual do NodeAccess

Um lugar para cada coisa. Mude na origem e todas as telas acompanham.

## Onde mudar o quê

| Quero mudar | Arquivo |
| --- | --- |
| Cores, cantos, espaços, tamanho do título, velocidade do movimento | `apps/frontend/src/theme/design-tokens.ts` |
| Aparência de botão, cartão, tabela e campo em todo o app | `apps/frontend/src/theme/naive-theme.ts` |
| Botão azul e seleção | `apps/frontend/src/theme/brand-accent.ts` |
| Regras gerais da página (rolagem, transições, avisos de cor antiga) | `apps/frontend/src/assets/main.css` |
| Cabeçalho, menu ⋯, tela vazia, estado, aviso, ajuda | `apps/frontend/src/components/ui/` |
| Textos | `apps/frontend/src/locales/pt-BR.json` e `en.json` |
| Cores do terminal (temas escolhidos pela pessoa) | `apps/frontend/src/terminal/` (fora deste padrão) |

`design-tokens.ts` é a única origem de valores. Dele saem as variáveis `--na-*` (aplicadas em `App.vue`) e o tema dos componentes.

## Cores

| Nome | Para que serve | Escuro | Claro |
| --- | --- | --- | --- |
| `--na-bg` | fundo da página | `#0f1118` | `#f5f7fd` |
| `--na-surface` | cartão, tabela, menu lateral | `#171a24` | `#ffffff` |
| `--na-highlight` | destaque dentro da superfície | `#222738` | `#ebeffc` |
| `--na-border`, `--na-border-strong` | divisão; contorno de campo | `#262b3b`, `#363d52` | `#dde3f2`, `#c5cee4` |
| `--na-text-strong`, `--na-text` | título; texto | `#f4f6fc`, `#d5daea` | `#10162a`, `#27304a` |
| `--na-text-muted`, `--na-text-subtle` | descrição; detalhe | `#a3abc2`, `#8a93ac` | `#55607c`, `#5f6a86` |
| `--na-accent` | link, seleção, foco | `#8ba4ff` | `#2f5cf5` |
| `--na-accent-fill` | botão principal | `#2f5cf5` | `#2f5cf5` |
| `--na-accent-soft` | fundo de item selecionado ou aviso | 13% do azul | 13% do azul |
| `--na-success-text` | estado bom | `#5fd39b` | `#0b7a4b` |
| `--na-warning-text` | estado de atenção | `#f0bd55` | `#8a5300` |
| `--na-danger-text` | falha e ação destrutiva | `#ff8f8f` | `#c02637` |

- Azul é para agir e selecionar. Verde, amarelo e vermelho só dizem estado.
- Os outros nomes `--na-*` (como `--na-surface-soft`) existem por compatibilidade e apontam para os três fundos. Em tela nova, use os da tabela.
- Texto precisa de contraste de pelo menos 4,5:1; `design-tokens.test.ts` confere os dois temas.

## Medidas

| Nome | Valor |
| --- | --- |
| `--na-radius-control` (botão, campo) | 8px |
| `--na-radius-card` (cartão, aviso) | 12px |
| `--na-space-page` (margem da tela) | 24px; 16px até 640 px de largura |
| `--na-page-max` (largura máxima do conteúdo) | 1600px |
| `--na-space-section` (entre blocos) | 16px |
| `--na-title-size` | 20px |
| `--na-motion` | 160ms; quase zero para quem pede menos movimento |

## Peças prontas (`components/ui/`)

| Peça | Quando usar |
| --- | --- |
| `PageHeader` | topo de toda tela: título, uma linha dizendo para que serve, ajuda e ações |
| `HelpButton` | explicação longa: "?" ao lado do título, abre na lateral |
| `RowMenu` | ações de linha ou cartão: menu ⋯, com Excluir por último, em vermelho |
| `SegmentedControl` | de duas a cinco escolhas curtas lado a lado (abas, situação); a escolhida usa o fundo de destaque, não o azul |
| `LoadProblem` | lista que não carregou: diz que falha não é lista vazia; com dados anteriores, mantém a lista e mostra de quando ela é |
| `EmptyState` | tela vazia: o que fica aqui, por que ajuda, próximo passo |
| `StatusLabel` | estado: ponto colorido com palavra |
| `ContextNotice` | orientação mostrada uma vez por pessoa, com "Entendi" |
| `SecurityTopicLink` | escudo ao lado do título, leva ao assunto na Central de Segurança |

## Regras de tela

1. Cada tela diz onde a pessoa está, o que importa agora e o que fazer em seguida.
2. Um só botão azul cheio por tela.
3. Erro diz o que houve e como seguir, com "Tentar novamente" quando fizer sentido.
4. Busca filtra ao digitar. Paginação só aparece quando há mais de uma página.
5. Sem caixa de texto permanente: explicação fica no "?" ou em aviso que se fecha.
6. A raiz da tela usa a classe `na-page`, que define margem e largura. Não use outro limite de largura na raiz.

## Quando algo falha

- Carregando, vazio e falha são três telas diferentes. Falha nunca mostra "nenhum item".
- Falha ao atualizar mantém os últimos dados, com a hora deles e **Tentar novamente**. Use `useLoadState`: ele também recarrega quando a conexão volta.
- Ação recusada explica o motivo com `actionErrorKey`: sem permissão, item que não existe mais, servidor sem resposta. O que a pessoa digitou continua no formulário.
- Clique duplo não repete a ação.
- Toda tela de lista entra em `tools/frontend/workspace-resilience-playwright.cjs`; ação que pode ser recusada, em `workspace-actions-playwright.cjs`.

## Largura e posição

`npm run test:page-layout:web` (telas do padrão) e `npm run test:page-layout-other:web` (as demais) abrem as telas de 360 a 2560 px, com nomes longos, e recusam rolagem lateral, botão cortado ou sobreposto, título que muda de lugar entre telas e margens diferentes. Tela nova entra na lista `SCREENS` de `tools/frontend/page-layout-playwright.cjs`.

## Como incluir um aviso novo

1. Inclua o assunto em `ContextNoticeTopic` (`services/context-notices.service.ts`). O nome precisa existir como seção em `docs/security/controls-catalog.json`.
2. Escreva `contextNotices.<assunto>.title` e `.text` nos dois idiomas (até duas frases).
3. Coloque `<ContextNotice topic="…" />` no momento em que a pessoa precisa dele.

## Verificação automática

`npm run test:design` barra cor fixa nova. As antigas estão contadas por arquivo em `tools/design/colors-baseline.json` e esse número só diminui: depois de migrar uma tela, rode `npm run design:colors:update`.
