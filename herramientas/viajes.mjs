// Viajes de cámara con el edificio que se abre: fachada → corte de cada piso, corte → living y cocina → corte.
// La forma sale del modelo; el color, de las fotos de assets/realismo. Sin costo.
// Uso: node herramientas/viajes.mjs [piso-1,...,piso-7,living-01,living-03,cocina-corte] [--prueba]   --prueba: 8 cuadros en capturas/viajes
//      node herramientas/viajes.mjs --fotos   guarda la planta de cada piso en assets/realismo
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { abrirNavegador, abrirModelo, irA } from './modelo.mjs';
import { TOMAS } from './capturar.mjs';
import { prepararProyeccion } from './proyeccion.mjs';
import { guardarTira, guardarVideo } from './video.mjs';

const toma = (n) => TOMAS.find((t) => t.id.startsWith(n));
const VIAJES = {
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((k) => [`piso-${k}`, { tipo: 'abrir', de: '01', a: '06', k, seg: 2.8, viaje: { vistas: [{}, { corte: 3 }], plegar: [0, 1] } }])),
  'living-01': { tipo: 'bajar', de: '06', a: '03', k: 3, seg: 2.8, viaje: { vistas: [{ corte: 3 }, {}] } },
  'living-03': { tipo: 'bajar', de: '06', a: '03', k: 3, seg: 2.8, espejo: true, viaje: { vistas: [{ corte: 3 }, {}], espejo: [0, 1] } },
  'cocina-corte': { tipo: 'bajar', de: '05', a: '04', k: 3, seg: 2, viaje: { vistas: [{ corte: 3 }, {}] } },
};

// Deja window.geometria(modo, piso, altura) y un plano de corte que afecta solo al edificio.
export const prepararCorte = (p) => p.evaluate(() => {
  const { N, M, THREE } = PRUEBA; window.TECHO = { value: 1e9 };
  Object.values(M).forEach((m, i) => {
    if (!m.isMeshStandardMaterial) return;
    const brillo = m === M.vidrio || m === M.baranda, antes = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      antes.call(m, s, r); s.uniforms.techo = window.TECHO;
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float techo;\nvoid main() {\nif(techo<1e8){vec3 w=(inverse(viewMatrix)*vec4(-vViewPosition,1.)).xyz;if(abs(w.x)<11.4&&w.z>-6.4&&w.z<8.&&w.y>techo)discard;}');
      if (brillo) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular=vec3(0.);');
    };
    m.customProgramCacheKey = () => 'corte' + i; m.needsUpdate = true;
  });
  window.geometria = (modo, k, altura = 1e9) => {
    window.TECHO.value = modo === 'bajar' ? altura : 1e9;
    N.forEach((n, i) => {
      const fuera = modo === 'corte' ? i > k : modo === 'bajar' && n.y - .26 > altura, cortado = modo === 'corte' && i === k;
      n.base.visible = !fuera; n.full.visible = !fuera && !cortado; n.cut.visible = cortado;
    });
  };
});
export const pose = (p) => p.evaluate(() => { const { E, O, cam, camara } = PRUEBA; camara(); return { O: { ...O }, p: cam.position.toArray(), q: cam.quaternion.toArray(), fov: cam.fov, amb: E.amb && E.n.L.amb.indexOf(E.amb) }; });

// Prepara la página para un viaje. Después, cuadro(t, muestras) devuelve el PNG.
export async function abrirViaje(navegador, v, tam) {
  const p = await abrirModelo(navegador, tam);
  await irA(p, toma(v.a), '16x9'); const fin = await pose(p);
  await irA(p, toma(v.de), '16x9'); const ini = await pose(p);
  await prepararCorte(p);
  const final = v.espejo ? await p.evaluate((f) => { const { THREE } = PRUEBA, q = f.q; return { ...f, p: [-f.p[0], f.p[1], f.p[2]], q: [q[0], -q[1], -q[2], q[3]] }; }, fin) : fin;
  await prepararProyeccion(p, toma(v.de).id, toma(v.a).id, ini, fin, false, v.viaje);
  const cuadro = async (t, muestras) => {
    const url = await p.evaluate(({ tipo, k, ini, fin, t, muestras }) => {
      const P = PRUEBA, { E, N, THREE, hemi, foco, ren, mF, interior } = P, V = THREE.MathUtils.lerp, S = THREE.MathUtils.smoothstep;
      const y = N[k].y; window.ESPERA = -1;
      if (tipo === 'abrir') {
        E.modo = 'ext'; E.n = E.amb = null; P.luzModo();
        const a = ini.O, b = { ...fin.O, y: fin.O.y + y - N[3].y }, O = {}; for (const c of ['x', 'y', 'z', 'ph', 'th']) O[c] = V(a[c], b[c], t); O.r = a.r * (b.r / a.r) ** t;
        const ojo = new THREE.Vector3(O.x + O.r * Math.sin(O.ph) * Math.sin(O.th), O.y + O.r * Math.cos(O.ph), O.z + O.r * Math.sin(O.ph) * Math.cos(O.th));
        const m = new THREE.Matrix4().lookAt(ojo, new THREE.Vector3(O.x, O.y, O.z), new THREE.Vector3(0, 1, 0));
        window.LIBRE = { p: ojo.toArray(), q: new THREE.Quaternion().setFromRotationMatrix(m).toArray(), fov: 32, near: .5 };
        // Los niveles de arriba se retiran de arriba hacia abajo, hasta 1,20 m del piso elegido.
        let h = V(N.at(-1).y + 3.6, y + 1.2, S(t, .06, .72));
        // Al llegar a una losa la saltea: cortada por el medio se vería como una tapa negra.
        for (const n of N) if (h > n.y - .45 && h < n.y + .06) h = n.y - .45;
        if (t <= .06) window.geometria('todo'); else if (t >= .72) window.geometria('corte', k); else window.geometria('bajar', k, h);
      } else {
        // La altura baja en escala logarítmica: el acercamiento se siente parejo de punta a punta.
        const alto = ini.p[1] - y, bajo = fin.p[1] - y, h = bajo * (alto / bajo) ** (1 - t), s = 1 - (h - bajo) / (alto - bajo);
        const q = new THREE.Quaternion().fromArray(ini.q).slerp(new THREE.Quaternion().fromArray(fin.q), S(t, .38, 1));
        window.LIBRE = { p: [V(ini.p[0], fin.p[0], s), y + h, V(ini.p[2], fin.p[2], s)], q: q.toArray(), fov: V(ini.fov, fin.fov, S(t, .3, 1)), near: h < 6 ? .05 : .5 };
        // Los muros crecen antes de entrar y el techo aparece cuando la cámara ya está abajo.
        if (h < 2.6) window.geometria('todo'); else if (h > 16) window.geometria('corte', k); else window.geometria('bajar', k, y + V(1.2, 2.62, 1 - S(h, 5, 16)));
        const foto = () => ({ e: ren.toneMappingExposure, hc: hemi.color.clone(), hg: hemi.groundColor.clone(), fi: foco.intensity, fp: foco.position.clone(), g: mF.uniforms.g.value, m: interior.map((m) => m.envMapIntensity) });
        const luz = (modo, amb) => { E.modo = modo; E.n = N[k]; E.amb = amb == null ? null : N[k].L.amb[amb]; P.luzModo(); return foto(); };
        const A = luz('pla'), B = luz('int', fin.amb), z = S(t, .6, .95); window.TE = z; if (z < 1) E.modo = 'pla';
        ren.toneMappingExposure = V(A.e, B.e, z); hemi.color.copy(A.hc).lerp(B.hc, z); hemi.groundColor.copy(A.hg).lerp(B.hg, z); foco.intensity = V(A.fi, B.fi, z); foco.position.copy(B.fp); mF.uniforms.g.value = V(A.g, B.g, z);
        interior.forEach((m, i) => { m.envMapIntensity = V(A.m[i], B.m[i], z); });
      }
      P.tocar(); for (let i = 0; i <= muestras; i++) P.dibuja();
      window.proyectar(t); return P.cv.toDataURL('image/png');
    }, { tipo: v.tipo, k: v.k, ini, fin: final, t, muestras });
    return Buffer.from(url.split(',')[1], 'base64');
  };
  return { p, cuadro };
}

async function principal() {
  const ids = process.argv.slice(2).filter((a) => !a.startsWith('--')).flatMap((a) => a.split(',')), prueba = process.argv.includes('--prueba');
  const navegador = await abrirNavegador(), cola = ids.length ? ids : Object.keys(VIAJES);
  try {
    if (process.argv.includes('--fotos')) {
      await Promise.all([1, 2, 4, 5, 6, 7].map(async (k) => { const { p, cuadro } = await abrirViaje(navegador, VIAJES[`piso-${k}`], [1920, 1080]); await writeFile(`assets/realismo/06-planta-piso${k}-16x9.png`, await cuadro(1, 60)); await p.close(); console.log('Planta', k); }));
      return;
    }
    const obrero = async () => {
      for (let id; (id = cola.shift());) {
        const v = VIAJES[id], { p, cuadro } = await abrirViaje(navegador, v, [1600, 900]), png = [], inicio = Date.now();
        if (prueba) {
          for (let i = 0; i < 8; i++) png.push(await sharp(await cuadro(i / 7, 10)).resize(800).toBuffer());
          await mkdir('capturas/viajes', { recursive: true });
          await sharp({ create: { width: 1600, height: 1800, channels: 3, background: '#fff' } }).composite(png.map((input, i) => ({ input, left: i % 2 * 800, top: (i >> 1) * 450 }))).jpeg({ quality: 88 }).toFile(`capturas/viajes/${id}.jpg`);
        } else {
          if (id === 'cocina-corte') { // tramo del recorrido: sin aceleración, la pone el scroll
            for (let i = 0; i < 120; i++) png.push(await cuadro(1 - i / 119, 14));
            await guardarTira(png, 'public/recorrido/escritorio/tiras/04-05', 5.7e6); await p.close(); continue;
          }
          const n = Math.round(v.seg * 60);
          for (let i = 0; i < n; i++) { const x = i / (n - 1); png.push(await cuadro(x * x * x * (x * (x * 6 - 15) + 10), 12)); }
          await guardarVideo(png, `public/espacios/${id}.mp4`, { fps: 60, crf: 23 }); await guardarVideo(png.reverse(), `public/espacios/${id}-vuelta.mp4`, { fps: 60, crf: 23 });
        }
        await p.close(); console.log(id, `${((Date.now() - inicio) / 1000).toFixed(0)} s`);
      }
    };
    await Promise.all([1, 2, 3, 4].map(obrero));
  } finally { await navegador.close(); }
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await principal();
