// Prueba /modelo y los pisos del inicio sobre dist/: resaltado, clics, transiciones, video, historial, teclado y movimiento reducido.
import { chromium } from 'playwright';
import { preview } from 'astro';
import { mkdir } from 'node:fs/promises';
const s = await preview({ root: '.', server: { port: 4334 }, logLevel: 'error' }), base = `http://localhost:${s.port}`;
const n = await chromium.launch({ channel: 'chromium' });
let fallas = 0; const ver = (ok, t) => { if (!ok) fallas++; console.log(ok ? 'BIEN' : 'MAL ', t); };
await mkdir('capturas/espacios', { recursive: true });
const abrir = async (viewport, ruta, extra = {}) => {
  const p = await n.newPage({ viewport, ...extra }); p.errores = [];
  p.on('pageerror', (e) => p.errores.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errores.push(m.text()));
  await p.goto(base + ruta, { waitUntil: 'networkidle' }); return p;
};
const titulo = (p) => p.locator('[data-panel]:not([hidden]) h2').innerText();
const lista = (p, escena) => p.waitForFunction((e) => !document.querySelector('[data-ocupada]') && document.querySelector('[data-activa]')?.dataset.capa === e && !document.querySelector('[data-viva]'), escena, { timeout: 15000 }).then(() => true, () => false);
const foto = (p, x) => p.screenshot({ path: `capturas/espacios/${x}.png` });
const centro = (p, sel, dy = .5) => p.locator(sel).evaluate((z, dy) => { const r = z.getBoundingClientRect(); return [r.x + r.width * .4, r.y + r.height * dy]; }, dy);

async function escritorio() {
  const p = await abrir({ width: 1440, height: 900 }, '/modelo/');
  let bien = 0;
  for (const k of [7, 6, 5, 4, 3, 2, 1]) { await p.mouse.move(...await centro(p, `[data-piso="${k}"]`)); if ((await p.locator('[data-cartel]').innerText()).startsWith(`Piso ${k}:`) && await p.locator(`[data-boton-piso="${k}"][data-marcado]`).count()) bien++; }
  ver(bien === 7, `al pasar el mouse se resaltan ${bien} de 7 pisos, en la foto y en la lista`);
  await p.mouse.move(...await centro(p, '[data-piso="5"]')); await p.waitForTimeout(200); await foto(p, 'edificio');
  await p.mouse.click(...await centro(p, '[data-piso="5"]')); ver(await p.waitForFunction(() => document.querySelector('[data-viva]')?.currentTime > 1.2, null, { timeout: 8000 }).then(() => foto(p, 'paso-piso5')).then(() => lista(p, 'planta-5')) && await titulo(p) === 'Piso 5', 'clic en el piso 5: viaja hasta su corte');
  await p.mouse.move(...await centro(p, '[data-zona="502"]')); ver(await p.locator('[data-boton-unidad="502"][data-marcado]').count() === 1, 'la zona del medio marca la 502');
  await foto(p, 'planta');
  await p.mouse.click(...await centro(p, '[data-zona="503"]', .3)); ver(await lista(p, 'living') && await titulo(p) === 'Unidad 503' && await p.locator('[data-escena][data-espejo]').count() === 1, 'la 503 llega a su living, en espejo'); await foto(p, 'living-503');
  await p.locator('[data-ir-piso]').click(); ver(await lista(p, 'planta-5'), 'vuelve al corte del piso 5');
  await p.goto(`${base}/modelo/?piso=3`, { waitUntil: 'networkidle' });
  await p.mouse.click(...await centro(p, '[data-capa="planta-3"] [data-zona="301"]', .3)); await p.waitForFunction(() => document.querySelector('[data-viva]')?.currentTime > 1.6, null, { timeout: 8000 }).catch(() => {}); await foto(p, 'paso-corte-living');
  ver(await lista(p, 'living') && await titulo(p) === 'Unidad 301', 'clic en la unidad del corte: viaja directo al living');
  for (const [e, x] of [['terraza', 1], ['living', 2], ['cocina', 3]]) {
    const pedidos = []; const oye = (r) => /espacios\/.*mp4/.test(r.url()) && pedidos.push(r.url().split('/').pop()); p.on('request', oye);
    await p.locator(`[data-panel="unidad-301"] [data-boton-espacio="${e}"]`).click(); if (x > 1) { await p.waitForFunction(() => document.querySelector('[data-viva]'), null, { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(500); await foto(p, `paso-${e}`); }
    ver(await lista(p, e), `${e}: queda la foto fija (transición ${pedidos[0] ?? 'fundido'})`); p.off('request', oye); await foto(p, e);
    await p.locator('[data-ver-video]').click(); await p.waitForFunction(() => document.querySelector('[data-viva]')?.currentTime > .5, null, { timeout: 15000 }).catch(() => {});
    const t = await p.locator('video[data-viva]').evaluate((v) => [v.currentTime, v.duration, v.loop]); ver(t[0] > .5 && t[1] > 6 && t[2] && await p.locator('[data-ver-video]').innerText() === 'Volver a la foto', `${e}: el video corre (${t[1].toFixed(1)} s, en bucle)`);
    await p.locator('[data-ver-video]').click(); ver(await lista(p, e), `${e}: vuelve a la foto`);
  }
  await p.goBack(); ver(await lista(p, 'living'), 'el botón atrás vuelve al living');
  // Clics seguidos: manda el último.
  for (const e of ['cocina', 'terraza', 'planta', 'cocina']) { await p.locator(`[data-panel="unidad-301"] [data-boton-espacio="${e}"]`).click(); await p.waitForTimeout(180); }
  ver(await lista(p, 'cocina') && await p.locator('[data-capa]:not([hidden])').count() === 1, 'clics seguidos: queda el último espacio');
  await p.locator('[data-ir-edificio]').click(); ver(await lista(p, 'edificio') && await titulo(p) === 'Elegí un piso', 'vuelve al edificio');
  await p.locator('[data-boton-piso="7"]').click(); ver(await lista(p, 'planta-7') && await titulo(p) === 'Piso 7', 'piso 7: corte de los penthouses'); await foto(p, 'piso7');
  ver(!p.errores.length, `escritorio: consola limpia ${p.errores.join(' | ')}`); await p.close();
}
async function celular() {
  const p = await abrir({ width: 390, height: 844 }, '/modelo/', { hasTouch: true });
  await foto(p, 'celular-edificio');
  await p.locator('[data-boton-piso="3"]').tap(); await lista(p, 'planta-3'); await p.locator('[data-boton-unidad="301"]').tap(); ver(await lista(p, 'living'), 'celular: piso, unidad y living con el dedo'); await foto(p, 'celular-living');
  const chicos = await p.locator('button:visible, [data-explorador] a:visible').evaluateAll((l) => l.filter((b) => b.getBoundingClientRect().height < 44).map((b) => b.innerText)); ver(!chicos.length, `celular: controles de 44 px o más ${chicos}`);
  ver(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && !p.errores.length, `celular: sin desborde y consola limpia ${p.errores.join(' | ')}`); await p.close();
}
async function resto() {
  const p = await abrir({ width: 1440, height: 900 }, '/modelo/?piso=3', { reducedMotion: 'reduce' }), pedidos = []; p.on('request', (r) => r.url().endsWith('.mp4') && pedidos.push(r.url()));
  const b = p.locator('[data-boton-unidad="301"]'); await b.focus(); await p.keyboard.press('Enter');
  ver(await lista(p, 'living') && !pedidos.length, 'teclado y movimiento reducido: cambio directo, sin video'); await p.close();
  for (const [ruta, t, e] of [['?piso=2', 'Piso 2', 'planta-2'], ['?unidad=402', 'Unidad 402', 'planta-4'], ['?unidad=701', 'Unidad 701', 'planta-7'], ['?unidad=301', 'Unidad 301', 'living'], ['?piso=3&entrar=1', 'Piso 3', 'planta-3'], ['?unidad=301&espacio=cocina', 'Unidad 301', 'cocina'], ['?unidad=302&espacio=cocina', 'Unidad 302', 'planta-3'], ['?piso=99', 'Elegí un piso', 'edificio'], ['?unidad=x', 'Elegí un piso', 'edificio']]) {
    const q = await abrir({ width: 1280, height: 720 }, '/modelo/' + ruta); ver(await lista(q, e) && await titulo(q) === t && !q.errores.length, `enlace ${ruta}: ${t}, ${e}`); if (ruta.includes('402')) await foto(q, 'unidad-402'); await q.close();
  }
}
async function inicio() {
  const p = await abrir({ width: 1440, height: 900 }, '/'), z = 'svg.escritorio [data-piso="5"]';
  await p.mouse.move(...await centro(p, z)); await p.waitForTimeout(250); await foto(p, 'inicio');
  ver(await p.locator(z).evaluate((e) => getComputedStyle(e).fillOpacity) === '0.5', 'inicio: el piso se resalta al pasar el mouse');
  await p.mouse.click(...await centro(p, z)); await p.waitForFunction(() => document.querySelector('[data-viva]')?.currentTime > 1.2, null, { timeout: 8000 }).catch(() => {}); await foto(p, 'inicio-paso');
  ver(await lista(p, 'planta-5') && await titulo(p) === 'Piso 5' && new URL(p.url()).pathname === '/', 'inicio: el clic en el piso 5 viaja a su corte sin salir de la página'); await foto(p, 'inicio-corte');
  await p.mouse.click(...await centro(p, '[data-explorador="capa"] [data-zona="501"]', .3)); ver(await lista(p, 'living') && await titulo(p) === 'Unidad 501', 'inicio: la unidad 501 viaja directo al living'); await foto(p, 'inicio-living');
  await p.locator('[data-explorador="capa"] [data-ir-edificio]').click(); await p.waitForFunction(() => document.querySelector('[data-explorador="capa"]').hidden, null, { timeout: 15000 }).catch(() => {}); ver(await p.locator('[data-explorador="capa"]').isHidden() && await p.evaluate(() => scrollY) < 5, 'inicio: vuelve a la fachada');
  await p.mouse.wheel(0, 300); await p.waitForTimeout(500); ver(await p.evaluate(() => scrollY) > 100, 'inicio: el scroll sigue andando');
  await p.evaluate(() => { const r = document.querySelector('#recorrido'); scrollTo({ top: r.offsetTop + r.offsetHeight - innerHeight - 20, behavior: 'instant' }); }); await p.waitForTimeout(1500);
  await p.mouse.click(...await centro(p, '#parada-06 svg.escritorio [data-zona="303"]', .25)); ver(await lista(p, 'living') && await titulo(p) === 'Unidad 303', 'inicio: desde la última parada se entra a la 303'); 
  await p.keyboard.press('Escape'); ver(await p.locator('[data-explorador="capa"]').isHidden(), 'inicio: Escape cierra');
  ver(!p.errores.length, `inicio: consola limpia ${p.errores.join(' | ')}`); await p.close();
}
try { await Promise.all([escritorio(), celular(), resto(), inicio()]); } catch (e) { fallas++; console.log('MAL ', e.message); } finally { await n.close(); await s.stop(); }
process.exit(fallas ? 1 : 0);
