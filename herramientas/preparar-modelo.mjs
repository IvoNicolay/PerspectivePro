// Copia el modelo para /modelo: Three.js y tipografías locales, enlace de vuelta y ?unidad=301.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';

let html = await readFile('contexto/modelo3d/index.html', 'utf8');
const cambiar = (de, a) => { if (!html.includes(de)) throw new Error('El modelo cambió, no encuentro: ' + de.slice(0, 60)); html = html.replaceAll(de, () => a); };
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
cambiar(CDN + 'build/three.module.min.js', '/modelo3d/three.module.min.js');
cambiar(CDN + 'examples/jsm/geometries/RoundedBoxGeometry.js', '/modelo3d/RoundedBoxGeometry.js');
cambiar('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..600&family=IBM+Plex+Mono&display=swap">',
  '<link rel="stylesheet" href="/modelo3d/tipografias.css"><link rel="icon" href="/icono.svg">');
cambiar('<html lang="es">', '<html lang="es" data-theme="light">');
cambiar('<b>PerspectivePro</b>', '<a href="/proyectos/arrayan" style="color:inherit;text-decoration:none;flex:none;display:flex;align-items:center;min-height:44px"><b>PerspectivePro</b></a>');
cambiar('font-size:13px', 'font-size:14px');
cambiar('.m{font:13px/1.4', '.m{font:14px/1.4');
cambiar("$('carga').remove();", "{const u=U.find(q=>q.id===new URLSearchParams(location.search).get('unidad'));if(u)verPlanta(N.find(n=>n.id===u.n),u)}$('carga').remove();");

await mkdir('public/modelo3d', { recursive: true });
await mkdir('src/generado', { recursive: true });
await copyFile('node_modules/three/build/three.module.min.js', 'public/modelo3d/three.module.min.js');
await copyFile('node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js', 'public/modelo3d/RoundedBoxGeometry.js');
await copyFile('node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2', 'public/modelo3d/archivo.woff2');
await copyFile('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2', 'public/modelo3d/plex-mono.woff2');
await writeFile('public/modelo3d/tipografias.css', `@font-face{font-family:Archivo;src:url(archivo.woff2) format("woff2");font-weight:100 900;font-stretch:62% 125%;font-display:swap}
@font-face{font-family:"IBM Plex Mono";src:url(plex-mono.woff2) format("woff2");font-weight:400;font-display:swap}
`);
await writeFile('src/generado/modelo.html', html);
console.log('Modelo listo para /modelo');
