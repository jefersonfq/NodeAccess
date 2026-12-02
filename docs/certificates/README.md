# Certificados públicos da assinatura privada

Estes arquivos contêm somente certificados públicos. Não contêm chave privada,
senha nem autorização para assinar novos aplicativos. Desde 2026-12-01 (NA-0212) o EXE/MSI é
assinado por NodeAccess Private Publisher, emitido pela raiz privada
NodeAccess Private Code Signing Root R2. A identidade anterior (raiz sem R2) foi aposentada:
agentes instalados com ela precisam ser reinstalados.

| Arquivo | SHA-256 do certificado DER |
| --- | --- |
| nodeaccess-code-signing-root.cer | 1D393454757A6E95F3E2D6ED8D2206C72C0471949A33D81D9E402BF3F922E8C3 |
| nodeaccess-publisher.cer | AC6C4A4D1EF7CF26A66BD30D5439202A3F6802F7A85F1CE8648F74BBF1BE6711 |

Validade: raiz até 2036-11-28; editor até 2029-11-30. Thumbprint SHA-1 do editor (exibido pelo
Windows): `96F033F1E4ABC769E7B3FBEA6F2687281633A8D8`.

Confira a origem do pacote e os fingerprints por um canal confiável antes de
conceder confiança. Cada pessoa ou administrador decide a instalação dos
certificados. Nada no instalador importa a raiz automaticamente. Para o usuário
Windows que aceitar esta identidade privada, a raiz pertence ao repositório de
Autoridades de Certificação Raiz Confiáveis e o certificado do editor ao de
Editores Confiáveis. Políticas corporativas podem exigir ação do administrador.

A confiança é na identidade de assinatura, não apenas em uma versão específica.
A raiz está restrita a assinatura de código; não deve ser usada para HTTPS.
O Windows ainda pode mostrar alertas de reputação/SmartScreen ou bloquear o app
conforme a política local. Isso não equivale a um certificado público comercial.
Não desative a verificação de assinatura ou as proteções do Windows para instalar.

Verificação sem instalar certificados:

```powershell
Get-FileHash .\nodeaccess-code-signing-root.cer -Algorithm SHA256
Get-FileHash .\nodeaccess-publisher.cer -Algorithm SHA256
Get-AuthenticodeSignature .\nodeaccess-agent-windows-x64.msi
```

Consulte também `docs/OPERATIONS-agent-windows-installer.md` e o padrão de
assinatura em `docs/OPERATIONS-agent-signing-standard.md`. Material privado
permanece no armazenamento restrito do responsável pela release e não deve ser
copiado para usuários, sites, imagem Docker ou pacote de distribuição.
