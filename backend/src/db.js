import pg from 'pg'
import { readFileSync } from 'node:fs'
import { config } from './config.js'
const ca = config.dbSslCaBase64
  ? Buffer.from(config.dbSslCaBase64, 'base64').toString('utf8')
  : readFileSync(new URL('../supabase-ca.crt', import.meta.url), 'utf8')
if (!/-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----/.test(ca)) throw new Error('A valid Supabase CA certificate is required')
const connectionUrl = new URL(config.databaseUrl)
if (!['postgres:', 'postgresql:'].includes(connectionUrl.protocol) || !connectionUrl.hostname) throw new Error('DATABASE_URL must be a PostgreSQL connection URL')
if (connectionUrl.searchParams.get('sslmode') === 'disable') throw new Error('DATABASE_URL cannot disable TLS')
if (['sslcert', 'sslkey', 'sslrootcert'].some((key) => connectionUrl.searchParams.has(key))) throw new Error('Put TLS configuration in backend code, not DATABASE_URL SSL parameters')
// pg's URL parser can override the explicit TLS settings when sslmode is present.
connectionUrl.searchParams.delete('sslmode')
connectionUrl.searchParams.delete('options')
const safeNumber = (value) => {
  const n = Number(value)
  if (!Number.isFinite(n) || (Number.isInteger(n) && !Number.isSafeInteger(n))) throw new RangeError('Database number exceeds JavaScript safe range')
  return n
}
pg.types.setTypeParser(1700, safeNumber) // bounded NUMERIC columns and aggregates
pg.types.setTypeParser(20, safeNumber)   // COUNT(*) and other int8 aggregates
pg.types.setTypeParser(16, (value) => value === 't' ? 1 : 0) // preserve numeric flag API contract
export const pool = new pg.Pool({ connectionString: connectionUrl.toString(), max: config.dbPoolSize,
  connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000,
  ssl: { ca, rejectUnauthorized: true },
  options: '-c search_path=acrep,pg_catalog,pg_temp -c TimeZone=UTC' })
pool.on('error', () => console.error('An idle PostgreSQL connection failed'))
export async function tx(fn) {
  const c = await pool.connect()
  try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r }
  catch (e) { await c.query('ROLLBACK'); throw e } finally { c.release() }
}
