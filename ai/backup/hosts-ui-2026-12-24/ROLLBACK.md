# Backup da tela de Hosts — 2026-12-24

Cópia dos arquivos antes da NA-0232, no commit `5b63df2b6d404ebefa7b5c54eee55a5216ee9397`.
A extensão `.bak` evita que as cópias entrem no build, no lint e na checagem de tipos.

## Restaurar

Prefira reverter o PR da NA-0232. Para voltar só a tela, sem perder outras mudanças do repositório:

```bash
B=ai/backup/hosts-ui-2026-12-24; F=apps/frontend/src
for f in views/HostsView.vue components/HostPresencePill.vue components/HostAccessIndicator.vue services/host-view-preferences.service.ts; do cp "$B/$f.bak" "$F/$f"; done
```

As traduções não são copiadas aqui, porque o Git já guarda a versão anterior completa:

```bash
git show 5b63df2b6d404ebefa7b5c54eee55a5216ee9397:apps/frontend/src/locales/pt-BR.json
git show 5b63df2b6d404ebefa7b5c54eee55a5216ee9397:apps/frontend/src/locales/en.json
```

`TerminalView.vue` e as traduções mudam com frequência: compare com `diff` antes de restaurar, para não apagar trabalho posterior.
Depois rode `npm run typecheck -w apps/frontend`.
