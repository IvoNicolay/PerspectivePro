// Pasa a src/data las unidades del modelo y las zonas del plano. Nada se escribe a mano.
import { mkdir, writeFile } from 'node:fs/promises';
import { FORMATOS, abrirNavegador, abrirModelo, irA } from './modelo.mjs';
import { TOMAS } from './capturar.mjs';

const navegador = await abrirNavegador();
try {
  const p = await abrirModelo(navegador, [640, 360]);
  const datos = await p.evaluate(() => {
    const { U, N, TIPO, EST, POLI } = PRUEBA;
    return {
      nombre: 'Edificio Arrayán', ubicacion: 'Montevideo, frente a plaza',
      pisos: N.filter((n) => typeof n.id === 'number').length,
      unidades: U.map((u) => {
        const t = TIPO[u.k], amb = N.find((n) => n.id === u.n).L.amb.filter((a) => a.u === u.i);
        // El campo d de TIPO es un código de filtro (3 = penthouse): los dormitorios salen del texto.
        return { id: u.id, piso: u.n, tipo: t.t, dormitorios: Number(t.t.match(/(\d+) dormitorio/)[1]), interior: t.int, terraza: t.ext,
          orientacion: t.o, estado: EST[u.e], poligono: POLI[u.k], ambientes: amb.map((a) => ({ nombre: a.n, m2: Math.round(a.m2 * 10) / 10 })) };
      }),
    };
  });
  await mkdir('src/data', { recursive: true });
  await writeFile('src/data/edificio.json', JSON.stringify(datos, null, 1) + '\n');
  // Zonas: contorno de cada unidad del piso 3, proyectado con la cámara de la toma 06.
  const zonas = {};
  for (const [nombre, f] of [['escritorio', '16x9'], ['celular', '9x16']]) {
    const q = await abrirModelo(navegador, FORMATOS[f]);
    await irA(q, TOMAS.find((t) => t.id === '06-planta'), f);
    zonas[nombre] = { ancho: FORMATOS[f][0], alto: FORMATOS[f][1], unidades: await q.evaluate(([w, h]) => {
      const { U, N, POLI, THREE, cam, camara } = PRUEBA; camara();
      return Object.fromEntries(U.filter((u) => u.n === 3).map((u) => [u.id, POLI[u.k].map(([x, z]) => {
        const v = new THREE.Vector3(x - 11, N[3].y + 1.2, z - 6).project(cam); // altura del corte
        return [Math.round((v.x + 1) / 2 * w * 10) / 10, Math.round((1 - v.y) / 2 * h * 10) / 10];
      })]));
    }, FORMATOS[f]) };
    if (nombre === 'escritorio') zonas[nombre].penthouses = await q.evaluate(([w, h]) => {
      const { U, N, POLI, THREE, cam, camara } = PRUEBA; camara(); // la cámara del piso 7 está a la misma altura relativa
      return Object.fromEntries(U.filter((u) => u.n === 7).map((u) => [u.id, POLI[u.k].map(([x, z]) => { const v = new THREE.Vector3(x - 11, N[3].y + 1.2, z - 6).project(cam); return [Math.round((v.x + 1) / 2 * w * 10) / 10, Math.round((1 - v.y) / 2 * h * 10) / 10]; })]));
    }, FORMATOS[f]);
    // Pisos: frente y costado este de cada nivel, vistos desde la toma 01.
    await irA(q, TOMAS.find((t) => t.id === '01-fachada'), f);
    zonas[nombre].pisos = await q.evaluate(([w, h]) => {
      const { N, THREE, cam, camara } = PRUEBA; camara();
      const niveles = N.filter((n) => typeof n.id === 'number' && n.id > 0).sort((a, b) => a.id - b.id), alto = niveles[1].y - niveles[0].y;
      const pt = (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(cam); return [Math.round((v.x + 1) / 2 * w * 10) / 10, Math.round((1 - v.y) / 2 * h * 10) / 10]; };
      return Object.fromEntries(niveles.map((n) => { const a = n.y - .15, b = n.y + alto - .15; 
        const base = [pt(-11, a, 7.6), pt(11, a, 7.6), pt(11, a, -6), pt(11, b, -6)];
        // El último piso está retirado del frente: la terraza empieza en z = 3 y se marca hasta la baranda.
        return [n.id, [...base, ...(n === niveles.at(-1) ? [pt(11, b, 3), pt(-11, b, 3), pt(-11, a + 1.2, 3), pt(-11, a + 1.2, 7.6)] : [pt(11, b, 7.6), pt(-11, b, 7.6)])]]; }));
    }, FORMATOS[f]);
    await q.close();
  }
  await writeFile('src/data/zonas.json', JSON.stringify(zonas) + '\n');
  console.log(datos.unidades.length, 'unidades,', Object.keys(zonas.escritorio.unidades).length, 'zonas');
} finally { await navegador.close(); }
