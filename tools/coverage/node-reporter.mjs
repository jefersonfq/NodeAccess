import { collectNodeDiagnostic, nodeDiagnosticInput } from './node-diagnostics.mjs'
export default async function* reporter(events) {
  const input = nodeDiagnosticInput(process.cwd())
  const result = await collectNodeDiagnostic(events, { root: process.cwd(), files: input?.files ?? [], runId: input?.runId })
  yield JSON.stringify(result) + '\n'
}
