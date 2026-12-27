// Prueba el recorrido sobre dist/: ida y vuelta, zonas, peso, 4G, movimiento reducido, sin JavaScript y teclado.
import { chromium } from 'playwright';
import { preview } from 'astro';
import sharp from 'sharp';
import { mkdir, readdir, readFile, stat } from 'node:fs/promises';

const s = await preview({ root: '.', server: { port: 4332 }, logLevel: 'error' }), base = `http://localhost:${s.port}/`;
const n = await chromium.launch({ channel: 'chromium' });
const TAM = { escritorio: { width: 1440, height: 900 }, celular: { width: 390, height: 844 } };
const parte = process.argv.find((a) => a.startsWith('--parte='))?.slice(8), toca = (x) => !parte || parte === x; // tiempos (sola), formas, viaje
let fallas = 0; const ver = (ok, t) => { if (!ok) fallas++; console.log(ok ? 'BIEN' : 'MAL ', t); };
await mkdir('capturas/recorrido', { recursive: true });
const { tramos } = JSON.parse(await readFile('src/data/tramos.json', 'utf8'));
const ir = (p, v) => p.evaluate((v) => { const r = document.querySelector('#recorrido'), e = r.querySelector('.escena'), c = parseFloat(getComputedStyle(e).top), a = r.getBoundingClientRect().top + scrollY - c; scrollTo({ top: a + v * (r.offsetHeight - e.offsetHeight), behavior: 'instant' }); }, v);
// Espera a que termine la inercia y el cuadro dibujado deje de cambiar.
const asentar = (p) => p.evaluate(() => new Promise((ok) => { const l = document.querySelector('#recorrido canvas'); let v = '', n = 0, i = 0; const m = () => { const a = l.dataset.cuadro + l.hasAttribute('data-quieto'); n = a === v && l.hasAttribute('data-quieto') ? n + 1 : 0; v = a; n > 5 || ++i > 300 ? ok() : requestAnimationFrame(m); }; m(); }));
const suave = (k) => k + .55 * (k * k * (3 - 2 * k) - k);
const dif = async (a, b) => { const [x, y] = await Promise.all([a, b].map((i) => sharp(i).greyscale().raw().toBuffer())); let d = 0; for (let i = 0; i < x.length; i++) d += Math.abs(x[i] - y[i]); return d / x.length; };

async function idaYVuelta(f) {
  const p = await n.newPage({ viewport: TAM[f], hasTouch: f === 'celular' }), errores = [];
  p.on('pageerror', (e) => errores.push(e.message)); p.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  await p.goto(base, { waitUntil: 'load' });
  const puntos = [0.02, .15, .26, .38, .47, .56, .64, .73, .82, .9, .97], ida = [];
  const foto = async (v) => { await ir(p, v); await p.waitForLoadState('networkidle'); await asentar(p); await p.waitForTimeout(250); return p.screenshot(); };
  for (const v of puntos) { const b = await foto(v); ida.push(b); await sharp(b).toFile(`capturas/recorrido/${f}-${String(Math.round(v * 100)).padStart(2, '0')}.png`); }
  let peor = 0; for (let i = puntos.length - 2; i >= 0; i--) peor = Math.max(peor, await dif(ida[i], await foto(puntos[i])));
  ver(peor < .5, `${f}: ida y vuelta iguales (diferencia máxima ${peor.toFixed(2)} de 255)`);
  // Continuidad: en cada posición tiene que verse el cuadro que corresponde, subiendo y bajando.
  let lejos = 0, vistos = 0;
  const vs = Array.from({ length: 40 }, (_, i) => .06 + i * .0218); for (const v of [...vs, ...vs.toReversed()]) {
    const t = tramos.findIndex((x) => v > x.desde + .002 && v < x.hasta - .002); if (t < 0 || !tramos[t][f].tira) continue;
    await ir(p, v); await asentar(p);
    const [tt, j] = (await p.locator('#recorrido canvas').getAttribute('data-cuadro')).split('/').map(Number), debe = suave((v - tramos[t].desde) / (tramos[t].hasta - tramos[t].desde)) * (tramos[t][f].tira - 1);
    vistos++; lejos = Math.max(lejos, tt === t && !Number.isNaN(j) ? Math.abs(j - debe) : 99);
  }
  ver(lejos <= 1.5, `${f}: ${vistos} posiciones, el cuadro nunca se atrasa más de ${lejos.toFixed(1)}`);
  // Zonas: el centro de cada una elige su unidad.
  await ir(p, .98); await asentar(p); await p.waitForTimeout(300);
  for (const id of ['302', '303', '301']) {
    const c = await p.locator(`#parada-06 svg.${f} [data-zona="${id}"]`).evaluate((z, f) => { const r = z.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * (f === 'celular' ? .5 : .25)]; }, f);
    await (f === 'celular' ? p.touchscreen.tap(...c) : p.mouse.move(...c));
    const t = await p.locator('[data-ficha][data-elegida] h3').innerText();
    ver(t === `Unidad ${id}`, `${f}: la zona ${id} muestra ${t}`);
  }
  const u = await p.locator('[data-ficha][data-elegida] a').getAttribute('href'); ver(u === '/modelo/?unidad=301&entrar=1', `${f}: enlace a la unidad ${u}`);
  ver(!errores.length, `${f}: consola limpia ${errores.join(' | ')}`);
  await p.close();
}
async function encuadre(ancho, alto) {
  const p = await n.newPage({ viewport: { width: ancho, height: alto } }); await p.goto(base, { waitUntil: 'load' });
  const activo = await p.locator('#recorrido.activo').count();
  if (activo) { await ir(p, .98); await p.waitForLoadState('networkidle'); await asentar(p); await p.waitForTimeout(350); }
  const r = await p.evaluate(() => {
    const caja = (e) => e.getBoundingClientRect(), pa = caja(document.querySelector('#parada-06 .panel')), svg = [...document.querySelectorAll('#parada-06 .zonas')].find((s) => getComputedStyle(s).display !== 'none'), z = [...svg.querySelectorAll('polygon')].map(caja);
    const x = Math.min(...z.map((q) => q.left)), y = Math.max(...z.map((q) => q.bottom)), d = Math.max(...z.map((q) => q.right));
    return { tapado: Math.round(Math.min(pa.right - x, y - pa.top)), afuera: Math.round(Math.max(-x, d - innerWidth)), panelArriba: Math.round(pa.top - caja(document.querySelector('header')).bottom), desborde: document.documentElement.scrollWidth - innerWidth };
  });
  if (activo) await p.screenshot({ path: `capturas/recorrido/planta-${ancho}x${alto}.png` });
  ver(!activo || (r.tapado <= 8 && r.afuera <= 0 && r.panelArriba >= 0 && r.desborde <= 0), `${ancho}x${alto}: ${activo ? 'plano y panel sin taparse ' + JSON.stringify(r) : 'pantalla baja, versión de seis imágenes'}`); await p.close();
}
// Rueda del mouse como la usa una persona: cuánto salta la imagen de un cuadro de pantalla al siguiente.
async function fluidez() {
  const p = await n.newPage({ viewport: TAM.escritorio }); await p.goto(base, { waitUntil: 'networkidle' }); await p.mouse.move(720, 300);
  await ir(p, .06); await p.waitForLoadState('networkidle'); await asentar(p);
  await p.evaluate(() => { window.R = []; let a = performance.now(); const l = document.querySelector('#recorrido canvas'), m = (t) => { window.R.push([t - a, l.dataset.cuadro]); a = t; requestAnimationFrame(m); }; requestAnimationFrame(m); });
  for (let i = 0; i < 60; i++) { await p.mouse.wheel(0, 40); await p.waitForTimeout(40); }
  await asentar(p); const R = (await p.evaluate(() => window.R)).slice(3); let salto = 0; const distintos = new Set(R.map((x) => x[1])).size;
  for (let i = 1; i < R.length; i++) { const [a, x] = R[i - 1][1].split('/').map(Number), [b, y] = R[i][1].split('/').map(Number); if (a === b && !Number.isNaN(x + y)) salto = Math.max(salto, Math.abs(y - x)); }
  const t = R.map((x) => x[0]).sort((a, b) => a - b), p95 = t[Math.floor(t.length * .95)];
  ver(salto <= 8 && p95 < 34, `fluidez con la rueda: ${distintos} cuadros distintos, salto máximo ${salto} de 120, p95 entre cuadros de pantalla ${p95.toFixed(0)} ms`); await p.close();
}
async function sinScroll() {
  const p = await n.newPage({ viewport: TAM.escritorio }); const pesos = []; p.on('response', (r) => pesos.push(r.body().then((b) => b.length, () => 0)));
  await p.goto(base, { waitUntil: 'networkidle' }); await p.waitForTimeout(800); const mb = (await Promise.all(pesos)).reduce((a, b) => a + b, 0) / 1e6;
  ver(mb < 2.5, `sin mover el scroll se bajan ${mb.toFixed(2)} MB en total`); await p.close();
}
async function cuatroG(f) {
  const p = await n.newPage({ viewport: TAM[f] }), c = await p.context().newCDPSession(p); let bytes = 0, cargada = false;
  await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  c.on('Network.loadingFinished', (e) => { if (!cargada) bytes += e.encodedDataLength; });
  await p.goto(base, { waitUntil: 'load' }); cargada = true;
  const lcp = await p.evaluate(() => new Promise((r) => { let v = 0; new PerformanceObserver((l) => { v = l.getEntries().at(-1).startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); setTimeout(() => r(v), 1500); }));
  ver(lcp < 2500, `${f}: contenido principal en ${(lcp / 1000).toFixed(2)} s con 4G lenta`); ver(bytes < 1.5e6, `${f}: carga inicial ${(bytes / 1e6).toFixed(2)} MB`);
  await p.close();
}
async function quieto(f, opciones, nombre) {
  const p = await n.newPage({ viewport: TAM[f], ...opciones }); await p.goto(base);
  const r = await p.locator('.parada').evaluateAll((l) => l.map((e) => { const h = e.querySelector('h1,h2').getBoundingClientRect(), i = e.querySelector('img').getBoundingClientRect(); return h.height > 0 && i.height > 100; })).catch(() => []);
  const fija = await p.locator('.escena').evaluate((e) => getComputedStyle(e).position).catch(() => '?');
  ver(r.length === 6 && r.every(Boolean) && fija !== 'sticky', `${f}, ${nombre}: seis imágenes con texto, sin sección fija`);
  await p.locator('#parada-06').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  await p.locator('#recorrido').screenshot({ path: `capturas/recorrido/${f}-${nombre.replace(/ /g, '-')}.png` }); await p.close();
}
async function teclado() {
  const p = await n.newPage({ viewport: TAM.escritorio }); await p.goto(base, { waitUntil: 'networkidle' });
  const pasos = []; for (let i = 0; i < 26; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(40); pasos.push(await p.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return [e.innerText?.trim(), r.bottom > 0 && r.top < innerHeight && r.width > 0]; })); }
  const t = pasos.map((x) => x[0]);
  ver(t.includes('Saltar el recorrido') && t.indexOf('Saltar el recorrido') < t.lastIndexOf('Pedir presupuesto'), 'teclado: "Saltar el recorrido" antes del recorrido');
  ver(['301', '302', '303', 'Entrar al living'].every((x) => t.includes(x)), 'teclado: se llega a las unidades y a su página'); ver(pasos.every((x) => x[1]), 'teclado: el foco siempre está a la vista ' + JSON.stringify(pasos.filter((x) => !x[1])));
  await p.goto(base); await p.locator('.saltar').focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  ver(await p.locator('#comparador').evaluate((e) => Math.abs(e.getBoundingClientRect().top) < 200), 'teclado: el enlace salta al comparador'); await p.close();
}
for (const [f, tope] of [['escritorio', 6e6], ['celular', 2.5e6]]) for (const t of tramos) if (t[f].tipo === 'secuencia') {
  const d = `dist/recorrido/${f}/${t.id}`, a = await readdir(d).catch(() => []), peso = (await Promise.all(a.map((x) => stat(`${d}/${x}`)))).reduce((q, x) => q + x.size, 0);
  ver(a.length === t[f].cuadros && peso < tope, `${f} ${t.id}: ${a.length} cuadros, ${(peso / 1e6).toFixed(2)} MB`);
}
for (const [f, tope] of [['escritorio', 6e6], ['celular', 2.5e6]]) for (const t of tramos) if (t[f].tira) {
  const d = `dist/recorrido/${f}/tiras/${t.id}`, a = (await readdir(d).catch(() => [])).filter((x) => x.endsWith('.h264')), peso = (await Promise.all(a.map((x) => stat(`${d}/${x}`)))).reduce((q, x) => q + x.size, 0);
  ver(a.length === t[f].tira / 24 && peso < tope, `${f} ${t.id}: tira de ${t[f].tira} cuadros, ${(peso / 1e6).toFixed(2)} MB`);
}
try {
  if (toca('tiempos')) { await cuatroG('escritorio'); await cuatroG('celular'); await fluidez(); } // solas, para no falsear el tiempo
  if (toca('formas')) await Promise.all([teclado(), sinScroll(), ...[[1440, 900], [1920, 1080], [1280, 720], [1024, 768], [768, 1024], [390, 844], [360, 740], [844, 390]].map((t) => encuadre(...t))]);
  if (toca('viaje')) await Promise.all([idaYVuelta('escritorio'), idaYVuelta('celular'), quieto('escritorio', { reducedMotion: 'reduce' }, 'movimiento reducido'), quieto('celular', { reducedMotion: 'reduce' }, 'movimiento reducido'), quieto('celular', { javaScriptEnabled: false }, 'sin javascript')]);
} finally { await n.close(); await s.stop(); }
process.exit(fallas ? 1 : 0);
