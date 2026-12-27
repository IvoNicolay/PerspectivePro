// Saca las tomas del modelo 3D, sin interfaz: base, arcilla y líneas con la misma cámara.
// Uso: npm run tomas -- [salida] [muestras] [toma] [--version=base,arcilla,lineas] [--formato=16x9,9x16]
import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { FORMATOS, abrirNavegador, abrirModelo, irA, ponerArcilla, lineas } from './modelo.mjs';

const entrar = (n, u, amb) => `P.verPlanta(P.N[${n}],P.U.find(u=>u.id==='${u}'));P.entrar(P.E.n.L.amb.find(a=>a.u===P.E.u.i&&a.n==='${amb}'))`;
const comun = (n, amb) => `P.verPlanta(P.N[${n}]);P.entrar(P.E.n.L.amb.find(a=>a.n==='${amb}'))`;
const rad = (g) => g * Math.PI / 180;
// vertical = cambios para 9:16, donde el panel de texto tapa la parte de abajo. En 16:9, 06 deja lugar al panel.
// O = cámara orbital (x,y,z objetivo; r distancia; th giro; ph inclinación desde arriba)
// J = cámara interior (x,y,z posición; yaw giro; pit inclinación)
export const TOMAS = [
  { id: '01-fachada',  ir: 'P.exterior()', vertical: { y: 0 } },
  { id: '02-terraza',  ir: 'P.exterior()', O: { x: -7.2, y: 11.3, z: 7, r: 17, th: 0.3, ph: 1.44 } },
  // Desde el ventanal hacia el fondo: living a la izquierda, cocina a la derecha.
  { id: '03-living',   ir: entrar(3, '301', 'Living comedor'), J: { x: -6.4, y: 11.41, z: 5, yaw: rad(184), pit: -0.1 } },
  { id: '04-cocina',   ir: entrar(3, '301', 'Cocina') },
  { id: '05-corte',    ir: 'P.verPlanta(P.N[3])', O: { x: -7.2, y: 10, z: 0.8, r: 27, th: 0.3, ph: 0.6 } },
  { id: '06-planta',   ir: 'P.verPlanta(P.N[3])', O: { x: -5.5, y: 10, z: 0.8, r: 44, th: 0, ph: 0.03 }, vertical: { x: 0, r: 50, z: 11 } },
  // Galería y plantas por unidad de /proyectos/arrayan
  { id: '08-azotea',     formatos: ['16x9'], ir: comun(8, 'Piscina y solárium') },
  { id: '09-dormitorio', formatos: ['16x9'], ir: entrar(3, '301', 'Dormitorio en suite') },
  { id: 'unidad-301', formatos: ['4x3'], ir: 'P.verPlanta(P.N[3])', O: { x: -7.25, y: 10, z: 0.8, r: 28, th: 0, ph: 0.03 } },
  { id: 'unidad-302', formatos: ['4x3'], ir: 'P.verPlanta(P.N[3])', O: { x: 0, y: 10, z: 4.05, r: 17, th: 0, ph: 0.03 } },
  { id: 'unidad-701', formatos: ['4x3'], ir: 'P.verPlanta(P.N[7])', O: { x: -5.5, y: 22, z: 0.8, r: 28, th: 0, ph: 0.03 } },
];

async function principal() {
  const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
  const opc = (n, d) => (args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d).split(',');
  const [salida = 'assets', muestras = '120', solo] = pos;
  const versiones = opc('version', 'base,arcilla,lineas'), formatos = opc('formato', Object.keys(FORMATOS).join());
  const navegador = await abrirNavegador();
  try {
    for (const v of versiones) await mkdir(`${salida}/${v}`, { recursive: true });
    for (const f of formatos) {
      const tomas = TOMAS.filter((t) => (!solo || t.id === solo) && (t.formatos ?? ['16x9', '9x16']).includes(f));
      if (!tomas.length) continue;
      const sacar = async (version) => {
        const p = await abrirModelo(navegador, FORMATOS[f]);
        if (version === 'arcilla') await ponerArcilla(p);
        for (const t of tomas) {
          await irA(p, t, f);
          if (version !== 'lineas') {
            await p.waitForFunction(`PRUEBA.muestra >= ${muestras}`);
            const foto = sharp(await p.screenshot());
            await (version === 'arcilla' ? foto.modulate({ saturation: 0 }) : foto).png().toFile(`${salida}/${version}/${t.id}-${f}.png`);
          }
          if (version === 'lineas') await writeFile(`${salida}/lineas/${t.id}-${f}.png`, await lineas(p));
          console.log('Lista', version, t.id, f);
        }
        await p.close();
      };
      for (const v of versiones) await sacar(v);
    }
  } finally { await navegador.close(); }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await principal();
