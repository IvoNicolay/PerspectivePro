// Prueba los controles sobre dist/: comparador, plantas, formulario y sin JavaScript.
import { chromium } from 'playwright';
import { preview } from 'astro';
import assert from 'node:assert/strict';
const s = await preview({ root: '.', server: { port: 4330 }, logLevel: 'error' });
const base = `http://localhost:${s.port}`, n = await chromium.launch({ channel: 'chromium' });
try {
  const p = await n.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto(base);
  const rango = p.locator('comparador-obra input'), capa = (c) => p.locator(`.capa.${c}`).evaluate((e) => getComputedStyle(e).clipPath);
  await rango.focus(); await p.keyboard.press('End');
  assert.match(await rango.getAttribute('aria-valuetext'), /^Solo render/);
  await p.locator('[data-paso="0"]').click();
  assert.equal(await rango.inputValue(), '0');
  assert.match(await capa('lineas'), /inset\(0(px|%)?( 0(px|%)?.*)?\)|calc\(0/);
  await p.locator('[data-paso="50"]').click();
  await p.locator('comparador-obra').screenshot({ path: 'capturas/comparador.png' });
  const pedidos = []; p.on('request', (r) => r.method() !== 'GET' && pedidos.push(r.url()));
  await p.fill('[name=nombre]', 'Prueba'); await p.fill('[name=empresa]', 'Prueba'); await p.fill('[name=email]', 'a@b.uy');
  await p.locator('#presupuesto button').click();
  assert.match(await p.locator('#aviso').innerText(), /No se envió nada/);
  assert.equal(pedidos.length, 0); assert.equal(new URL(p.url()).search, '');
  await p.goto(base + '/proyectos/arrayan');
  await p.locator('#pes-302').focus(); await p.keyboard.press('ArrowDown');
  assert.ok(await p.locator('#uni-301').isVisible()); assert.ok(!(await p.locator('#uni-302').isVisible()));
  await p.locator('#uni-301 a').click(); await p.waitForURL(/modelo\/\?unidad=301/); await p.waitForSelector('[data-panel="unidad-301"]:not([hidden])');
  assert.match(await p.locator('[data-panel]:not([hidden]) h2').innerText(), /301/);
  const q = await n.newPage({ javaScriptEnabled: false }); await q.goto(base);
  assert.ok(await q.locator('h1').isVisible());
  console.log('Controles: todo bien');
} finally { await n.close(); await s.stop(); }
process.exit(0);
