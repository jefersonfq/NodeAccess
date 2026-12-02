# Padrão de assinatura do agente Windows

Definido no NA-0211 (2026-11-30). Complementa `docs/OPERATIONS-agent-windows-installer.md`
(como o build funciona) com o **padrão operacional**: o que é cada material, onde fica, quem
assina, como rotacionar e o que fazer em caso de perda.

## Três certificados que não se confundem

| Material | Finalidade | Onde fica | Serve para assinar o agente? |
| --- | --- | --- | --- |
| Certificado TLS do site | HTTPS de `app.nodeaccess.com.br` | VPS (proxy) | **Não** |
| Authenticode do editor (PFX + senha) | Assinar EXE, bandeja e MSI; o Windows mostra o editor | Estação de assinatura do responsável | Sim |
| Chave RSA de release (PEM ≥ 3072 bits) | Assinar o manifesto do pacote (não o binário); o agente instalado confere atualizações | Estação de assinatura do responsável | Sim, o manifesto |

Os dois últimos são independentes: perder um não compromete o outro, mas os dois são exigidos
pelo build de release.

## Padrão atual: CA privada

Confirmado pelo responsável em 2026-12-01; material emitido no NA-0212.

| Item | Valor público |
| --- | --- |
| Editor | `CN=NodeAccess Private Publisher, O=Clavinci Tecnologia, C=BR` |
| Emissor (raiz privada) | `CN=NodeAccess Private Code Signing Root R2, O=Clavinci Tecnologia, C=BR` (até 2036-11-28) |
| Validade do editor | até 2029-11-30 |
| Thumbprint SHA-1 do editor (usado pelo build) | `96F033F1E4ABC769E7B3FBEA6F2687281633A8D8` |
| Fingerprints SHA-256 | ver `docs/certificates/README.md` |

Escolha: custo zero e já confiada por quem instalou a raiz. Limitação: sem cadeia pública, o
Windows mostra alerta de editor/SmartScreen para quem não confiou na raiz. Migrar para
certificado público (por exemplo, assinatura em nuvem) é uma decisão de negócio própria e exige
outro Change ID, porque muda o editor fixado nos agentes instalados (ver Rotação).

## Guarda do material privado

- **Raiz da CA (chave privada)**: cifrada com senha própria (`root-private.key.enc` +
  `root-key-password.txt`); o destino final é offline (mídia cifrada guardada pelo responsável).
  Usada apenas para emitir ou renovar o certificado do editor; nunca na estação de build.
- **PFX do editor e chave de release**: pasta `/home/jeferson/projects/NodeAccess-signing/` no WSL
  do responsável (permissão 700, arquivos 600), vizinha do projeto e fora do repositório, do Gitleaks e
  do contexto Docker. Na estação Windows, o equivalente é `%USERPROFILE%\NodeAccessSigning\`.
- **Senha do PFX**: destino é o cofre de senhas do responsável, carregada na sessão do PowerShell
  no momento do build, nunca em histórico, chat ou variável persistente.
- **Transição (NA-0212)**: hoje a chave da raiz, as duas senhas (`pfx-password.txt`,
  `root-key-password.txt`) e o PFX estão juntos na pasta do WSL, e o build lê a senha do arquivo
  (cópia temporária apagada ao final). Pendência do responsável: mover raiz e senhas para backup
  offline e cofre; até lá, a pasta é a única cópia e a estação de build também guarda a raiz.
- **Backup**: cópia cifrada offline dos três materiais, no mesmo padrão do backup da chave da
  extensão (arquivo `.enc` com senha separada), com teste de restauração registrado.
- **Nunca**: Git, imagem Docker, VPS, pacote distribuído, chat com assistente, e-mail.

A chave **pública** de release pode ficar no WSL, fora do repositório (sugestão:
`~/.config/nodeaccess/agent-build-<frente>/release-public.pem`), e é usada para validar artefatos importados.

## Quem assina e como

O responsável executa o build assinado; o assistente prepara e valida, sem receber segredos.

1. Assistente: deixa o checkout Windows no SHA exato a publicar (mesmo `package-lock.json`) e
   confirma a versão em `apps/agent/package.json`.
2. Responsável, no PowerShell da estação de assinatura:

   ```powershell
   $s = "$env:USERPROFILE\NodeAccessSigning"
   $env:NODEACCESS_CODE_SIGN_CERTIFICATE = "$s\nodeaccess-code-signing.pfx"
   # Thumbprint esperado vem da documentação pública, nunca do próprio PFX
   $env:NODEACCESS_CODE_SIGN_THUMBPRINT = '96F033F1E4ABC769E7B3FBEA6F2687281633A8D8'
   $env:NODEACCESS_RELEASE_SIGNING_KEY  = "$s\release-private.pem"
   $env:NODEACCESS_RELEASE_PUBLIC_KEY   = "$s\release-public.pem"
   $env:NODEACCESS_TIMESTAMP_URL        = 'http://timestamp.digicert.com'
   try {
     $env:NODEACCESS_CODE_SIGN_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host 'Senha do PFX (cofre)' -AsSecureString)).Password
     apps/agent/installer/windows/build-msi.ps1
   } finally {
     Remove-Item Env:NODEACCESS_CODE_SIGN_PASSWORD -ErrorAction SilentlyContinue
   }
   ```

   O build recusa o resultado se o editor assinado não tiver o thumbprint esperado
   (`build-msi.ps1`), o que barra um PFX errado. Se o editor for renovado, atualize primeiro
   o thumbprint público nesta página e em `docs/certificates/`.
3. Assistente: importa os artefatos no WSL com `AGENT_WINDOWS_ARTIFACTS_DIR=<pasta>` e
   `NODEACCESS_RELEASE_PUBLIC_KEY`, roda `node scripts/release/validate-agents.mjs` e só então constrói a imagem do backend.
4. Registro no `implementation.md` da frente: SHA, versão do agente, `Get-AuthenticodeSignature`
   `Valid`, editor e validade. Nunca a senha nem o caminho de backups.

## Rotação

Os agentes instalados fixam em `release-trust.json` um **único** thumbprint de editor e uma **lista** de
chaves públicas de release (`AgentUpdates.ps1` recusa o que não confere).

- **Chave de release**: publicar antes uma release, assinada pela chave atual, que inclua a
  chave nova em `keys`; depois passar a assinar com a nova e remover a antiga numa release seguinte.
  Hoje `release-signing.mjs trust` grava só uma chave: suportar duas é ajuste de código (outro Change ID).
- **Certificado do editor** (renovação antes de 2027-10-24 ou troca de CA): o thumbprint muda e a
  atualização automática dos agentes instalados é recusada. Exige reinstalação manual com o pacote
  novo, ou implementar antes uma lista de editores aceitos (outro Change ID). Planejar a renovação
  com pelo menos 60 dias de antecedência.

## Perda do material privado

Se o PFX, a senha ou a chave de release não forem localizados:

1. Registrar a perda e o que se perdeu (somente nomes, sem valores) no `implementation.md`.
2. Emitir novo editor pela raiz privada (se a raiz estiver disponível) ou uma nova raiz, e gerar
   nova chave de release RSA ≥ 3072 bits.
3. Atualizar `docs/certificates/` com os novos `.cer` públicos e fingerprints, comunicar por canal
   autenticado e orientar a reinstalação manual dos agentes já instalados.
4. A versão do agente sobe; a anterior deixa de receber atualização automática.

## Checklist de release do agente

- [ ] Checkout no SHA exato; `apps/agent/package.json` com a versão nova.
- [ ] Editor dentro da validade (alerta a partir de 60 dias do vencimento).
- [ ] Build assinado executado pelo responsável; senha removida da sessão.
- [ ] `Get-AuthenticodeSignature` `Valid` no EXE, bandeja e MSI com o editor esperado.
- [ ] `node scripts/release/validate-agents.mjs` aprovado no WSL com a chave pública de release.
- [ ] Registro na frente, sem segredos.

## Histórico de identidades

| Período | Raiz | Editor (SHA-1) | Frente |
| --- | --- | --- | --- |
| até 2026-11-30 | NodeAccess Private Code Signing Root | `76B76E2F9B54ACFA058E550BAD90A6E22E330339` | NA-0206 (material privado não localizado; aposentada) |
| desde 2026-12-01 | NodeAccess Private Code Signing Root R2 | `96F033F1E4ABC769E7B3FBEA6F2687281633A8D8` | NA-0212 |
