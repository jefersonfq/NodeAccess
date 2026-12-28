# Acompanhamento do espaço no WSL por 30 dias

Faça uma medição por dia no mesmo horário. Guarde o CSV fora do repositório, com permissões restritas. O roteiro específico da máquina e os dados de outros projetos ficam no ambiente local.

## Coleta

1. Registre a data com fuso, o uso e o espaço livre de cada sistema de arquivos com `df -B1 /`. Meça o disco do Windows separadamente.
2. Confira o contexto com `docker context show`. Registre os totais de imagens, volumes, contêineres e cache com `docker system df` e confira compartilhamento com `docker buildx du`. Evite somar camadas compartilhadas duas vezes.
3. Meça as pastas de desenvolvimento com `du -sx -B1` e o caminho de cada pasta. A pasta temporária interna já está incluída na árvore principal.
4. Anote o tipo e o tamanho do último backup, o estado dos serviços e eventos como builds e novas worktrees. Não registre credenciais ou dados de clientes.

## Análise

Calcule a variação contra a última coleta e contra o dia inicial. Se faltar uma coleta, use o intervalo real entre as datas. Nas revisões dos dias 7, 14, 21 e 30, destaque aumentos persistentes e picos e confira se o uso total acompanhou cada aumento. Uma camada pode migrar da categoria de imagens para o cache sem liberar espaço.

A coleta não executa limpeza. Siga a [política de manutenção](OPERATIONS-dev-resources.md) para avaliar qualquer intervenção.
