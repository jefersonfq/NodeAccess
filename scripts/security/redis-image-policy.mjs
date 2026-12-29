import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'

const redis = 'nodeaccess-redis:8.2.13-1'
const issue = 'CVE-2026-156562'
const cpe = 'cpe:2.3:a:redis:redis:8.2.13:*:*:*:*:*:*:*'
const compareCpe = (left, right) => left.localeCompare(right, 'en')
const identifiers = [cpe, cpe.replace(':redis:', ':redislabs:')].toSorted(compareCpe)
const server = '/usr/local/bin/redis-server'
const probe = `set -eu
ulimit -c 0
/usr/local/bin/redis-server --dir /tmp --port 0 --unixsocket /tmp/verify.sock --save '' --appendonly no --logfile /tmp/verify.log --daemonize yes --pidfile /tmp/verify.pid
cli() { /usr/local/bin/redis-cli -s /tmp/verify.sock --json "$@"; }
cli PING
cli MODULE LIST
cli COMMAND INFO VADD VREM VSIM VLINKS VCARD
/usr/local/bin/redis-cli -s /tmp/verify.sock shutdown nosave`

// Run on the same immutable ID Grype scanned. No host socket, mounts or network.
export function verifyRedisBuild(id, docker) {
  if (!/^sha256:[a-f0-9]{64}$/.test(id)) throw new Error('Invalid Redis image ID')
  const stdout = docker(['run', '--rm', '--network', 'none', '--read-only', '--cap-drop=ALL',
    '--security-opt=no-new-privileges', '--user', '999:999', '--pids-limit', '32', '--memory', '128m',
    '--tmpfs', '/tmp:rw,noexec,nosuid,nodev,mode=1777', '--tmpfs', '/data:rw,noexec,nosuid,nodev,mode=1777',
    '--entrypoint', '/bin/sh', id, '-c', probe])
  const answers = stdout.trim().split('\n').map(line => JSON.parse(line))
  if (!isDeepStrictEqual(answers, ['PONG', [], [null, null, null, null, null]])) {
    throw new Error('Redis Vector Sets absence not established')
  }
  return Object.freeze({ imageId: id, vectorSetsAbsent: true })
}

export function redisImageEvidence(ref, id, report, docker) {
  if (ref !== redis) return null
  const target = report.source?.target
  if (target?.userInput !== id) throw new Error('Redis scan identity mismatch')
  // Docker may identify an OCI index while Grype reports its platform config.
  const config = Buffer.from(target.config, 'base64')
  const digest = 'sha256:' + createHash('sha256').update(config).digest('hex')
  if (digest !== target.imageID) throw new Error('Redis config digest mismatch')
  const layers = JSON.parse(config.toString('utf8')).rootfs.diff_ids
  const local = JSON.parse(docker(['image', 'inspect', '--format', '{{json .RootFS.Layers}}', id]))
  if (!Array.isArray(layers) || !layers.length || !isDeepStrictEqual(layers, local)) {
    throw new Error('Redis filesystem mismatch')
  }
  return verifyRedisBuild(id, docker)
}

export function reviewedRedisFinding(ref, distro, match, policy, proof, now = new Date()) {
  if (ref !== redis || proof?.vectorSetsAbsent !== true || distro?.name !== 'alpine' || distro.version !== '3.22.8') return null
  if (!(now >= new Date(policy.reviewedAt) && now < new Date(policy.expiresAt))) return null
  if (!exactBinary(match.artifact) || !exactIssue(match.vulnerability) || !exactDetails(match.matchDetails)) return null
  return { reason: policy.reason }
}

function exactBinary(a) {
  return a.name === 'redis' && a.type === 'binary' && a.version === '8.2.13' &&
    isDeepStrictEqual([...a.cpes].toSorted(compareCpe), identifiers) && a.locations.length === 1 &&
    a.locations[0].path === server && a.locations[0].accessPath === server
}

function exactIssue(v) {
  return v.id === issue && v.namespace === 'nvd:cpe' && v.severity === 'High' &&
    v.dataSource === 'https://nvd.nist.gov/vuln/detail/CVE-2026-156562' &&
    v.fix?.versions?.length === 0 && v.fix.state === ''
}

function exactDetails(details) {
  return details.length === 2 && details.every(d => d.type === 'cpe-match' && d.matcher === 'stock-matcher'
    && d.found.vulnerabilityID === issue && d.searchedBy.cpes.length === 1) &&
    isDeepStrictEqual(details.flatMap(d => d.searchedBy.cpes).toSorted(compareCpe), identifiers)
}
