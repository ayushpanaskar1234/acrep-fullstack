import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const categories = { items: [{ id: 1, name: 'EV Chargers' }, { id: 2, name: 'Parking' }] }
const emptyResults = { items: [], total: 0, page: 1, page_size: 12 }
const filters = (category) => ({ source: 'external-ai', filters: { category, max_price: 100, min_rating: null, location: 'Pune', near_me: false, sort: 'relevance', keywords: [] } })

let server, browser, origin
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))

async function freePort() {
  const listener = createServer()
  await new Promise((resolve) => listener.listen(0, '127.0.0.1', resolve))
  const port = listener.address().port
  await new Promise((resolve) => listener.close(resolve))
  return port
}

async function waitForServer(url) {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url)).ok) return } catch { /* server is starting */ }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Vite test server did not start')
}

before(async () => {
  origin = `http://127.0.0.1:${await freePort()}`
  server = spawn(process.execPath, [vite, '--host', '127.0.0.1', '--port', new URL(origin).port, '--strictPort'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, VITE_API_URL: origin }, stdio: 'ignore',
  })
  await waitForServer(origin)
  browser = await chromium.launch(process.env.PLAYWRIGHT_CHROME_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROME_PATH } : { channel: 'chrome' })
})

after(async () => { await browser?.close(); server?.kill() })

async function mockBase(page) {
  const resourceUrls = []
  await page.route('**/api/resources*', (route) => { resourceUrls.push(route.request().url()); return route.fulfill({ json: emptyResults }) })
  return resourceUrls
}

test('AI category is applied after delayed categories load', async () => {
  const page = await browser.newPage()
  try {
    let releaseCategories
    await mockBase(page)
    await page.route('**/api/categories', (route) => { releaseCategories = () => route.fulfill({ json: categories }) })
    await page.route('**/api/intelligence/search/interpret', (route) => route.fulfill({ json: filters('EV Chargers') }))
    await page.goto(`${origin}/explore`)
    await page.getByLabel('Describe what you need').fill('Find an EV charger under ₹100 in Pune')
    await page.getByRole('button', { name: 'Interpret search' }).click()
    await page.getByRole('status').filter({ hasText: 'category filter will apply' }).waitFor()
    assert.equal(await page.getByLabel('Category').inputValue(), '')
    assert.equal(typeof releaseCategories, 'function')
    const filteredRequest = page.waitForRequest((request) => request.url().includes('/api/resources?') && new URL(request.url()).searchParams.get('category_id') === '1')
    await releaseCategories()
    await filteredRequest
    await page.waitForFunction(() => document.querySelector('label select')?.value === '1')
    assert.equal(await page.getByLabel('Category').inputValue(), '1')
  } finally { await page.close() }
})

test('failed categories can be retried without losing the AI category', async () => {
  const page = await browser.newPage()
  try {
    let calls = 0
    await mockBase(page)
    await page.route('**/api/categories', (route) => { calls++; return route.fulfill(calls === 1 ? { status: 503, json: { error: { message: 'Unavailable' } } } : { json: categories }) })
    await page.route('**/api/intelligence/search/interpret', (route) => route.fulfill({ json: filters('EV Chargers') }))
    await page.goto(`${origin}/explore`)
    await page.getByRole('button', { name: 'Retry categories' }).waitFor()
    await page.getByLabel('Describe what you need').fill('Find an EV charger under ₹100 in Pune')
    await page.getByRole('button', { name: 'Interpret search' }).click()
    await page.getByRole('status').filter({ hasText: 'category filter will apply' }).waitFor()
    await page.getByRole('button', { name: 'Retry categories' }).click()
    await page.waitForFunction(() => document.querySelector('label select')?.value === '1')
    assert.equal(await page.getByLabel('Category').inputValue(), '1')
    assert.equal(calls, 2)
  } finally { await page.close() }
})

test('unknown AI category reports a warning and preserves other filters', async () => {
  const page = await browser.newPage()
  try {
    await mockBase(page)
    await page.route('**/api/categories', (route) => route.fulfill({ json: categories }))
    await page.route('**/api/intelligence/search/interpret', (route) => route.fulfill({ json: filters('Unknown category') }))
    await page.goto(`${origin}/explore`)
    await page.waitForFunction(() => document.querySelector('label select')?.options.length === 3)
    await page.getByLabel('Describe what you need').fill('Find something under ₹100 in Pune')
    await page.getByRole('button', { name: 'Interpret search' }).click()
    await page.getByRole('alert').filter({ hasText: 'suggested category' }).waitFor()
    assert.equal(await page.getByLabel('Category').inputValue(), '')
    assert.equal(await page.getByLabel('Maximum ₹/hr').inputValue(), '100')
    assert.equal(await page.getByLabel('Area or address').inputValue(), 'Pune')
  } finally { await page.close() }
})

test('conventional search and sorting still send structured filters', async () => {
  const page = await browser.newPage()
  try {
    const urls = await mockBase(page)
    await page.route('**/api/categories', (route) => route.fulfill({ json: categories }))
    await page.goto(`${origin}/explore`)
    await page.getByRole('textbox', { name: 'Search resources' }).fill('charger')
    await page.getByLabel('Sort by').selectOption('price_asc')
    await page.waitForFunction(() => document.querySelector('input[aria-label="Search resources"]')?.value === 'charger')
    const request = await page.waitForRequest((r) => {
      const u = new URL(r.url()); return u.pathname === '/api/resources' && u.searchParams.get('q') === 'charger' && u.searchParams.get('sort') === 'price_asc'
    })
    assert.ok(request)
    assert.ok(urls.length > 0)
  } finally { await page.close() }
})
