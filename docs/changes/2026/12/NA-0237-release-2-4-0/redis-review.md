# NA-0237 — Redis sem Vector Sets

Revisão de 29/12/2026. A [CVE-2026-156562](https://github.com/advisories/GHSA-j422-gw6v-fmwp) se aplica à desserialização de Vector Sets. O Grype identificou a versão do servidor por CPE. Não há correção indicada pelo scanner para o pacote regular. A distribuição padrão 8.2.10 carregava o módulo. A classificação abaixo vale apenas para a compilação sem esse componente.

## Construção

A imagem nodeaccess-redis:8.2.13-1 mantém a base oficial por digest, TLS e as opções de compatibilidade do contêiner. Compila o servidor com [SKIP_VEC_SETS=yes](https://github.com/redis/redis/blob/8.2.13/src/Makefile) a partir da distribuição conferida com o [SHA-256 publicado pelo Redis](https://github.com/redis/redis-hashes). O redis-server copiado na camada final também atende aos links redis-sentinel, redis-check-rdb e redis-check-aof. O NodeAccess não usa vetores. Bloquear upgrades de bases com tipos não suportados e qualquer replicação incompatível.

## Evidência

O ensaio local com volumes de teste gravou strings, expiração e sorted set na 8.2.10, recarregou, conferiu e salvou na nova versão e recarregou na antiga. A imagem corrigida respondeu PONG, lista de módulos vazia e comandos vetoriais ausentes. A revisão independente conferiu o controle positivo na imagem antiga. A varredura manteve o alerta alto e o baixo no relatório bruto. SHA-256 da primeira coleta da candidata local `30cf5d02ee2a1ab13c7ccab486e6ec7c8bc85800f2d69dd7decf90ae3a0aefc3`.

## Limites

A classificação por componente ausente em security/redis-image-triage.json expira em 04/01/2027 às 00h UTC. Exige a tag, servidor, versão, tipo binário, localização, distribuição, CPEs, origem NVD, severidade e ausência de correção esperados. O scanner vincula a entrada do Grype e o digest da configuração às camadas do mesmo ID Docker. O servidor desse ID precisa responder em ambiente isolado sem rede ou módulos, com todos os comandos consultados ausentes. Erros impedem aprovação. Nenhum alerta novo é coberto. Antes do vencimento, conferir as versões oficiais e preferir uma correção upstream verificada. Não renovar automaticamente.

Antes da troca, verificar tipos das chaves, sessões, persistência, backup, restauração real e reversão em ambiente descartável. Preservar volume e imagem anteriores. Repetir a prova na imagem que será entregue.
