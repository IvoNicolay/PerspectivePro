// Video corto de cada espacio: la cámara avanza apenas desde la foto realista y vuelve a ella, sin salir de lo que la foto muestra.
// Uso: node herramientas/paseos.mjs [01,02,03,04]   Un clip de Higgsfield puede reemplazar cualquiera: public/espacios/video-0N.mp4
import { abrirNavegador, abrirModelo, irA } from './modelo.mjs';
import { TOMAS } from './capturar.mjs';
import { prepararProyeccion } from './proyeccion.mjs';
import { guardarVideo } from './video.mjs';

// de/a: el par de fotos; solo se proyecta la del espacio. Metros que se mueve la cámara y distancia de lo que mira.
const PASEOS = {
  '01': { de: '01', a: '02', adelante: 7, lado: 0, mira: 60 },
  '02': { de: '01', a: '02', adelante: 1.8, lado: .45, mira: 16 },
  '03': { de: '03', a: '04', adelante: .35, lado: 0, mira: 4.5 },
  '04': { de: '03', a: '04', adelante: .35, lado: 0, mira: 3.5 },
};
const CUADROS = 84, FPS = 24;
const toma = (n) => TOMAS.find((t) => t.id.startsWith(n));
const pose = (p) => p.evaluate(() => { const { cam, camara } = PRUEBA; camara(); return { p: cam.position.toArray(), q: cam.quaternion.toArray(), fov: cam.fov }; });
const navegador = await abrirNavegador();
try {
  await Promise.all((process.argv[2] ?? Object.keys(PASEOS).join()).split(',').map(async (id) => {
    const c = PASEOS[id], p = await abrirModelo(navegador, [1600, 900]), otra = id === c.de ? c.a : c.de;
    await irA(p, toma(otra), '16x9'); const lejos = await pose(p);
    await irA(p, toma(id), '16x9'); const aca = await pose(p);
    await prepararProyeccion(p, toma(c.de).id, toma(c.a).id, ...(id === c.de ? [aca, lejos] : [lejos, aca]), true);
    const png = [];
    for (let i = 0; i < CUADROS; i++) {
      const url = await p.evaluate(({ c, aca, k, propia }) => {
        const { THREE } = PRUEBA, q = new THREE.Quaternion().fromArray(aca.q), giro = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(c.lado * k, c.mira - c.adelante * k));
        const v = new THREE.Vector3(c.lado * k, 0, -c.adelante * k).applyQuaternion(q);
        window.ESPERA = -1; window.LIBRE = { p: aca.p.map((x, j) => x + v.getComponent(j)), q: giro.multiply(q).toArray(), fov: aca.fov * (1 - .06 * k), near: .05 };
        PRUEBA.tocar(); for (let j = 0; j < 12; j++) PRUEBA.dibuja();
        window.proyectar(propia); return PRUEBA.cv.toDataURL('image/png');
      }, { c, aca, propia: id === c.de ? 0 : 1, k: (1 - Math.cos(Math.PI * i / (CUADROS - 1))) / 2 });
      png.push(Buffer.from(url.split(',')[1], 'base64'));
    }
    await p.close();
    await guardarVideo([...png, ...png.slice(1, -1).reverse()], `public/espacios/video-${id}.mp4`, { fps: FPS, crf: 21 });
    console.log('Video', id);
  }));
} finally { await navegador.close(); }
