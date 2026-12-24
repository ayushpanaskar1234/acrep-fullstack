// Launch the current local frontend/backend for the read-only browser/a11y regression.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import dotenv from 'dotenv'

const backend = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const frontend = resolve(backend, '..', 'frontend')
dotenv.config({ path: resolve(backend, '.env') })
const front = 'http://127.0.0.1:5179'
const api = 'http://127.0.0.1:5057'
const backendProcess = spawn(process.execPath, ['src/index.js'], { cwd: backend, env: { ...process.env, PORT: '5057', CORS_ORIGIN: front }, stdio: 'ignore' })
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5179', '--strictPort'], { cwd: frontend, env: { ...process.env, VITE_API_URL: api }, stdio: 'ignore' })

async function awaitHealthy(url) {
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok) return } catch { /* startup */ }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Local service did not start at ${url}`)
}

try {
  await Promise.all([awaitHealthy(`${front}/`), awaitHealthy(`${api}/api/health`)])
  const child = spawn(process.execPath, ['tests/phase8d.browser.mjs'], { cwd: backend, env: { ...process.env, ACREP_TEST_FRONT: front, ACREP_TEST_API: api }, stdio: 'inherit' })
  const code = await new Promise((resolve) => child.once('exit', resolve))
  if (code !== 0) process.exitCode = code ?? 1
} finally {
  backendProcess.kill()
  vite.kill()
}
