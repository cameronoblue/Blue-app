import { test, expect, type Page } from '@playwright/test'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { jsPDF } from 'jspdf'
test.use({ actionTimeout: 10000 })

async function login(page: Page) {
  const username = process.env.BLUE_E2E_USERNAME, password = process.env.BLUE_E2E_PASSWORD
  test.skip(!username || !password, 'Development admin credentials required.')
  await page.goto('/sign-in'); await page.getByLabel('Username', { exact: true }).fill(username!); await page.getByLabel('Password', { exact: true }).fill(password!)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click(); await expect(page).toHaveURL(/\/apps$/)
}
async function number(page: Page, label: string, value: string) { await page.getByLabel(label, { exact: true }).fill(value); await page.getByLabel(label, { exact: true }).press('Tab') }
async function downloaded(page: Page, button: string) {
  const promise = page.waitForEvent('download'); await page.getByRole('button', { name: button, exact: true }).click(); const download = await promise
  return readFile((await download.path())!)
}
async function inspectPdf(page: Page, bytes: Buffer) {
  return page.evaluate(async input => {
    // Read the actual generated PDF in the browser, including rendering page 1.
    const modulePath = '/node_modules/pdfjs-dist/build/pdf.mjs'
    const pdfjs = await import(/* @vite-ignore */ modulePath)
    pdfjs.GlobalWorkerOptions.workerSrc = '/node_modules/pdfjs-dist/build/pdf.worker.min.mjs'
    const task = pdfjs.getDocument({ data: new Uint8Array(input), useSystemFonts: true })
    const pdf = await task.promise, page = await pdf.getPage(1), viewport = page.getViewport({ scale: 1 })
    const canvas = document.createElement('canvas'); canvas.width = viewport.width * 2; canvas.height = viewport.height * 2
    await page.render({ canvas, viewport: page.getViewport({ scale: 2 }) }).promise
    const result = { pages: pdf.numPages, width: viewport.width, height: viewport.height, png: canvas.toDataURL().split(',')[1] }
    await task.destroy(); return result
  }, [...bytes])
}
test('admin uploads a design and font, binds records, edits/positions text, saves, and exports real tag files', async ({ page }) => {
  test.setTimeout(180000)
  await login(page); await page.setViewportSize({ width: 1600, height: 1000 })
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message))
  await page.locator('.app-card').filter({ hasText: 'Auto Tag' }).click()
  await page.getByRole('button', { name: 'New design', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Design studio.', exact: true })).toBeVisible()
  await page.getByLabel('Design name', { exact: true }).fill(`Auto Tag test ${Date.now()}`)
  const image = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 700; c.height = 450; const x = c.getContext('2d')!; x.fillStyle = '#f4f1e9'; x.fillRect(0, 0, 700, 450); x.fillStyle = '#234ec4'; x.fillRect(0, 0, 700, 70); x.strokeStyle = '#234ec4'; x.lineWidth = 6; x.strokeRect(20, 90, 660, 340); return c.toDataURL().split(',')[1] })
  await page.getByLabel('Upload design', { exact: true }).setInputFiles({ name: 'event-design.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') })
  await expect(page.getByText('Design imported', { exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Data (0)', exact: true }).click()
  await page.getByLabel('Paste a table or CSV', { exact: true }).fill('Name,Title\nCameron Blue,Host\n"Taylor, Morgan",Guest\nAn exceptionally long full name that needs to fit,Speaker')
  await page.getByRole('button', { name: 'Import data', exact: true }).click()
  await expect(page.getByText('3 records · 2 columns', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Variable text', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Data column', exact: true })).toContainText('Name')
  await number(page, 'Font size (pt)', '30')
  await page.getByRole('tab', { name: 'Design', exact: true }).click()
  await page.getByLabel('Upload your own font', { exact: true }).setInputFiles('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2')
  await expect(page.getByText('Font added to your library', { exact: true })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Font family', exact: true })).toContainText('geist-latin-wght-normal.woff2')
  await page.getByRole('button', { name: 'Fixed text', exact: true }).click()
  await page.getByLabel('Text content', { exact: true }).fill('WELCOME TO BLUE')
  await number(page, 'Font size (pt)', '12'); await number(page, 'Box height (%)', '15'); await number(page, 'Y (%)', '80')
  await page.getByRole('button', { name: '{{Name}}', exact: true }).click()
  const stage = page.locator('canvas')
  await stage.scrollIntoViewIfNeeded(); const box = (await stage.boundingBox())!
  await page.mouse.move(box.x + box.width * .5, box.y + box.height * .5); await page.mouse.down(); await page.mouse.move(box.x + box.width * .55, box.y + box.height * .45, { steps: 8 }); await page.mouse.up()
  await expect(page.getByLabel('X (%)', { exact: true })).toHaveValue('15')
  await stage.press('ArrowRight'); await expect(page.getByLabel('X (%)', { exact: true })).toHaveValue('15.1')
  await page.getByRole('button', { name: 'Undo design change', exact: true }).click(); await expect(page.getByLabel('X (%)', { exact: true })).toHaveValue('15')
  await page.getByRole('button', { name: 'Redo design change', exact: true }).click(); await expect(page.getByLabel('X (%)', { exact: true })).toHaveValue('15.1')
  await stage.scrollIntoViewIfNeeded(); const resize = (await stage.boundingBox())!
  await page.mouse.move(resize.x + resize.width * .951, resize.y + resize.height * .6); await page.mouse.down(); await page.mouse.move(resize.x + resize.width * .801, resize.y + resize.height * .56, { steps: 8 }); await page.mouse.up()
  await expect(page.getByLabel('Box width (%)', { exact: true })).toHaveValue('65')
  await page.getByRole('button', { name: 'Save design', exact: true }).click(); await expect(page.getByRole('button', { name: 'Save design', exact: true })).toBeDisabled()
  await page.reload(); await expect(page.getByRole('heading', { name: 'Design studio.', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '{{Name}}', exact: true }).click()
  await expect(page.getByLabel('Box width (%)', { exact: true })).toHaveValue('65')
  await expect(page.getByRole('combobox', { name: 'Font family', exact: true })).toContainText('geist-latin-wght-normal.woff2')
  await page.getByRole('button', { name: 'Next tag record', exact: true }).click(); await page.getByRole('button', { name: 'Next tag record', exact: true }).click()
  await expect(page.getByText(/Text is clipped in:/)).toHaveCount(0)
  expect(await page.getByLabel('Design name', { exact: true }).evaluate(el => el.getBoundingClientRect().right <= el.closest('.panel')!.getBoundingClientRect().right)).toBe(true)
  await page.screenshot({ path: 'artifacts/auto-tag-editor-desktop.png', fullPage: true })
  await page.getByRole('button', { name: 'Export batch', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Generate 3 tags', exact: true })).toBeEnabled()
  const pdf = await downloaded(page, 'Generate 3 tags')
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF')
  const parsed = await inspectPdf(page, pdf)
  expect(parsed.pages).toBe(3); expect(parsed.width).toBeCloseTo(252, 1); expect(parsed.height).toBeCloseTo(162, 1)
  await mkdir('artifacts', { recursive: true }); await writeFile('artifacts/auto-tag-export-first-page.png', Buffer.from(parsed.png, 'base64'))
  await page.getByRole('combobox', { name: 'Download format', exact: true }).click(); await page.getByRole('option', { name: 'PDF — US Letter print sheets', exact: true }).click()
  await expect(page.getByText('8 tags per sheet · 1 sheet', { exact: true })).toBeVisible()
  const sheets = await inspectPdf(page, await downloaded(page, 'Generate 3 tags'))
  expect(sheets.pages).toBe(1); expect(sheets.width).toBeCloseTo(612, 1); expect(sheets.height).toBeCloseTo(792, 1)
  await page.getByRole('combobox', { name: 'Download format', exact: true }).click(); await page.getByRole('option', { name: 'PNG images in a ZIP', exact: true }).click()
  const zip = unzipSync(new Uint8Array(await downloaded(page, 'Generate 3 tags'))), files = Object.values(zip)
  expect(files).toHaveLength(3); expect(Buffer.from(files[0]).readUInt32BE(16)).toBe(1050); expect(Buffer.from(files[0]).readUInt32BE(20)).toBe(675)
  expect(Buffer.from(files[0]).equals(Buffer.from(files[1]))).toBe(false)
  await writeFile('artifacts/auto-tag-export-first.png', files[0])
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: 'artifacts/auto-tag-editor-mobile.png', fullPage: true })
  expect(errors).toEqual([])
})

test('PDF background imports page one and unsaved navigation can be cancelled', async ({ page }) => {
  test.setTimeout(90000)
  await login(page); await page.goto('/auto-tag'); await page.getByRole('button', { name: 'New design', exact: true }).click()
  const pdf = new jsPDF({ unit: 'mm', format: [90, 60], orientation: 'landscape' }); pdf.setFillColor('#173fab'); pdf.rect(0, 0, 90, 60, 'F'); pdf.setTextColor('#ffffff'); pdf.setFontSize(22); pdf.text('EVENT', 8, 18); pdf.addPage(); pdf.text('NOT PAGE ONE', 8, 18)
  await page.getByLabel('Upload design', { exact: true }).setInputFiles({ name: 'artwork.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf.output('arraybuffer')) })
  await expect(page.getByText('Design imported', { exact: true })).toBeVisible({ timeout: 20000 })
  await expect(page.getByRole('combobox', { name: 'Saved design image', exact: true })).toContainText('artwork (page 1).png')
  await page.getByRole('link', { name: 'Auto Tag', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Leave your unsaved design?', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Keep editing', exact: true }).click()
  await page.getByRole('button', { name: 'Save design', exact: true }).click(); await expect(page.getByRole('button', { name: 'Save design', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Export batch', exact: true }).click()
  const result = await inspectPdf(page, await downloaded(page, 'Generate 1 tag'))
  expect(result.pages).toBe(1)
})
