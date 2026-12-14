/* Pruebas visuales y funcionales básicas. Ejecutar con node tests/smoke.cjs. */
const { chromium } = require('playwright');
const path = require('node:path');
const assert = require('node:assert/strict');
const fs = require('node:fs');

(async () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'Debe existir el script de ReyTV');
  new Function(script);
  for (const name of ['netflix', 'youtube', 'prime', 'disney', 'twitch']) {
    assert.ok(html.includes(`id:'${name}'`), `Debe estar incluido ${name}`);
  }
  console.log('Pruebas estáticas pasaron (HTML y sintaxis JS).');

  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.REYTV_TEST_BROWSER });
  } catch (error) {
    if (/Operation not permitted|ENOENT|no usable sandbox|socket\(\) failed/i.test(String(error))) {
      console.warn('Navegador no disponible en este entorno: se omiten las pruebas visuales.');
      return;
    }
    throw error;
  }
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  try {
    const address = `file://${path.resolve(__dirname, '../index.html')}`;
    await page.goto(address);
    assert.equal(await page.title(), 'ReyTV — Tu pantalla, tus reglas');
    assert.equal(await page.locator('.app-card').count(), 4);
    await page.keyboard.press('ArrowDown');
    assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), 'BODY');
    await page.keyboard.press('/');
    await page.keyboard.type('prime');
    await page.click('#keyboard-done');
    assert.equal(await page.locator('.app-card').count(), 1);
    await page.click('#search-clear');
    await page.click('#app-next');
    await page.locator('.utility-card').click();
    await page.keyboard.type('Mi Cine');
    await page.click('#keyboard-done');
    await page.keyboard.type('https://example.com/');
    await page.click('#keyboard-done');
    await page.getByRole('button', { name: 'Guardar acceso' }).click();
    await page.click('#app-next');
    assert.equal(await page.locator('.app-card').innerText().then(t=>t.includes('Mi Cine')),true);
    await page.reload();
    assert.equal(await page.locator('.app-card').count(), 5);
    await page.getByRole('button', { name: 'Aplicaciones' }).click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('[data-page=inicio]').getAttribute('aria-current'),'page');
    console.log('Todas las pruebas funcionales pasaron.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
