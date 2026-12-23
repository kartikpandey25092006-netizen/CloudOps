const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const puppeteer = require('puppeteer')

const frontend = path.resolve(__dirname, '..')
const repository = path.resolve(frontend, '..')
const output = path.join(repository, 'docs', 'images')
const vite = path.join(frontend, 'node_modules', 'vite', 'bin', 'vite.js')
const servers = []

async function waitFor(url, child) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`Preview server exited with code ${child.exitCode}`)
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  throw new Error(`Preview server was not ready: ${url}`)
}

async function main() {
  fs.mkdirSync(output, { recursive: true })
  for (const [app, port] of [['storefront', 4173], ['cloudops', 4174]]) {
    const child = spawn(process.execPath, [vite, 'preview', '--config', `apps/${app}/vite.config.ts`, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: frontend, stdio: 'ignore' })
    servers.push(child)
    await waitFor(`http://127.0.0.1:${port}/`, child)
  }

  const options = { headless: true }
  if (process.env.PUPPETEER_EXECUTABLE_PATH) options.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH
  const browser = await puppeteer.launch(options)
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 980, deviceScaleFactor: 1 } })
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle2' })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: path.join(output, 'storefront-desktop.png') })
    await page.click('button[aria-label="Add Orbit Desk Lamp to bag"]')
    await page.waitForFunction(() => document.querySelector('.store-cart-button b')?.textContent?.trim() === '1')
    await page.click('button[aria-label="Open cart with 1 items"]')
    await page.waitForSelector('.store-cart-drawer')
    await page.setViewport({ width: 1440, height: 1080, deviceScaleFactor: 1 })
    await new Promise(resolve => setTimeout(resolve, 2700))
    await page.screenshot({ path: path.join(output, 'storefront-cart-demo.png') })

    await page.goto('http://127.0.0.1:4174/', { waitUntil: 'networkidle2' })
    await page.waitForFunction(() => /Authentication Required|CloudOps sign-in is not configured/.test(document.body.innerText), { timeout: 15000 })
    if (await page.$('.bento-grid')) throw new Error('Dashboard metrics are visible before authentication.')
    await page.screenshot({ path: path.join(output, 'cloudops-protected-access.png') })
    console.log('Captured storefront, demo cart, and protected CloudOps access screenshots.')
  } finally {
    await browser.close()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
}).finally(() => {
  for (const child of servers) child.kill()
})
