// Cuadros provisorios del recorrido: mueve la cámara del modelo entre paradas y guarda WebP.
// Uso: node herramientas/secuencia.mjs [--tramo=01-02,...] [--formato=escritorio,celular] [--cada=1] [--realista]
// Con --tira guarda el doble de cuadros en H.264 por partes (public/recorrido/<formato>/tiras), para el scroll fluido.
// Con --video guarda cada tramo realista como transición de ida y de vuelta para /modelo.
// Con --realista proyecta las imágenes de assets/realismo sobre el modelo (solo escritorio).
import { mkdir, rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { abrirNavegador, abrirModelo, irA } from './modelo.mjs';
import { TOMAS } from './capturar.mjs';
import { prepararProyeccion } from './proyeccion.mjs';
import { guardarTira, guardarVideo } from './video.mjs';

const FORMATOS = {
  escritorio: { nombre: '16x9', tam: [1600, 900], cuadros: 60, tope: 5.7e6 },
  celular: { nombre: '9x16', tam: [720, 1280], cuadros: 36, tope: 2.35e6 },
};
const TRAMOS = { '01-02': 'orbita', '02-03': 'entrada', '03-04': 'interior', '05-06': 'orbita' };
const MUESTRAS = 32;
const opc = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d).split(',');
const tramos = opc('tramo', Object.keys(TRAMOS).join()), video = process.argv.includes('--video'), realista = video || process.argv.includes('--realista'), formatos = opc('formato', realista ? 'escritorio' : 'escritorio,celular'), cada = Number(opc('cada', '1')[0]);
if (video) FORMATOS.escritorio.cuadros = 120;
const tira = process.argv.includes('--tira'); if (tira) { FORMATOS.escritorio.cuadros = 120; FORMATOS.celular.cuadros = 72; }
const raiz = opc('salida', 'public/recorrido')[0];
const toma = (n) => TOMAS.find((t) => t.id.startsWith(n));

// Pose completa de una parada, leída del modelo.
const pose = (p) => p.evaluate(() => {
  const { E, O, J, cam, camara } = PRUEBA; camara();
  return { O: { ...O }, J: { ...J }, p: cam.position.toArray(), q: cam.quaternion.toArray(), fov: cam.fov, amb: E.amb && E.n.L.amb.indexOf(E.amb) };
});

const navegador = await abrirNavegador();
try {
  await Promise.all(formatos.map(async (fmt) => {
    const f = FORMATOS[fmt];
    await mkdir(`${raiz}/${fmt}/paradas`, { recursive: true });
    for (const id of tramos) {
      const p = await abrirModelo(navegador, f.tam), [a, b] = id.split('-');
      await irA(p, toma(b), f.nombre); const fin = await pose(p);
      await irA(p, toma(a), f.nombre); const ini = await pose(p);
      await p.evaluate(() => { // con pocas muestras, la luz del cielo deja destellos puntuales en los vidrios
        for (const m of [PRUEBA.M.vidrio, PRUEBA.M.baranda]) { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular=vec3(0.);'); }; m.needsUpdate = true; }
      });
      if (realista) await prepararProyeccion(p, toma(a).id, toma(b).id, ini, fin);
      const png = [];
      for (let i = 0; i < f.cuadros; i += cada) {
        const url = await p.evaluate(({ tipo, ini, fin, t, muestras }) => {
          const P = PRUEBA, { E, N, O, J, THREE, hemi, foco, ren, mF, interior } = P, V = THREE.MathUtils.lerp;
          window.ESPERA = -1;
          if (tipo === 'orbita') {
            const giro = Math.atan2(Math.sin(fin.O.th - ini.O.th), Math.cos(fin.O.th - ini.O.th));
            for (const c of ['x', 'y', 'z', 'ph']) O[c] = V(ini.O[c], fin.O[c], t);
            O.th = ini.O.th + giro * t; O.r = ini.O.r * (fin.O.r / ini.O.r) ** t; // la escala cambia parejo
          } else {
            const foto = () => ({ e: ren.toneMappingExposure, hc: hemi.color.clone(), hg: hemi.groundColor.clone(), fi: foco.intensity, fp: foco.position.clone(), g: mF.uniforms.g.value, m: interior.map((m) => m.envMapIntensity) });
            const luz = (modo, amb) => { E.modo = modo; E.n = modo === 'ext' ? null : N[3]; E.amb = amb == null ? null : N[3].L.amb[amb]; P.luzModo(); return foto(); };
            let k = t, A, B;
            if (tipo === 'entrada') {
              const s = 1 - (1 - t) ** 1.7; // se acerca más despacio al llegar al vidrio
              A = luz('ext'); B = luz('int', fin.amb); k = THREE.MathUtils.smoothstep(t, .45, .95);
              if (k < 1) { E.modo = 'ext'; E.n = null; }
              window.TE = k;
              const q = new THREE.Quaternion().fromArray(ini.q).slerp(new THREE.Quaternion().fromArray(fin.q), THREE.MathUtils.smoothstep(s, .1, 1));
              window.LIBRE = { p: ini.p.map((v, i) => V(v, fin.p[i], s)), q: q.toArray(), fov: V(ini.fov, fin.fov, s), near: s < .8 ? .5 : .05 };
            } else {
              A = luz('int', ini.amb); B = luz('int', fin.amb);
              for (const c of ['x', 'y', 'z', 'pit']) J[c] = V(ini.J[c], fin.J[c], t);
              J.yaw = ini.J.yaw + Math.atan2(Math.sin(fin.J.yaw - ini.J.yaw), Math.cos(fin.J.yaw - ini.J.yaw)) * t;
            }
            ren.toneMappingExposure = V(A.e, B.e, k); hemi.color.copy(A.hc).lerp(B.hc, k); hemi.groundColor.copy(A.hg).lerp(B.hg, k);
            // La luz del ambiente entra al final: antes haría destellos en los vidrios.
            foco.intensity = V(A.fi, B.fi, tipo === 'entrada' ? THREE.MathUtils.smoothstep(t, .93, 1) : k); foco.position.copy(tipo === 'entrada' ? B.fp : A.fp.lerp(B.fp, k)); mF.uniforms.g.value = V(A.g, B.g, k);
            interior.forEach((m, i) => { m.envMapIntensity = V(A.m[i], B.m[i], k); });
          }
          P.tocar();
          for (let i = 0; i <= muestras; i++) P.dibuja();
          window.proyectar?.(t);
          return P.cv.toDataURL('image/png');
        }, { tipo: TRAMOS[id], ini, fin, t: video ? ((x) => x * x * (3 - 2 * x))(i / (f.cuadros - 1)) : i / (f.cuadros - 1), muestras: tira || video ? (realista ? 14 : 24) : MUESTRAS });
        png.push([i, Buffer.from(url.split(',')[1], 'base64')]);
      }
      await p.close();
      if (tira) { await guardarTira(png.map(([, b]) => b), `${raiz}/${fmt}/tiras/${id}`, f.tope); continue; }
      if (video) {
        await guardarVideo(png.map(([, b]) => b), `public/espacios/${id}.mp4`, { fps: 60, crf: 23 });
        await guardarVideo(png.map(([, b]) => b).reverse(), `public/espacios/${b}-${a}.mp4`, { fps: 60, crf: 23 });
        console.log('Transición', id); continue;
      }
      // Baja la calidad solo si el tramo pasa el tope de peso.
      const dir = `${raiz}/${fmt}/${id}`; await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
      let q = 80, webp, peso;
      do { q -= 4; webp = await Promise.all(png.map(([, b]) => sharp(b).webp({ quality: q, effort: 4 }).toBuffer())); peso = webp.reduce((s, b) => s + b.length, 0); } while (peso * cada > f.tope && q > 38);
      await Promise.all(webp.map((b, j) => writeFile(`${dir}/${String(png[j][0]).padStart(3, '0')}.webp`, b)));
      const parada = (n, b) => sharp(realista ? `assets/realismo/${toma(n).id}-16x9.png` : b).resize(...f.tam).webp({ quality: 80, effort: 6 }).toFile(`${raiz}/${fmt}/paradas/${n}.webp`);
      await parada(a, png[0][1]); if (cada === 1) await parada(b, png.at(-1)[1]);
      console.log(fmt, id, `${png.length} cuadros, ${(peso / 1e6).toFixed(2)} MB, calidad ${q}`);
    }
  }));
} finally { await navegador.close(); }
