# Padrão de assinatura do agente Windows

Definido no NA-0211 (2026-11-30). Complementa `docs/OPERATIONS-agent-windows-installer.md`
(como o build funciona) com o **padrão operacional**: o que é cada material, onde fica, quem
assina, como rotacionar e o que fazer em caso de perda.

## Três certificados que não se confundem

| Material | Finalidade | Onde fica | Serve para assinar o agente? |
| --- | --- | --- | --- |
| Certificado TLS do site | HTTPS de `app.nodeaccess.com.br` | VPS (proxy) | **Não** |
| Authenticode do editor (PFX + senha) | Assinar EXE, bandeja e MSI; o Windows mostra o editor | Estação de assinatura do responsável | Sim |
| Chave RSA de release (PEM ≥ 3072 bits) | Assinar o manifesto; o agente instalado confere atualizações | Estação de assinatura do responsável | Sim |

Os dois últimos são independentes: perder um não compromete o outro, mas os dois são exigidos
pelo build de release.

## Padrão atual: CA privada

| Item | Valor público |
| --- | --- |
| Editor | `CN=NodeAccess Private Publisher, O=Clavinci Tecnologia` |
| Emissor (raiz privada) | `CN=NodeAccess Private Code Signing Root, O=Clavinci Tecnologia` |
| Validade do editor | até 2027-10-24 |
| Fingerprints SHA-256 | ver `docs/certificates/README.md` |

Escolha: custo zero e já confiada por quem instalou a raiz. Limitação: sem cadeia pública, o
Windows mostra alerta de editor/SmartScreen para quem não confiou na raiz. Migrar para
certificado público (por exemplo, assinatura em nuvem) é uma decisão de negócio própria e exige
outro Change ID, porque muda o editor fixado nos agentes instalados (ver Rotação).

## Guarda do material privado

- **Raiz da CA (chave privada)**: somente offline (mídia cifrada guardada pelo responsável).
  Usada apenas para emitir ou renovar o certificado do editor; nunca na estação de build.
- **PFX do editor e chave de release**: pasta `%USERPROFILE%\NodeAccessSigning\` na estação
  Windows do responsável, com ACL restrita ao próprio usuário, fora de qualquer repositório.
- **Senha do PFX**: no cofre de senhas do responsável; carregada na sessão do PowerShell no
  momento do build, nunca em arquivo, histórico, chat ou variável persistente.
- **Backup**: cópia cifrada offline dos três materiais, no mesmo padrão do backup da chave da
  extensão (arquivo `.enc` com senha separada), com teste de restauração registrado.
- **Nunca**: Git, imagem Docker, VPS, pacote distribuído, chat com assistente, e-mail.

A chave **pública** de release pode ficar no WSL (`~/.config/nodeaccess/agent-build-*/release-public.pem`)
e é usada para validar artefatos importados.

## Quem assina e como

O responsável executa o build assinado; o assistente prepara e valida, sem receber segredos.

1. Assistente: deixa o checkout Windows no SHA exato a publicar (mesmo `package-lock.json`) e
   confirma a versão em `apps/agent/package.json`.
2. Responsável, no PowerShell da estação de assinatura:

   ```powershell
   $s = "$env:USERPROFILE\NodeAccessSigning"
   $env:NODEACCESS_CODE_SIGN_CERTIFICATE = "$s\nodeaccess-code-signing.pfx"
   $env:NODEACCESS_CODE_SIGN_PASSWORD   = [Net.NetworkCredential]::new('', (Read-Host 'Senha do PFX (cofre)' -AsSecureString)).Password
   $env:NODEACCESS_CODE_SIGN_THUMBPRINT = (Get-PfxCertificate $env:NODEACCESS_CODE_SIGN_CERTIFICATE).Thumbprint
   $env:NODEACCESS_RELEASE_SIGNING_KEY  = "$s\release-private.pem"
   $env:NODEACCESS_RELEASE_PUBLIC_KEY   = "$s\release-public.pem"
   $env:NODEACCESS_TIMESTAMP_URL        = 'http://timestamp.digicert.com'
   apps/agent/installer/windows/build-msi.ps1
   Remove-Item Env:NODEACCESS_CODE_SIGN_PASSWORD
   ```

   Confira que o thumbprint obtido é o do editor esperado antes de continuar.
3. Assistente: importa os artefatos no WSL com `AGENT_WINDOWS_ARTIFACTS_DIR=<pasta>` e
   `NODEACCESS_RELEASE_PUBLIC_KEY`, roda `validate-agents` e só então constrói a imagem do backend.
4. Registro no `implementation.md` da frente: SHA, versão do agente, `Get-AuthenticodeSignature`
   `Valid`, editor e validade. Nunca a senha nem o caminho de backups.

## Rotação

Os agentes instalados fixam em `trust.json` um **único** thumbprint de editor e uma **lista** de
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
- [ ] `validate-agents` aprovado no WSL com a chave pública de release.
- [ ] Registro na frente, sem segredos.
