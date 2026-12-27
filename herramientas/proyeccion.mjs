// Proyecta dos imágenes realistas sobre la geometría del modelo, cada una desde su propia cámara.
// La forma sale siempre del modelo: las imágenes solo ponen el color. Lo que ninguna vio lleva el color del modelo, ajustado.
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

// Cociente de color por zona entre la imagen realista y la base, para llevar el color del modelo al de la foto.
const RW = 64, RH = 36;
async function cociente(base, real) {
  const [b, r] = await Promise.all([base, real].map((f) => sharp(f).removeAlpha().resize(RW, RH, { fit: 'fill' }).blur(1.6).raw().toBuffer()));
  const c = Array.from(b, (v, i) => (r[i] + 12) / (v + 12)), lim = (v) => Math.min(1.5, Math.max(.6, v));
  // Sobre todo brillo y poco tono: el tono de una zona no debería teñir a la de al lado.
  return c.map((v, i) => { const k = i - i % 3, m = (c[k] + c[k + 1] + c[k + 2]) / 3; return lim(m + (v - m) * .3); });
}

// Deja lista window.proyectar(t), que reemplaza el cuadro recién dibujado por el proyectado.
// Con sola=true usa una única foto por cuadro (t 0 o 1) y completa lo tapado con el mismo plano, visto al lado.
// viaje: { vistas: [{ corte }, { corte }], espejo: [bool, bool], plegar: [bool, bool] }. corte = piso cortado con que se tomó esa foto;
// espejo usa la foto dada vuelta (unidades 03); plegar aplica la foto del piso 3 a los pisos con la misma planta. Requiere prepararCorte.
export async function prepararProyeccion(p, a, b, ini, fin, sola = false, viaje = null) {
  const real = (n) => `assets/realismo/${n}-16x9.png`, base = (n) => `assets/base/${n}-16x9.png`;
  const url = async (n) => `data:image/png;base64,${(await readFile(real(n))).toString('base64')}`;
  await p.evaluate(async ({ imgs, poses, cocientes, RW, RH, sola, viaje }) => {
    const { THREE, esc, cam, ren, cuad, cv, M } = PRUEBA, W = cv.width, H = cv.height;
    const mat = (map) => new THREE.ShaderMaterial({
      side: THREE.DoubleSide, toneMapped: false, uniforms: { map: { value: map }, ojo: { value: new THREE.Vector3() }, techo: window.TECHO ?? { value: 1e9 } }, defines: map ? { CALADO: 1 } : {},
      vertexShader: `varying vec3 w;varying vec2 u;void main(){vec4 q=vec4(position,1.);
        #ifdef USE_INSTANCING
        q=instanceMatrix*q;
        #endif
        q=modelMatrix*q;w=q.xyz;u=uv;gl_Position=projectionMatrix*viewMatrix*q;}`,
      fragmentShader: `varying vec3 w;varying vec2 u;uniform vec3 ojo;uniform float techo;uniform sampler2D map;void main(){
        bool pie=abs(w.x)<11.4&&w.z>-6.4&&w.z<8.;if(pie&&w.y>techo)discard;
        #ifdef CALADO
        if(texture2D(map,u).a<.45)discard;
        #endif
        gl_FragColor=vec4(w,distance(w,ojo));
        #if !defined(CALADO) && !defined(SIN_TAPA)
        if(techo<1e8&&pie&&!gl_FrontFacing&&w.y>techo-3.3)gl_FragColor.w=-2.; // interior de un muro cortado: se pinta macizo
        #endif
        }`,
    });
    const liso = mat(null), hoja = mat(M.hoja.map), tela = mat(null); tela.defines = { SIN_TAPA: 1 };
    const destino = (k) => new THREE.WebGLRenderTarget(W * k, H * k, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    // Posición en el mundo de la primera superficie opaca que ve la cámara. El vidrio no cuenta: se ve lo de atrás.
    const posiciones = (c, rt) => {
      const previo = [], fondo = ren.getClearColor(new THREE.Color()), alfa = ren.getClearAlpha();
      esc.traverse((o) => {
        if (!o.isMesh) return;
        previo.push([o, o.material, o.visible]);
        if (o.material === M.vidrio || o.material === M.baranda || o.material.isShaderMaterial) o.visible = false;
        else o.material = o.material === M.hoja ? hoja : o.material === M.cortina ? tela : liso;
      });
      for (const m of [liso, hoja, tela]) m.uniforms.ojo.value.copy(c.position);
      ren.setClearColor(0, 0); ren.setRenderTarget(rt); ren.clear(); ren.render(esc, c); ren.setRenderTarget(null);
      for (const [o, m, v] of previo) { o.material = m; o.visible = v; }
      ren.setClearColor(fondo, alfa);
    };
    const vistas = await Promise.all(poses.map(async (q, i) => {
      const c = cam.clone(); c.clearViewOffset(); c.near = .05; c.fov = q.fov; c.position.fromArray(q.p); c.quaternion.fromArray(q.q); c.updateProjectionMatrix(); c.updateMatrixWorld(true);
      const rt = destino(1); if (viaje) window.geometria(viaje.vistas[i].corte ? 'corte' : 'todo', viaje.vistas[i].corte); posiciones(c, rt);
      const t = await new THREE.TextureLoader().loadAsync(imgs[i]); t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace;
      // Color medio del cielo según la altura, para completar el que quedó fuera de la foto.
      const lienzo = document.createElement('canvas'); lienzo.width = W; lienzo.height = H; const lx = lienzo.getContext('2d'); lx.drawImage(t.image, 0, 0, W, H);
      const pix = lx.getImageData(0, 0, W, H).data, pos = new Float32Array(W * H * 4), N = 64, suma = Array.from({ length: N }, () => [0, 0, 0, 0]);
      ren.readRenderTargetPixels(rt, 0, 0, W, H, pos);
      for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) {
        if (pos[(y * W + x) * 4 + 3] > 0) continue;
        const d = new THREE.Vector3((x + .5) / W * 2 - 1, (y + .5) / H * 2 - 1, 1).unproject(c).sub(c.position).normalize(), k = Math.min(N - 1, Math.max(0, Math.floor(d.y * N))), q = ((H - 1 - y) * W + x) * 4;
        for (let e = 0; e < 3; e++) suma[k][e] += pix[q + e] / 255; suma[k][3]++;
      }
      const hay = suma.map((v, k) => v[3] > 40 ? k : -1).filter((k) => k >= 0), cielo = new Float32Array(N * 4);
      if (hay.length > 2) for (let k = 0; k < N; k++) { const q = hay.reduce((m, h) => Math.abs(h - k) < Math.abs(m - k) ? h : m), v = suma[q]; cielo.set([v[0] / v[3], v[1] / v[3], v[2] / v[3], 1], k * 4); }
      const flot = (d, w, h) => { const x = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType); x.minFilter = x.magFilter = THREE.LinearFilter; x.needsUpdate = true; return x; };
      const co = new Float32Array(RW * RH * 4);
      for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) for (let e = 0; e < 3; e++) co[((RH - 1 - y) * RW + x) * 4 + e] = cocientes[i][(y * RW + x) * 3 + e];
      return { hayCielo: hay.length > 2, cielo: flot(cielo, N, 1), co: flot(co, RW, RH), vp: new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), ojo: c.position.clone(), pos: rt.texture, img: t };
    }));
    const copia = document.createElement('canvas'); copia.width = W; copia.height = H; const cx = copia.getContext('2d');
    const cuadro = new THREE.CanvasTexture(copia); cuadro.colorSpace = THREE.NoColorSpace;
    const act = destino(2), [A, B] = vistas;
    const pisosY = viaje ? PRUEBA.N.filter((n) => typeof n.id === 'number' && n.id > 0).map((n) => n.y) : [0, 1, 2, 3, 4, 5, 6];
    const u = { pisosY: { value: pisosY }, viaje: { value: !!viaje }, espejo: { value: new THREE.Vector2(...(viaje?.espejo ?? [0, 0]).map(Number)) }, cortada: { value: new THREE.Vector2(...(viaje?.vistas.map((v) => +!!v.corte) ?? [0, 0])) }, plegar: { value: new THREE.Vector2(...(viaje?.plegar ?? [0, 0]).map(Number)) }, t: { value: 0 }, sola: { value: sola }, act: { value: act.texture }, cuadro: { value: cuadro }, ojo: { value: new THREE.Vector3() }, inv: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2(1 / W, 1 / H) }, azul: { value: A.hayCielo || B.hayCielo }, cA: { value: A.co }, cB: { value: B.co }, sA: { value: (A.hayCielo ? A : B).cielo }, sB: { value: (B.hayCielo ? B : A).cielo },
      vA: { value: A.vp }, vB: { value: B.vp }, oA: { value: A.ojo }, oB: { value: B.ojo }, pA: { value: A.pos }, pB: { value: B.pos }, iA: { value: A.img }, iB: { value: B.img } };
    const mezcla = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false, uniforms: u, vertexShader: 'varying vec2 c;void main(){c=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 c;uniform float t;uniform bool azul,sola,viaje;uniform float pisosY[7];uniform vec2 espejo,plegar,cortada;
        // Lleva un punto del edificio al lugar equivalente de la foto: mismo ambiente del piso 3, o la unidad en espejo.
        vec3 foto(vec3 P,float esp,float ple,float cor){vec3 q=P;bool pie=viaje&&abs(P.x)<11.4&&P.z>-6.4&&P.z<8.;if(ple>.5&&pie&&P.z>.2&&P.y>pisosY[6]-.1)return vec3(0.,1e4,0.); // el piso 7 solo comparte los dormitorios
          if(ple>.5&&pie)for(int i=0;i<7;i++){float a=pisosY[i]-.25,b=i<6?pisosY[i+1]-.25:a+3.;if(P.y>=a&&P.y<b)q.y=P.y-pisosY[i]+pisosY[2];}if(cor>.5&&pie&&q.y>pisosY[2]+1.24)return vec3(0.,1e4,0.); // esa foto no vio nada por encima del corte
          if(esp>.5)q.x=-q.x;return q;}uniform vec2 px;uniform vec3 ojo,oA,oB;uniform mat4 vA,vB,inv;uniform sampler2D act,cuadro,pA,pB,iA,iB,cA,cB,sA,sB;
        vec3 coc(vec3 P,mat4 v,sampler2D m){vec4 q=v*vec4(P,1.);q.w=max(q.w,.05);return texture2D(m,clamp(q.xy/q.w*.5+.5,.01,.99)).rgb;}
        float ve(sampler2D p,vec2 q,float d,bool cielo){float z=texture2D(p,q).w;if(cielo)return z<=0.?1.:0.;return z<=0.?0.:1.-smoothstep(.008,.025,abs(z-d)/d);}
        // Borde: con una sola foto, solo desconfía si al lado hay algo más cerca. Así no corta barandas ni cables.
        float bo(sampler2D p,vec2 q,float d,bool cielo){if(!sola||cielo)return ve(p,q,d,cielo);float z=texture2D(p,q).w;return z>0.&&z<d*.98?0.:1.;}
        vec4 toma(vec3 P,bool cielo,float lejos,mat4 v,vec3 oj,sampler2D p,sampler2D im,float peso){
          vec4 q=v*vec4(P,1.);if(q.w<=0.)return vec4(0.);vec2 s=q.xy/q.w*.5+.5;if(any(lessThan(s,vec2(0.)))||any(greaterThan(s,vec2(1.))))return vec4(0.);
          float d=distance(P,oj),w=ve(p,s,d,cielo);if(w<=0.)return vec4(0.);
          vec2 e=px*(sola?3.:1.5);float b=min(min(bo(p,s+vec2(e.x,0.),d,cielo),bo(p,s-vec2(e.x,0.),d,cielo)),min(bo(p,s+vec2(0.,e.y),d,cielo),bo(p,s-vec2(0.,e.y),d,cielo)));
          vec2 m=min(s,1.-s);w*=mix(.06,1.,b)*mix(sola?1.:cielo?0.:.02,1.,smoothstep(0.,cielo?.3:.07,min(m.x,m.y)));
          if(!cielo){float n=min(1.,lejos/d);w*=n*n;} // de cerca, pesa menos la que la vio de lejos
          return vec4(textureGrad(im,s,dFdx(c)*.7,dFdy(c)*.7).rgb,1.)*w*peso;}
        // El mismo plano visto cerca de lo tapado: busca en anillos la primera muestra a la misma distancia.
        bool plano(vec4 z,vec3 P,float d,float tol,bool cielo){return cielo?z.w<=0.:z.w>0.&&abs(z.w-d)/d<tol&&distance(z.xyz,P)<d*.2;}
        vec4 vecino(vec3 P,bool cielo,mat4 v,vec3 oj,sampler2D p,sampler2D im){
          vec4 q=v*vec4(P,1.);if(q.w<=0.)return vec4(0.);vec2 s=q.xy/q.w*.5+.5;float d=distance(P,oj);
          for(int r=1;r<=14;r++){vec4 m=vec4(0.);for(int k=0;k<16;k++){float g=float(k)*.3927;vec2 dir=vec2(cos(g),sin(g))*px,o=s+dir*(4.+float(r)*float(r)*.8);float tol=.012+float(r)*.002;
            if(any(lessThan(o,vec2(0.)))||any(greaterThan(o,vec2(1.))))continue;
            if(plano(texture2D(p,o),P,d,tol,cielo)&&plano(texture2D(p,o+dir*5.),P,d,tol,cielo)&&plano(texture2D(p,o-dir*4.),P,d,tol,cielo))m+=vec4(textureGrad(im,o,vec2(0.),vec2(0.)).rgb,1.);}
            if(m.a>2.)return vec4(m.rgb/m.a,1.);}
          return vec4(0.);}
        void main(){vec4 suma=vec4(0.);vec3 res=vec3(0.);vec3 mod=texture2D(cuadro,c).rgb;
          for(int i=0;i<4;i++){vec2 s=c+(vec2(i%2,i/2)-.5)*.5*px;vec4 P=texture2D(act,s);if(P.w<-1.){res+=vec3(.075,.078,.08);continue;}bool cielo=P.w<=0.;
            if(cielo){vec4 r=inv*vec4(s*2.-1.,1.,1.);P.xyz=ojo+normalize(r.xyz/r.w-ojo)*1e5;}
            vec3 PA=foto(P.xyz,espejo.x,plegar.x,cortada.x),PB=foto(P.xyz,espejo.y,plegar.y,cortada.y);
            vec4 a=toma(PA,cielo,P.w,vA,oA,pA,iA,pow(1.-t,1.5))+toma(PB,cielo,P.w,vB,oB,pB,iB,pow(t,1.5));
            vec3 f;float k=.015; // relleno para lo que ninguna foto vio
            if(cielo&&azul){vec2 e=vec2(max(normalize(P.xyz-ojo).y,.008),.5);f=mix(texture2D(sA,e).rgb,texture2D(sB,e).rgb,t);k=.12*t*(1.-t);}
            else if(cielo){f=mod;k=.05;}
            else f=clamp(mod*mix(coc(P.xyz,vA,cA),coc(P.xyz,vB,cB),t),0.,1.);
            if(viaje&&!cielo&&a.a<.02&&abs(P.x)<11.4&&P.z>-6.4&&P.z<8.&&P.y<pisosY[6]-.1){vec4 m=vecino(PA,cielo,vA,oA,pA,iA)*(1.-t)+vecino(PB,cielo,vB,oB,pB,iB)*t;if(m.a>0.){f=m.rgb/m.a;k=.02;}}
            if(sola){k=1e-3;if(a.a<.99&&(cielo||a.a<.5*pow(min(1.,P.w/distance(P.xyz,t<.5?oA:oB)),2.))){vec4 n=t<.5?vecino(P.xyz,cielo,vA,oA,pA,iA):vecino(P.xyz,cielo,vB,oB,pB,iB);if(n.a>0.){f=n.rgb;a=vec4(0.);}}}
            res+=(a.rgb+f*k)/max(a.a+k,1e-9);}
          gl_FragColor=vec4(res/4.,1.);}`,
    });
    window.proyectar = (t) => {
      cx.drawImage(cv, 0, 0); cuadro.needsUpdate = true;
      const c = cam.clone(); c.clearViewOffset(); c.updateProjectionMatrix(); c.updateMatrixWorld(true); posiciones(c, act);
      u.t.value = t; u.ojo.value.copy(c.position); u.inv.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
      cuad(mezcla, null);
    };
  }, { imgs: await Promise.all([url(a), url(b)]), poses: [ini, fin], RW, RH, sola, viaje, cocientes: await Promise.all([cociente(base(a), real(a)), cociente(base(b), real(b))]) });
}
