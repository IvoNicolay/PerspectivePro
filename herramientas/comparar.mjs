// Mide si una imagen corrió los bordes de la toma base. Uso: node herramientas/comparar.mjs base.png nueva.png [lamina.png]
// Compara bordes por bloques y busca el corrimiento que mejor coincide. Resultado en píxeles sobre 1920.
import sharp from 'sharp';
import { pathToFileURL } from 'node:url';

const RADIO = 10, BLOQUE = 80;
async function bordes(archivo, w, h) {
  const g = await sharp(archivo).resize(w, h, { fit: 'fill' }).greyscale().blur(1).raw().toBuffer(), e = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; e[i] = Math.hypot(g[i + 1] - g[i - 1], g[i + w] - g[i - w]); }
  return e;
}
export async function desvio(base, nueva) {
  const m = await sharp(base).metadata(), w = m.width, h = m.height, [A, B] = await Promise.all([bordes(base, w, h), bordes(nueva, w, h)]);
  const res = [];
  for (let by = RADIO; by + BLOQUE + RADIO < h; by += BLOQUE) for (let bx = RADIO; bx + BLOQUE + RADIO < w; bx += BLOQUE) {
    let aa = 0; for (let y = 0; y < BLOQUE; y += 2) for (let x = 0; x < BLOQUE; x += 2) aa += A[(by + y) * w + bx + x] ** 2;
    if (aa / (BLOQUE * BLOQUE / 4) < 250) continue; // bloque sin bordes: cielo, pared lisa
    let mejor = -1; const pruebas = [];
    for (let dy = -RADIO; dy <= RADIO; dy++) for (let dx = -RADIO; dx <= RADIO; dx++) {
      let ab = 0, bb = 0;
      for (let y = 0; y < BLOQUE; y += 2) for (let x = 0; x < BLOQUE; x += 2) { const a = A[(by + y) * w + bx + x], b = B[(by + y + dy) * w + bx + x + dx]; ab += a * b; bb += b * b; }
      const c = ab / Math.sqrt(aa * bb + 1); pruebas.push([c, Math.hypot(dx, dy)]); if (c > mejor) mejor = c;
    }
    // Una recta sola coincide igual deslizada a lo largo de sí misma: entre los casi iguales vale el corrimiento más chico.
    const d = Math.min(...pruebas.filter(([c]) => c >= mejor - .02).map(([, x]) => x));
    res.push({ d, c: mejor });
  }
  const firmes = res.filter((r) => r.c > .55).map((r) => r.d).sort((a, b) => a - b), en = (q) => firmes[Math.min(firmes.length - 1, Math.floor(q * firmes.length))] ?? Infinity;
  return { bloques: res.length, reconocidos: Math.round(firmes.length / res.length * 100), mediana: en(.5), p90: en(.9) };
}
// Lámina para revisar a ojo: base, nueva y las dos superpuestas.
export async function lamina(base, nueva, salida) {
  const { width: w, height: h } = await sharp(base).metadata(), W = Math.round(w / 2), H = Math.round(h / 2), r = (f) => sharp(f).resize(W, H, { fit: 'fill' });
  const mitad = await r(nueva).ensureAlpha(.5).toBuffer(), sup = await r(base).composite([{ input: mitad }]).png().toBuffer();
  const vert = h > w, pos = (i) => vert ? { left: i * W, top: 0 } : { left: 0, top: i * H };
  await sharp({ create: { width: vert ? W * 3 : W, height: vert ? H : H * 3, channels: 3, background: '#17191A' } })
    .composite([{ input: await r(base).toBuffer(), ...pos(0) }, { input: await r(nueva).toBuffer(), ...pos(1) }, { input: sup, ...pos(2) }]).png().toFile(salida);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [a, b, sal] = process.argv.slice(2); const r = await desvio(a, b); console.log(r, r.p90 <= 3 ? 'Dentro de 3 px' : 'SE CORRIÓ'); if (sal) await lamina(a, b, sal);
}
