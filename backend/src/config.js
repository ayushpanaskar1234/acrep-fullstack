import 'dotenv/config'
const need = (k) => { if (!process.env[k]) throw new Error(`Missing env var ${k} (see .env.example)`); return process.env[k] }
const poolSize = Number(process.env.DB_POOL_SIZE || 5)
if (!Number.isInteger(poolSize) || poolSize < 1 || poolSize > 20) throw new Error('DB_POOL_SIZE must be an integer from 1 to 20')
const jwtSecret = need('JWT_SECRET')
if (jwtSecret.length < 32 || new Set(jwtSecret).size < 10) throw new Error('JWT_SECRET must be a strong random value of at least 32 characters')
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0)
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 5) throw new Error('TRUST_PROXY_HOPS must be between 0 and 5')
const corsOrigin = (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((x) => x.trim()).filter(Boolean)
if (!corsOrigin.length || corsOrigin.some((x) => { try { const u = new URL(x); return !['http:', 'https:'].includes(u.protocol) || u.origin !== x || (process.env.NODE_ENV === 'production' && u.protocol !== 'https:') } catch { return true } })) throw new Error('CORS_ORIGIN must contain explicit valid origins (HTTPS in production)')
export const config = {
  port: Number(process.env.PORT) || 5000,
  jwtSecret,
  trustProxyHops,
  corsOrigin,
  databaseUrl: need('DATABASE_URL'),
  dbSslCaBase64: process.env.DB_SSL_CA_BASE64 || '',
  dbPoolSize: poolSize,
  ai: { baseUrl: process.env.AI_BASE_URL || '', apiKey: process.env.AI_API_KEY || '', model: process.env.AI_MODEL || '' },
}
