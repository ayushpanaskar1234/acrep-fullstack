import dotenv from 'dotenv'
import { chromium, firefox, webkit } from '../../frontend/node_modules/playwright/index.mjs'
import AxeBuilder from '../../frontend/node_modules/@axe-core/playwright/dist/index.mjs'

dotenv.config({ path: new URL('../.env', import.meta.url) })
if (!process.env.DEMO_PASSWORD) throw new Error('Private demo password is not configured')

const front = process.env.ACREP_TEST_FRONT || 'https://acrep-fullstack.vercel.app'
const api = process.env.ACREP_TEST_API || 'https://acrep-api-ayushpanaskar1234.onrender.com'
const engine = process.env.ACREP_BROWSER || 'chromium'
const browserType = { chromium, firefox, webkit }[engine]
if (!browserType) throw new Error('Unsupported browser engine')
const browser = await browserType.launch(engine === 'chromium' ? { channel: 'chrome', headless: true } : { headless: true })
const results = []
const blocked = []
const failures = []
const checks = []
const accessibility = []
const navigationCancelledRequests = []
const auditedPaths = new Set()

async function audit(page, label) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  accessibility.push({ page: label, violations: violations.map((v) => ({ id: v.id, impact: v.impact, count: v.nodes.length, targets: v.nodes.slice(0, 3).map((n) => n.target) })) })
}

async function session(role, email) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.route(`${api}/api/**`, async (route) => {
    const req = route.request()
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method()) || (req.method() === 'POST' && ['/api/auth/login', '/api/intelligence/pricing', '/api/intelligence/description'].includes(new URL(req.url()).pathname))) return route.continue()
    blocked.push(`${req.method()} ${new URL(req.url()).pathname}`)
    return route.abort()
  })
  page.on('response', (response) => {
    if (response.url().startsWith(`${api}/api/`) && response.status() >= 400) failures.push(`${role} ${response.status()} ${new URL(response.url()).pathname}`)
  })
  page.on('pageerror', (error) => failures.push(`${role} browser exception: ${error.name}`))
  page.on('console', (message) => { if (message.type() === 'error') failures.push(`${role} console error`) })
  page.on('requestfailed', (request) => { const reason = request.failure()?.errorText; if (/^(net::ERR_ABORTED|Load request cancelled)$/.test(reason ?? '')) navigationCancelledRequests.push(`${role} ${new URL(request.url()).pathname}`); else failures.push(`${role} failed request: ${new URL(request.url()).pathname} (${reason})`) })
  await page.goto(`${front}/login`, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(process.env.DEMO_PASSWORD)
  await page.getByRole('button', { name: 'Log in' }).click()
  await page.waitForURL('**/dashboard', { timeout: 30000 })
  results.push(`${role}: login and dashboard passed`)
  return { context, page }
}

async function visit(page, role, path, expected) {
  await page.goto(`${front}${path}`, { waitUntil: 'domcontentloaded' })
  await page.getByText(expected, { exact: false }).first().waitFor({ timeout: 30000 })
  await page.waitForTimeout(700)
  const text = await page.locator('body').innerText()
  if (/Could not load|Internal server error|Something went wrong|Try again/.test(text)) throw new Error(`${role} ${path}: error state visible`)
  if (!auditedPaths.has(path)) { await audit(page, path); auditedPaths.add(path) }
  results.push(`${role}: ${path} passed`)
}

try {
  const anonymousContext = await browser.newContext()
  const anonymous = await anonymousContext.newPage()
  await anonymous.goto(`${front}/dashboard`, { waitUntil: 'domcontentloaded' })
  await anonymous.waitForURL('**/login', { timeout: 15000 })
  results.push('anonymous protected-route redirect passed')
  await anonymous.goto(front, { waitUntil: 'domcontentloaded' })
  await anonymous.getByText('Find the right resource').waitFor()
  await audit(anonymous, 'landing')
  await anonymous.goto(`${front}/explore`, { waitUntil: 'domcontentloaded' })
  await anonymous.getByLabel('Search resources').waitFor()
  await audit(anonymous, 'explore')
  await anonymousContext.close()

  const borrower = await session('borrower', 'borrower1@acrep.demo')
  for (const [path, expected] of [['/bookings', 'My bookings'], ['/payments', 'Payment history'], ['/recommendations', 'Recommendations'], ['/notifications', 'Notifications'], ['/profile', 'Profile'], ['/favourites', 'Favourites']]) await visit(borrower.page, 'borrower', path, expected)
  await borrower.page.goto(`${front}/bookings`, { waitUntil: 'domcontentloaded' })
  await borrower.page.getByRole('button', { name: 'Past' }).click()
  await borrower.page.locator('main a[href^="/resources/"]').first().waitFor({ timeout: 30000 })
  results.push('borrower past booking history contains records')
  await borrower.page.goto(`${front}/payments`, { waitUntil: 'domcontentloaded' })
  await borrower.page.locator('tbody tr').first().waitFor({ timeout: 30000 })
  await borrower.page.getByRole('button', { name: 'Receipt' }).first().click()
  await borrower.page.getByText('Simulated transaction — not a real payment receipt.').waitFor()
  await borrower.page.getByRole('button', { name: 'Close' }).click()
  results.push('borrower existing simulated payment and receipt rendered')
  const ranked = await (await fetch(`${api}/api/resources?sort=rating`, { signal: AbortSignal.timeout(30000) })).json()
  const reviewed = ranked.items.find((item) => item.review_count > 0)
  if (!reviewed) throw new Error('No reviewed resource available for browser check')
  await borrower.page.goto(`${front}/resources/${reviewed.id}`, { waitUntil: 'domcontentloaded' })
  await borrower.page.getByRole('heading', { name: /^Reviews/ }).waitFor({ timeout: 30000 })
  await borrower.page.getByText(/\/5/).first().waitFor({ timeout: 30000 })
  results.push('existing resource reviews rendered')
  await borrower.page.goto(`${front}/resources/new`, { waitUntil: 'domcontentloaded' })
  await borrower.page.getByText('Not authorised', { exact: true }).waitFor()
  results.push('borrower owner-route denial passed')
  await borrower.page.getByRole('button', { name: 'Log out' }).click()
  await borrower.page.waitForTimeout(1000)
  const borrowerLogout = await borrower.page.evaluate(() => ({ path: location.pathname, tokenCleared: !sessionStorage.getItem('acrep_token') }))
  if (borrowerLogout.tokenCleared && ['/', '/login'].includes(borrowerLogout.path)) results.push('borrower logout passed')
  else failures.push(`borrower logout state: ${JSON.stringify(borrowerLogout)}`)
  await borrower.context.close()

  const owner = await session('owner', 'owner1@acrep.demo')
  await owner.page.getByText('Resources by category (platform)').waitFor({ timeout: 30000 })
  await owner.page.waitForTimeout(800)
  await audit(owner.page, 'owner dashboard')
  for (const [path, expected] of [['/owner/bookings', 'Booking'], ['/my-resources', 'My resources'], ['/payments', 'Payment history'], ['/recommendations', 'Recommendations'], ['/analytics', 'Historical demand insights'], ['/notifications', 'Notifications'], ['/profile', 'Profile']]) await visit(owner.page, 'owner', path, expected)
  await owner.page.goto(`${front}/payments`, { waitUntil: 'domcontentloaded' })
  await owner.page.getByRole('button', { name: 'Received' }).click()
  await owner.page.locator('tbody tr').first().waitFor({ timeout: 30000 })
  results.push('owner received simulated payment history rendered')
  await owner.page.goto(`${front}/bookings`, { waitUntil: 'domcontentloaded' })
  await owner.page.getByText('Not authorised', { exact: true }).waitFor()
  results.push('owner borrower-route denial passed')
  await owner.page.goto(`${front}/resources/new`, { waitUntil: 'domcontentloaded' })
  await owner.page.getByText('Add a resource', { exact: true }).waitFor()
  await audit(owner.page, 'Add Resource')
  await owner.page.getByLabel('Resource name').fill('Temporary preview only')
  await owner.page.getByLabel('Category').selectOption({ index: 1 })
  await owner.page.getByLabel('Resource address').fill('Baner, Pune')
  await owner.page.getByRole('button', { name: 'Suggest a range' }).click()
  await owner.page.getByRole('status').first().waitFor({ timeout: 30000 })
  results.push('owner Add Resource smart pricing passed')
  await owner.page.getByRole('button', { name: 'Generate description' }).click()
  await owner.page.getByText(/External AI draft|Local template draft/).waitFor({ timeout: 45000 })
  checks.push(`descriptionSource:${(await owner.page.getByText(/External AI draft|Local template draft/).innerText()).startsWith('External') ? 'external' : 'fallback'}`)
  results.push('owner Add Resource description draft passed')
  await owner.page.goto(`${front}/my-resources`, { waitUntil: 'domcontentloaded' })
  const edit = owner.page.getByRole('link', { name: 'Edit', exact: true }).first()
  await edit.waitFor({ timeout: 30000 })
  await edit.click()
  await owner.page.getByText('Edit resource', { exact: true }).waitFor()
  await owner.page.getByRole('button', { name: 'Suggest a range' }).click()
  await owner.page.getByRole('status').first().waitFor({ timeout: 30000 })
  results.push('owner Edit Resource smart pricing passed')
  await owner.page.getByRole('button', { name: 'Log out' }).click()
  await owner.page.waitForTimeout(1000)
  const ownerLogout = await owner.page.evaluate(() => ({ path: location.pathname, tokenCleared: !sessionStorage.getItem('acrep_token') }))
  if (ownerLogout.tokenCleared && ['/', '/login'].includes(ownerLogout.path)) results.push('owner logout passed')
  else failures.push(`owner logout state: ${JSON.stringify(ownerLogout)}`)
  await owner.context.close()
} catch (error) {
  failures.push(`test stopped: ${error.message.replace(/borrower\d?@acrep\.demo|owner\d?@acrep\.demo/g, '[demo account]')}`)
} finally {
  await browser.close()
  console.log(JSON.stringify({ passed: results, checks, blockedWrites: blocked, navigationCancelledRequests: navigationCancelledRequests.length, accessibility, failures }, null, 2))
  if (failures.length || blocked.length) process.exitCode = 1
}
