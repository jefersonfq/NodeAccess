# NA-0212 — Registro da implementação

## Pedido e objetivo

O responsável decidiu emitir material novo de assinatura ("só temos os agentes de teste") e guardá-lo
numa pasta do projeto, para destravar a regeneração dos agentes e o deploy do NA-0210.

## Implementação

Base `80c5fd17d31dad51ce36c5e7ec56eb838bc543f3`.

- Material emitido com OpenSSL 1.1.1f no WSL, em `/home/jeferson/projects/NodeAccess-signing/`
  (700/600, fora do repositório): raiz R2 RSA 4096 (10 anos, CA, pathlen 0, EKU codeSigning, chave
  cifrada AES-256 com senha própria), editor RSA 3072 (3 anos, EKU codeSigning) em PFX AES-256 com
  senha aleatória, chave de release RSA 3072. Chave e CSR intermediários do editor apagados com `shred`.
  Nenhum valor privado impresso.
- Públicos: `docs/certificates/*.cer` substituídos (mesmos nomes); README e
  `docs/OPERATIONS-agent-signing-standard.md` com fingerprints, validade, thumbprint
  `96F033F1E4ABC769E7B3FBEA6F2687281633A8D8` e histórico de identidades.
- Fontes do master copiadas para `C:\Users\jefir\AppData\Local\Temp\nodeaccess-NA0212-80c5fd1\source`
  (sem o symlink de skill); digest `5ee035908c4b7bf28712dc2895476c005e4adbaa56c5326d2de42077b29bbbd3`
  idêntico ao WSL. Script de build `.tmp/NA-0212/windows/build-approved.ps1` derivado do aprovado no
  NA-0206 (mesmas ferramentas fixadas, staging temporário apagado ao final).

## Validação

Ran: `openssl verify` da cadeia editor→raiz R2 OK; digest das fontes conferido nas duas cópias.
Ran: raiz R2 confiada pelo responsável em `CurrentUser\Root` (a primeira tentativa caiu em
Intermediárias e foi refeita). Build Windows isolado exit 0; staging privado apagado (restou só a
chave pública). `Get-AuthenticodeSignature` executado pelo assistente via PowerShell do Windows: `nodeaccess-agent-win.exe`, `nodeaccess-desktop.exe` e
MSI `Valid`, editor `96F033F1…1633A8D8`, com carimbo de tempo. MSI SHA-256
`74E34BD0368A01F447C79AE9B8B4AAC9E55F747EFD5E1D6CF1B84C0E21D77CC4`.
Ran: `prepare-agents.mjs` importou o Windows e regenerou Linux/macOS assinados com a chave nova;
`validate-agents.mjs` PASS com a chave nova e FAIL (`Untrusted release signature`) com a chave do
NA-0206 (contraprova). Artefatos antigos guardados em `.tmp/NA-0212/old-dist/`.
Planned: imagem backend, `validate:change`, CI.

## Recuperação

Material antigo indisponível; reverter o PR restaura só os `.cer` antigos. Material novo pode ser
descartado sem efeito em produção enquanto não houver deploy.

## Pendências

- Mover `root-private.key.enc` e as senhas para backup offline cifrado.
- Reinstalar manualmente os agentes de teste já instalados.

## Diário de interações

### 2026-12-01T11:40:00-03:00 — Emissão do material novo

Usuário autorizou emitir novo material e salvar em pasta do projeto. Material emitido e públicos
documentados; importação da raiz no Windows negada pela política de permissões e não contornada.
Próximo passo: responsável confia a raiz; depois build assinado, importação e validação.

### 2026-12-01T12:00:00-03:00 — Agentes regenerados e validados

Raiz confiada pelo responsável; build assinado, verificação Authenticode e validação dos três agentes
concluídos (ver Validação). Próximo passo: imagem do backend e deploy do NA-0210.

### 2026-12-01T12:10:00-03:00 — Validação independente

Validador independente: PASS_WITH_WARNINGS. Diff só com `.cer` públicos e documentação, sem material
privado. Os `.cer` são idênticos byte a byte aos emitidos e conferem com a documentação (cadeia, EKU,
validade, fingerprints). `validate-agents` PASS e `sourceSha256` igual ao digest. Permissões 700/600
conferidas. Avisos corrigidos: transição da guarda (senhas em arquivo e raiz na estação) documentada
como pendência; horário do registro corrigido; autoria da verificação Authenticode explicitada.
