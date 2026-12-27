// Une cuadros PNG en un MP4 que cualquier navegador reproduce. Necesita ffmpeg en el PATH o en FFMPEG.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

// winget lo instala acá; el PATH nuevo recién se ve al abrir otra terminal.
function ffmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  const raiz = join(process.env.LOCALAPPDATA ?? '', 'Microsoft/WinGet/Packages');
  const paquete = existsSync(raiz) && readdirSync(raiz).find((d) => d.startsWith('Gyan.FFmpeg'));
  const version = paquete && readdirSync(join(raiz, paquete)).find((d) => d.startsWith('ffmpeg-'));
  return version ? join(raiz, paquete, version, 'bin/ffmpeg.exe') : 'ffmpeg';
}
export async function guardarVideo(cuadros, salida, { fps = 30, crf = 22 } = {}) {
  await mkdir(dirname(salida), { recursive: true });
  const p = spawn(ffmpeg(), ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', salida], { stdio: ['pipe', 'inherit', 'inherit'] });
  const fin = new Promise((ok, mal) => { p.on('error', mal); p.on('close', (c) => c ? mal(new Error(`ffmpeg terminó con ${c}`)) : ok()); });
  for (const b of cuadros) if (!p.stdin.write(b)) await new Promise((r) => p.stdin.once('drain', r));
  p.stdin.end(); await fin;
}

// Tira para el recorrido: H.264 sin contenedor, un cuadro clave cada GRUPO, en partes de PARTE cuadros que se bajan por separado.
export const GRUPO = 8, PARTE = 24;
export async function guardarTira(cuadros, carpeta, tope) {
  await rm(carpeta, { recursive: true, force: true }); await mkdir(carpeta, { recursive: true });
  const tmp = join(carpeta, 'todo.h264'); let datos, crf = 21;
  do {
    const p = spawn(ffmpeg(), ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', '60', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.2',
      '-bf', '0', '-g', String(GRUPO), '-keyint_min', String(GRUPO), '-sc_threshold', '0', '-x264-params', 'repeat-headers=1:aud=1', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-f', 'h264', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
    const fin = new Promise((ok, mal) => { p.on('error', mal); p.on('close', (c) => c ? mal(new Error('ffmpeg terminó con ' + c)) : ok()); });
    for (const b of cuadros) if (!p.stdin.write(b)) await new Promise((r) => p.stdin.once('drain', r));
    p.stdin.end(); await fin; datos = await readFile(tmp); crf += 1.5;
  } while (datos.length > tope && crf < 34);
  await rm(tmp);
  // Cada cuadro empieza con un delimitador (NAL 9).
  const inicios = []; for (let i = 0; i < datos.length - 4; i++) if (!datos[i] && !datos[i + 1] && !datos[i + 2] && datos[i + 3] === 1 && (datos[i + 4] & 31) === 9) inicios.push(i);
  if (inicios.length !== cuadros.length) throw new Error(`${carpeta}: ${inicios.length} cuadros en vez de ${cuadros.length}`);
  const largos = inicios.map((x, i) => (inicios[i + 1] ?? datos.length) - x);
  for (let i = 0; i < inicios.length; i += PARTE) await writeFile(join(carpeta, `${i / PARTE}.h264`), datos.subarray(inicios[i], inicios[i + PARTE] ?? datos.length));
  await writeFile(join(carpeta, 'indice.json'), JSON.stringify({ cuadros: cuadros.length, grupo: GRUPO, parte: PARTE, largos }) + '\n');
  console.log(carpeta, cuadros.length, 'cuadros,', (datos.length / 1e6).toFixed(2), 'MB, crf', crf - 1.5);
}
