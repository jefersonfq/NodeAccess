import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { writeFile, readFile, chmod } from 'node:fs/promises'
import path from 'node:path'
const { resolveExecutable } = createRequire(import.meta.url)('../shared/trusted-executable.cjs')


/** Only synthetic PKI in the caller's private disposable directory. */
export async function createTlsFixture(directory, subnet) {
  function openssl(args) {
    const result = spawnSync(resolveExecutable('openssl'), args, { cwd: directory, encoding: 'utf8', timeout: 15000, maxBuffer: 65536 })
    if (result.status !== 0 || result.error) throw new Error('TLS_FIXTURE_FAILED')
  }
  await writeFile(path.join(directory, 'ca.cnf'), '[req]\ndistinguished_name=dn\nx509_extensions=v3_ca\nprompt=no\n[dn]\nCN=Disposable NodeAccess CA\n[v3_ca]\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid:always,issuer\n', { mode: 0o600 })
  openssl(['req', '-config', 'ca.cnf', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', 'ca.key', '-out', 'ca.pem', '-days', '2'])
  for (const name of ['server', 'client']) {
    openssl(['req', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', `/CN=${name}.radius.example.test`])
    await writeFile(path.join(directory, `${name}.ext`), `basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=${name === 'server' ? 'serverAuth' : 'clientAuth'}\nsubjectAltName=DNS:${name}.radius.example.test\n`, { mode: 0o600 })
    openssl(['x509', '-req', '-in', `${name}.csr`, '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-out', `${name}.pem`, '-days', '1', '-extfile', `${name}.ext`])
  }
  for (const name of ['ca.key', 'ca.pem', 'server.key', 'server.pem', 'client.key', 'client.pem']) await chmod(path.join(directory, name), 0o600)
  openssl(['verify', '-CAfile', 'ca.pem', 'server.pem', 'client.pem'])
  await writeFile(path.join(directory, 'radsec'), `listen {
 ipaddr = *
 port = 2083
 type = auth
 proto = tcp
 virtual_server = default
 clients = radsec
 limit {
  max_connections = 16
  idle_timeout = 10
 }
 tls {
  private_key_file = /run/radius-lab/server.key
  certificate_file = /run/radius-lab/server.pem
  ca_file = /run/radius-lab/ca.pem
  ca_path = /run/radius-lab
  require_client_cert = yes
  tls_min_version = "1.2"
 }
}
clients radsec {
 client laboratory_tls {
  ipaddr = ${subnet}
  proto = tls
  secret = radsec
  require_message_authenticator = yes
 }
}
`, { mode: 0o600 })
  return { serverName: 'server.radius.example.test', caCert: await readFile(path.join(directory, 'ca.pem'), 'utf8'), clientCert: await readFile(path.join(directory, 'client.pem'), 'utf8'), clientKey: await readFile(path.join(directory, 'client.key'), 'utf8') }
}
