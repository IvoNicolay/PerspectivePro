// Abre contexto/modelo3d/index.html en Chromium, sin red y sin interfaz.
// El archivo original no se toca: el gancho PRUEBA se amplía en memoria al servirlo.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const FORMATOS = { '16x9': [1920, 1080], '9x16': [1080, 1920], '4x3': [1600, 1200] };

// [original, reemplazo]. Con LIBRE y TE sin definir, el modelo se comporta igual que siempre.
const PARCHES = [
  ['PRUEBA:{E,N,U,O,J,', 'PRUEBA:{E,N,U,O,J,THREE,M,POLI,TIPO,EST,esc,cam,cieloU,cuad,cv,mF,hemi,foco,interior,luzModo,camara,'],
  // cámara libre para pasar de afuera hacia adentro
  ['function camara(){', 'function camara(){if(window.LIBRE){const l=window.LIBRE;cam.fov=l.fov;cam.near=l.near;cam.position.fromArray(l.p);cam.quaternion.fromArray(l.q);cam.updateProjectionMatrix();cam.updateMatrixWorld();return}'],
  // luz de interior gradual (0 afuera, 1 adentro) en vez de encendida o apagada
  ['domo.intensity=E.techo?13:3.7;hemi.intensity=E.techo?.36:.38;', 'domo.intensity=mix(3.7,13,window.TE??+!!E.techo);hemi.intensity=E.techo?.36:.38;'],
  ['if(g>1.){c=pow(c/.42,vec3(g))*.42*vec3(1.05,1.,.89);}', 'c=pow(c/.42,vec3(g))*.42*mix(vec3(1.),vec3(1.05,1.,.89),(g-1.)/.2);'],
  ['performance.now()-quieto<140', 'performance.now()-quieto<(window.ESPERA??140)'],
];

export const abrirNavegador = () => chromium.launch({
  channel: process.env.CANAL ?? 'chromium', // el modo sin ventana completo usa la placa de video
  args: ['--ignore-gpu-blocklist', ...(process.env.SIN_GPU ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])],
});

export async function abrirModelo(navegador, [width, height]) {
  const original = await readFile(resolve('contexto/modelo3d/index.html'), 'utf8');
  const html = PARCHES.reduce((h, [de, a]) => {
    if (!h.includes(de)) throw new Error('El modelo cambió, no encuentro: ' + de.slice(0, 50));
    return h.replace(de, () => a);
  }, original);
  const p = await navegador.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(180000);
  p.on('pageerror', (e) => console.error('Error en el modelo:', e.message));
  await p.route('**/*', (r) => {
    const u = r.request().url();
    if (u.includes('/npm/three@0.170.0/')) return r.fulfill({ path: resolve('node_modules/three', u.split('three@0.170.0/')[1]), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
    if (u.startsWith('http://modelo.local/')) return r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
    return r.abort();
  });
  await p.goto('http://modelo.local/?prueba');
  await p.waitForFunction('window.PRUEBA && !document.getElementById("carga")');
  await p.addStyleTag({ content: 'header,nav,aside,#mod,#leg,#ayuda,#sol,#et{display:none!important}main{position:fixed!important;inset:0}' });
  return p;
}

// Lleva la cámara a una toma y espera a que quede fija.
export async function irA(p, t, formato) {
  if (formato === '9x16' && t.vertical) t = { ...t, O: { ...t.O, ...t.vertical } };
  await p.evaluate(`{const P=PRUEBA;${t.ir}}`);
  await p.waitForTimeout(1500); // transición propia del modelo
  if (t.O) await p.waitForFunction((o) => {
    const quieta = Object.keys(o).every((k) => Math.abs(PRUEBA.O[k] - o[k]) < 1e-6);
    window.firme = quieta ? (window.firme || 0) + 1 : 0;
    if (!quieta) { Object.assign(PRUEBA.O, o); PRUEBA.tocar(); }
    return window.firme > 8;
  }, t.O, { polling: 60 });
  if (t.J) await p.evaluate((j) => { Object.assign(PRUEBA.J, j); PRUEBA.tocar(); }, t.J);
  await p.waitForTimeout(250);
}

// Mismo render, con todo en gris claro. El vidrio conserva su transparencia.
export const ponerArcilla = (p) => p.evaluate(() => {
  const { M, cieloU, tocar } = PRUEBA;
  for (const [n, m] of Object.entries(M)) {
    if (n === 'vidrio' || n === 'baranda' || n === 'marca') continue;
    if (n === 'hoja') m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=vec3(.62);'); };
    else { m.map = m.bumpMap = m.emissiveMap = null; m.color.setScalar(n === 'poche' ? .06 : n === 'vent' ? .3 : .68); }
    m.emissive?.setScalar(0); m.metalness = 0; m.roughness = 1; m.needsUpdate = true;
  }
  cieloU.ze.value.setScalar(.62); cieloU.ho.value.setScalar(.8); cieloU.sc.value.setScalar(0); cieloU.nu.value = 0;
  tocar();
});

// Dibujo de líneas con la cámara actual: quiebres de profundidad y de normal. Devuelve un PNG.
export async function lineas(p) {
  const url = await p.evaluate(() => {
    const { THREE, esc, cam, ren, cuad, cv } = PRUEBA;
    const mat = (id) => new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { id: { value: id } },
      vertexShader: `varying vec3 n;varying float z;void main(){vec4 q=vec4(position,1.);vec3 m=normal;
        #ifdef USE_INSTANCING
        q=instanceMatrix*q;m=mat3(instanceMatrix)*m;
        #endif
        vec4 v=modelViewMatrix*q;n=normalMatrix*m;z=-v.z;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `varying vec3 n;varying float z;uniform float id;void main(){
        if(id>1.5&&id<2.5)gl_FragColor=vec4(5.,0.,0.,0.);
        else{vec3 m=normalize(n)*(gl_FrontFacing?1.:-1.);gl_FragColor=vec4(m.xy,id,1./z);}}`,
    });
    // id 1 = muro cortado, 2 = follaje, 3 = parasoles, 4 en adelante = un número por material
    const mats = {}, previo = [], deMaterial = (n) => mats[n] ??= mat({ poche: 1, hoja: 2, listones: 3 }[n] ?? 4 + Object.keys(mats).length);
    esc.traverse((o) => {
      if (!o.isMesh) return;
      previo.push([o, o.material, o.visible]);
      const n = o.material.name, m = o.material;
      if (m === PRUEBA.M.baranda || n === 'cortina' || m.isShaderMaterial) o.visible = false;
      else o.material = deMaterial(n || m.uuid);
    });
    const w = cv.width * 2, h = cv.height * 2;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const fin = new THREE.WebGLRenderTarget(w, h);
    const fondo = ren.getClearColor(new THREE.Color()), alfa = ren.getClearAlpha();
    cam.clearViewOffset(); ren.setClearColor(0, 0); ren.setRenderTarget(rt); ren.clear(); ren.render(esc, cam);
    const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
    const borde = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, vertexShader: vs, uniforms: { t: { value: rt.texture }, p: { value: new THREE.Vector2(1 / w, 1 / h) } },
      fragmentShader: `varying vec2 u;uniform sampler2D t;uniform vec2 p;
        float par(vec4 c,vec4 a,vec4 b){
          if(c.x>4.||a.x>4.||b.x>4.)return (c.x>4.&&a.x>4.&&b.x>4.)?0.:.4;
          if(c.z<.5)return 0.; // cielo
          float k=max(c.w,1e-4),d=abs(a.w+b.w-2.*c.w)/k,q=max(distance(c.xy,a.xy),distance(c.xy,b.xy));
          float f=smoothstep(.002,.012,c.w); // lo lejano se dibuja más tenue
          float m=max(step(.5,abs(c.z-a.z)),step(.5,abs(c.z-b.z)));
          float g=max(step(.012,d),step(.45,q));
          if(abs(c.z-3.)<.1&&m<.5)g*=.22;
          return max(g,m*.75)*mix(.25,1.,f);}
        void main(){vec4 c=texture2D(t,u);float e=0.;
          e=max(e,par(c,texture2D(t,u+vec2(p.x,0.)),texture2D(t,u-vec2(p.x,0.))));
          e=max(e,par(c,texture2D(t,u+vec2(0.,p.y)),texture2D(t,u-vec2(0.,p.y))));
          if(abs(c.z-1.)<.1&&c.x<4.)e=1.;
          gl_FragColor=vec4(mix(vec3(239.,237.,232.),vec3(23.,25.,26.),e)/255.,1.);}`,
    });
    cuad(borde, fin);
    const copia = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: vs, uniforms: { t: { value: fin.texture } }, fragmentShader: 'varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,u);}' });
    cuad(copia, null);
    const salida = cv.toDataURL('image/png');
    for (const [o, m, v] of previo) { o.material = m; o.visible = v; }
    ren.setClearColor(fondo, alfa); rt.dispose(); fin.dispose(); PRUEBA.tocar();
    return salida;
  });
  return Buffer.from(url.split(',')[1], 'base64');
}
