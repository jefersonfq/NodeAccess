import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { IMAGE } from './lab.mjs'

/** Called only after laboratory opt-in; never accepts a mutable runtime tag. */
export async function prepareFullstackImages({ execute, directory, dependencies, read = readFile }) {
  const prepared = { ...dependencies, freeradius: IMAGE }
  for (const [name, reference] of Object.entries(prepared)) {
    if (!/^[a-z0-9/.-]+@sha256:[a-f0-9]{64}$/.test(reference)) throw new Error('RADIUS_IMAGE_REFERENCE_INVALID')
    if ((await execute(['image', 'inspect', reference])).code !== 0) {
      if ((await execute(['pull', reference], 300_000)).code !== 0) throw new Error(`RADIUS_IMAGE_PULL_FAILED_${name.toUpperCase()}`)
      if ((await execute(['image', 'inspect', reference])).code !== 0) throw new Error(`RADIUS_IMAGE_INSPECTION_FAILED_${name.toUpperCase()}`)
    }
  }
  const iidfile = path.join(directory, 'runtime.iid')
  const built = await execute(['build', '-f', 'docker/backend.Dockerfile', '--target', 'runtime', '--iidfile', iidfile, '.'], 600_000)
  if (built.code !== 0) throw new Error('RADIUS_RUNTIME_BUILD_FAILED')
  let runtime
  try { runtime = (await read(iidfile, 'utf8')).trim() } catch { throw new Error('RADIUS_RUNTIME_ID_MISSING') }
  if (!/^sha256:[a-f0-9]{64}$/.test(runtime)) throw new Error('RADIUS_RUNTIME_ID_INVALID')
  const inspected = await execute(['image', 'inspect', '--format', '{{.Id}}', runtime])
  if (inspected.code !== 0 || inspected.stdout.trim() !== runtime) throw new Error('RADIUS_RUNTIME_ID_MISMATCH')
  return { ...prepared, runtime }
}
