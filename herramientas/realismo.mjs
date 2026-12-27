// Fotorrealismo con Gemini sobre las tomas base. Sin --gastar solo muestra qué haría y cuánto cuesta.
// Uso: node herramientas/realismo.mjs 01-fachada-16x9 [otra...] [--gastar]
// Sin costo: --importar=ruta/imagen.png toma una imagen hecha a mano en la web de Gemini, para una sola toma.
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { desvio, lamina } from './comparar.mjs';

const MODELO = 'gemini-nano-banana-2.1', COSTO = 0.05, REFERENCIA = 'assets/realismo/01-fachada-16x9.png';
const FIJA = `Conservá exactamente cámara, encuadre, cantidad de niveles, aberturas, balcones, muros y posición de muebles. Mejorá solo materiales, luz natural, vegetación, vidrio y textura. No agregues texto, carteles, logos ni personas identificables.`;
const existe = (f) => access(f).then(() => true, () => false);

const importar = process.argv.find((a) => a.startsWith('--importar='))?.slice(11);
const gastar = process.argv.includes('--gastar'), tomas = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!tomas.length) throw new Error('Indicá al menos una toma, por ejemplo 01-fachada-16x9');
for (const t of tomas) if (!await existe(`assets/base/${t}.png`)) throw new Error(`No existe assets/base/${t}.png`);

async function guardar(t, crudo, datos) {
  const base = `assets/base/${t}.png`, salida = `assets/realismo/${t}.png`, fecha = new Date().toISOString();
  const { width, height } = await sharp(base).metadata(), m = await sharp(crudo).metadata();
  const proporcion = (m.width / m.height) / (width / height);
  if (Math.abs(proporcion - 1) > .02) throw new Error(`${t}: la imagen es ${m.width}x${m.height}; tiene que tener la proporción de ${width}x${height}`);
  await mkdir('assets/realismo', { recursive: true }); await mkdir('assets/crudos', { recursive: true }); await mkdir('capturas', { recursive: true });
  const original = `assets/crudos/${t}-${fecha.replace(/\D/g, '').slice(0, 14)}.${m.format}`;
  await writeFile(original, crudo); // el original queda intacto, con su marca SynthID
  await sharp(crudo).resize(width, height, { fit: 'fill' }).png().toFile(salida);
  const medida = await desvio(base, salida);
  await writeFile(`assets/realismo/${t}.json`, JSON.stringify({ ...datos, fecha, base, crudo: original, tamano: [m.width, m.height], desvio: medida }, null, 2) + '\n');
  await lamina(base, salida, `capturas/realismo-${t}.png`);
  console.log(t, medida, medida.p90 <= 3 && medida.reconocidos >= 60 ? 'geometría en su lugar' : 'REVISAR: puede haber cambiado la forma');
}

if (importar) {
  if (tomas.length !== 1) throw new Error('--importar va con una sola toma');
  await guardar(tomas[0], await readFile(importar), { modelo: 'Gemini, generada a mano en la web', prompt: FIJA, referencia: null });
  process.exit(0);
}
console.log(`${MODELO}, 2K: ${tomas.length} imagen(es), unos US$ ${(tomas.length * COSTO).toFixed(2)}`);
if (!gastar) { console.log('Prueba sin costo. Agregá --gastar para generar.'); process.exit(0); }

try { process.loadEnvFile('.env'); } catch { /* se avisa abajo */ }
if (!process.env.GEMINI_API_KEY) throw new Error('Falta GEMINI_API_KEY en .env');
const { GoogleGenAI } = await import('@google/genai');
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

for (const t of tomas) {
  const base = `assets/base/${t}.png`, conRef = !REFERENCIA.includes(t) && await existe(REFERENCIA);
  const prompt = conRef ? `La primera imagen es la que tenés que mejorar. La segunda es solo referencia de estilo, luz y materiales: no copies su contenido ni su encuadre.\n${FIJA}` : FIJA;
  const imagen = async (f) => ({ type: 'image', mime_type: 'image/png', data: (await readFile(f)).toString('base64') });
  const r = await ai.interactions.create({
    model: MODELO,
    input: [{ type: 'text', text: prompt }, await imagen(base), ...(conRef ? [await imagen(REFERENCIA)] : [])],
    response_format: { type: 'image', mime_type: 'image/png', aspect_ratio: t.endsWith('9x16') ? '9:16' : '16:9', image_size: '2K' },
  });
  if (!r.output_image?.data) throw new Error(`${t}: la respuesta no trae imagen`);
  await guardar(t, Buffer.from(r.output_image.data, 'base64'), { modelo: MODELO, prompt, referencia: conRef ? REFERENCIA : null });
}
