// Revisa dist/ en escritorio y celular: consola, desborde, dominios, tamaño de texto, contraste, peso.
// Uso: npm run build && npm run revisar
import { chromium } from 'playwright';
import { preview } from 'astro';
import { mkdir } from 'node:fs/promises';

const RUTAS = ['/', '/proyectos/arrayan', '/modelo/?unidad=301'];
const TAMANOS = { escritorio: { width: 1440, height: 900 }, celular: { width: 390, height: 844 } };
const servidor = await preview({ root: '.', server: { port: 4329 }, logLevel: 'error' });
const base = `http://localhost:${servidor.port}`;
const navegador = await chromium.launch({ channel: 'chromium', args: ['--ignore-gpu-blocklist'] });
let fallas = 0;
await mkdir('capturas', { recursive: true });

const mirar = () => {
  const lum = (c) => { const [r, g, b] = c.map((v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const rgb = (s) => s.match(/[\d.]+/g).map(Number);
  const chicos = [], bajos = [];
  let total = 0;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const e = w.currentNode.parentElement;
    if (!w.currentNode.textContent.trim() || !e.checkVisibility() || /SCRIPT|STYLE|OPTION/.test(e.tagName) || e.closest('.sr-only,svg')) continue;
    total++;
    const c = getComputedStyle(e), px = parseFloat(c.fontSize), t = w.currentNode.textContent.trim().slice(0, 40);
    if (px < 14) chicos.push(`${px}px ${t}`);
    let f = e; while (f && (rgb(getComputedStyle(f).backgroundColor)[3] ?? 1) === 0) f = f.parentElement;
    const a = lum(rgb(c.color)), b = lum(f ? rgb(getComputedStyle(f).backgroundColor) : [239, 237, 232]);
    const k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    if (k < (px >= 24 ? 3 : 4.5)) bajos.push(`${k.toFixed(2)} ${t}`);
  }
  return { total, chicos, bajos, desborde: document.documentElement.scrollWidth - innerWidth };
};

await Promise.all(RUTAS.flatMap((ruta) => Object.entries(TAMANOS).map(async ([nombre, viewport]) => {
  const p = await navegador.newPage({ viewport });
  const errores = [], externos = new Set(); const pesos = [];
  p.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('request', (r) => { const u = new URL(r.url()); if (/^http/.test(u.protocol) && u.origin !== base) externos.add(u.hostname); });
  p.on('response', (r) => { if (r.status() >= 400) errores.push(`${r.status()} ${r.url()}`); });
  p.on('response', (r) => pesos.push(r.body().then((b) => b.length, () => 0)));
  await p.goto(base + ruta, { waitUntil: 'networkidle' });
  const inicial = (await Promise.all(pesos)).reduce((a, b) => a + b, 0); // sin comprimir
  const alto = await p.evaluate('document.documentElement.scrollHeight');
  for (let y = 0; y < alto; y += 700) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(60); }
  await p.waitForLoadState('networkidle');
  await p.evaluate(() => scrollTo(0, 0));
  const r = await p.evaluate(mirar);
  // Espera a que cada imagen termine, bien o mal, antes de darla por rota.
  await p.evaluate(() => Promise.all([...document.images].filter((i) => i.checkVisibility()).map((i) => { i.loading = 'eager'; return i.complete || new Promise((r) => { i.onload = i.onerror = r; }); })));
  const rotas = await p.evaluate(() => [...document.images].filter((i) => i.checkVisibility() && !i.naturalWidth).map((i) => i.src));
  const archivo = `${nombre}-${ruta.replace(/\?.*/, '').replace(/\W+/g, '-').replace(/^-|-$/g, '') || 'inicio'}`;
  await p.screenshot({ path: `capturas/${archivo}.png`, fullPage: true });
  const problemas = { errores, externos: [...externos], chicos: r.chicos, bajos: r.bajos, rotas, desborde: r.desborde > 0 ? [r.desborde] : [] };
  const mal = Object.entries(problemas).filter(([, v]) => v.length);
  fallas += mal.length;
  console.log(mal.length ? 'MAL ' : 'BIEN', archivo, `carga inicial ${(inicial / 1024).toFixed(0)} KB, ${r.total} textos`, mal.length ? JSON.stringify(Object.fromEntries(mal)) : '');
  await p.close();
})));
await navegador.close();
await servidor.stop();
process.exit(fallas ? 1 : 0);
