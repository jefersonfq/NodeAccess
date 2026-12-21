# NA-0226 — Revisão das ocorrências Sonar com fonte alterada (2026-12-21)

Motivo: a CI `sonar-real` do PR #117 falhou com `REVIEW_SOURCE_CHANGED`, porque a NA-0226
alterou dois arquivos que têm falsos positivos já revisados em
`docs/sonarqube/reviewed-false-positives.json`. A regra (`ruleSha256`), o hash da ocorrência
(`hash`), a justificativa e os deslocamentos de coluna ficaram iguais. Só mudaram a linha e o
hash integral do arquivo. Base: `fc86acad2bd53b14e87c86d16e85394525693909`.

## SQ-0007 — `typescript:S2068`, `apps/backend/src/modules/auth/auth.routes.ts`

- Antes: linha 19, colunas 14–52. Agora: linha 21, colunas 14–52.
- Causa do deslocamento: a NA-0226 importou `deviceCookieHook` e `env` (duas linhas acima) e
  registrou o hook `onSend` do cookie de dispositivo dentro de `authRoutes`.
- Trecho conferido: continua o literal `'senha-temporaria-ou-senha-do-usuario'` em
  `loginBodySchema.examples`, só para documentação OpenAPI. Não é default do schema nem
  credencial usada pela autenticação. O hook novo não lê nem usa o exemplo.
- Conclusão: a justificativa original continua válida.

## SQ-0248 — `Web:InputWithoutLabelCheck`, `apps/frontend/src/views/ProfileView.vue`

- Antes: linhas 286–292, colunas 10–11. Agora: linhas 291–297, colunas 10–11.
- Causa do deslocamento: a NA-0226 incluiu no Perfil os cartões de dispositivos e de
  aplicativos conectados, acima do bloco do avatar.
- Trecho conferido: continua o `<input ref="avatarInput" class="hidden" type="file">`, aberto
  pelo botão visível e nomeado do avatar (`avatarInput.value?.click()`). Continua com
  `display:none`, fora da árvore de acessibilidade.
- Conclusão: a justificativa original continua válida.

## Revisão independente

Ver a entrada de 2026-12-21 no `implementation.md` da frente.
