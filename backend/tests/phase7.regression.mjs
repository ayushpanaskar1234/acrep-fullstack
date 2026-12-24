// Starts a private local API process, then runs read-only regressions.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const backend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const port = 5056
const base = `http://127.0.0.1:${port}`
const env = { ...process.env, PORT: String(port), ACREP_API_URL: base, ACREP_SMOKE_API_URL: base }
const api = spawn(process.execPath, ['src/index.js'], { cwd: backend, env, stdio: ['ignore', 'pipe', 'pipe'] })
let startupError = ''
api.stderr.on('data', (chunk) => { startupError += String(chunk).slice(0, 500) })
try {
  let ready = false
  for (let i = 0; i < 40; i++) {
    if (api.exitCode !== null) break
    try { ready = (await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(500) })).ok } catch { /* starting */ }
    if (ready) break
    await new Promise((done) => setTimeout(done, 100))
  }
  if (!ready) throw new Error(`API did not start: ${startupError.slice(0, 200)}`)
  const scripts = [
    ...(process.env.ACREP_LIVE_AI_TEST === '1' ? ['phase6_1.live.mjs'] : []),
    'phase5.readonly.mjs', 'phase6.readonly.mjs', 'security.smoke.mjs',
  ]
  for (const name of scripts) {
    const child = spawn(process.execPath, [`tests/${name}`], { cwd: backend, env, stdio: 'inherit' })
    const code = await new Promise((done) => child.once('exit', done))
    if (code !== 0) throw new Error(`${name} failed with exit code ${code}`)
  }
  console.log('Phase 7 read-only API regressions: PASS')
} finally {
  api.kill()
}
