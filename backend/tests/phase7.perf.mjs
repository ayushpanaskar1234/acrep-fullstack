// Bounded local smoke: three sequential samples per route, no AI calls or writes.
// Start the API in this process tree so loopback works in restricted test environments.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const backend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const port = 5055
const base = `http://127.0.0.1:${port}`
const api = spawn(process.execPath, ['src/index.js'], {
  cwd: backend,
  env: { ...process.env, PORT: String(port) },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let startupError = ''
api.stderr.on('data', (chunk) => { startupError += String(chunk).slice(0, 500) })
try {
  let ready = false
  for (let i = 0; i < 30; i++) {
    if (api.exitCode !== null) break
    try { ready = (await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(500) })).ok } catch { /* starting */ }
    if (ready) break
    await new Promise((done) => setTimeout(done, 100))
  }
  if (!ready) throw new Error(`Local API failed to start: ${startupError.slice(0, 200)}`)
  const output = {}
  for (const path of ['/api/health', '/api/categories', '/api/resources?limit=10']) {
    const ms = []
    for (let i = 0; i < 3; i++) {
      const start = performance.now()
      const r = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(10000) })
      await r.arrayBuffer()
      if (!r.ok) throw new Error(`${path} returned HTTP ${r.status}`)
      ms.push(Math.round((performance.now() - start) * 10) / 10)
    }
    output[path] = { samples_ms: ms, median_ms: [...ms].sort((a, b) => a - b)[1] }
  }
  console.log(JSON.stringify(output))
} finally {
  api.kill()
}
