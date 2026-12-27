import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import datos from '../data/tramos.json';
import { Cargador } from './cargador';
import { Descargas, Tira, hayTiras } from './tira';

type Formato = 'escritorio' | 'celular';
const seccion = document.querySelector<HTMLElement>('#recorrido.activo');
if (seccion) void hayTiras().then((si) => iniciar(seccion, si));

/** Arranque y llegada suaves dentro de cada tramo. */
const suave = (k: number) => k + .55 * (k * k * (3 - 2 * k) - k);

function iniciar(sec: HTMLElement, conTiras: boolean) {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  const escena = sec.querySelector<HTMLElement>('.escena')!, lienzo = sec.querySelector('canvas')!, ctx = lienzo.getContext('2d')!;
  const paradas = [...sec.querySelectorAll<HTMLElement>('[data-parada]')];
  const marcas = [...sec.querySelectorAll<HTMLAnchorElement>('[data-ir]')];
  const vertical = matchMedia('(max-aspect-ratio: 3/4)');
  const { tramos } = datos;
  let formato: Formato = vertical.matches ? 'celular' : 'escritorio';
  // p es la posición del scroll; visto la persigue con inercia y es lo que se dibuja.
  let p = 0, visto = 0, sentido = 1, antes = 0, pendiente = 0, tramoPedido = -1, cerca = false, movido = false;

  const parada = (i: number) => `/recorrido/${formato}/paradas/0${i + 1}.webp`;
  const cuadro = (t: number, i: number) => `/recorrido/${formato}/${tramos[t].id}/${String(i).padStart(3, '0')}.webp`;
  const cuantos = (t: number) => { const f: { tipo: string; cuadros?: number; tira?: number } = tramos[t][formato]; if (conTiras && f.tira) return f.tira; return f.tipo === 'secuencia' ? f.cuadros ?? 0 : 0; };
  // Meseta de cada parada: entre el fin de un tramo y el comienzo del siguiente.
  const meseta = (i: number) => [i ? tramos[i - 1].hasta : 0, i < tramos.length ? tramos[i].desde : 1] as const;
  const cargador = new Cargador(() => pedirDibujo());
  const descargas = new Descargas(), tiras = new Map<string, Tira>();
  const tira = (t: number) => {
    const f: { tira?: number } | undefined = tramos[t]?.[formato]; if (!conTiras || !f?.tira) return;
    const base = `/recorrido/${formato}/tiras/${tramos[t].id}`;
    if (!tiras.has(base)) tiras.set(base, new Tira(base, f.tira, () => pedirDibujo()));
    return tiras.get(base)!;
  };

  function pedirDibujo() { pendiente ||= requestAnimationFrame(() => { pendiente = 0; avanzar(); }); }
  // Inercia: cada cuadro de pantalla recorre una parte de lo que falta, sin depender de la frecuencia del monitor.
  function avanzar() {
    const ahora = performance.now(), dt = antes ? Math.min(64, ahora - antes) : 16; antes = ahora;
    const falta = p - visto;
    if (Math.abs(falta) > .3) visto = p; // salto a otra parte de la página
    else if (Math.abs(falta) > .00004) { visto += falta * (1 - Math.exp(-dt / 130)); sentido = Math.sign(falta); pedirDibujo(); } else { visto = p; antes = 0; }
    lienzo.toggleAttribute('data-quieto', visto === p);
    rotular(); dibujar();
  }

  // Orden de bajada de un tramo: primero salteado, después los intermedios. Así responde aunque falten cuadros.
  function orden(t: number) {
    const n = cuantos(t), lista: number[] = [];
    for (const paso of [12, 6, 3, 1]) for (let i = 0; i < n; i += paso) if (!lista.includes(i)) lista.push(i);
    if (n) lista.splice(1, 0, n - 1);
    return [...new Set(lista)].map((i) => cuadro(t, i));
  }
  function cargar(t: number) {
    if (!cerca || t === tramoPedido) return;
    // Hasta el primer movimiento baja solo una muestra del tramo: quien no recorre no gasta datos.
    const T = tira(0);
    if (!movido && p === 0) { cargador.pedir(T ? [parada(0)] : [parada(0), ...orden(0).slice(0, 10)]); if (T) descargas.pedir([[T, 0]]); return; }
    movido = true;
    tramoPedido = t;
    const ps = paradas.map((_, i) => i).sort((a, b) => Math.abs(a - t - .5) - Math.abs(b - t - .5)).map(parada);
    if (conTiras) { // también en las cortinas: los vecinos son tiras
      cargador.pedir(ps);
      const lista = (v: number): [Tira, number][] => { const x = tira(v); if (!x) return []; const l = Array.from({ length: x.cantidadPartes }, (_, n): [Tira, number] => [x, n]); return p > (tramos[v].desde + tramos[v].hasta) / 2 ? l.reverse() : l; };
      return descargas.pedir([t, t + 1, t - 1].filter((v) => tramos[v]).flatMap(lista));
    }
    const vecinos = [t + 1, t - 1].filter((v) => tramos[v]).flatMap(orden);
    cargador.pedir([...ps.slice(0, 2), ...orden(t), ...ps.slice(2), ...vecinos]);
  }

  function pintar(img: ImageBitmap, hasta = 1) {
    const W = lienzo.width, H = lienzo.height, k = Math.max(W / img.width, H / img.height), w = W / k, h = H / k;
    ctx.save();
    if (hasta < 1) { ctx.beginPath(); ctx.rect(0, 0, Math.round(W * hasta), H); ctx.clip(); }
    ctx.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, 0, 0, W, H);
    ctx.restore();
  }

  function dibujar() {
    const t = tramos.findIndex((x) => visto > x.desde && visto < x.hasta);
    if (t < 0) { // detenido en una parada
      const i = paradas.findIndex((_, j) => { const [a, b] = meseta(j); return visto >= a && visto <= b; });
      const u = parada(i), antes = !conTiras && i && cuantos(i - 1) ? [cuadro(i - 1, cuantos(i - 1) - 1)] : [], despues = !conTiras && i < tramos.length && cuantos(i) ? [0, 1, 2, 3].map((c) => cuadro(i, c)) : [];
      cargador.preparar([u, ...antes, ...despues]);
      if (conTiras) { // deja listas las dos puntas: el comienzo del próximo tramo y el final del anterior
        tiras.forEach((x) => { if (x !== tira(i) && x !== tira(i - 1)) x.soltar(); });
        if (i < tramos.length) tira(i)?.preparar(0, 1);
        if (i) tira(i - 1)?.preparar(cuantos(i - 1) - 1, -1);
      }
      const m = [u, ...antes, ...despues.slice(0, 1)].map((x) => cargador.mapa(x)).find(Boolean);
      if (m) pintar(m);
      return;
    }
    const k = (visto - tramos[t].desde) / (tramos[t].hasta - tramos[t].desde), n = cuantos(t);
    if (!n) { // cortina lineal
      const a = parada(t), b = parada(t + 1);
      cargador.preparar([a, b]);
      const A = cargador.mapa(a), B = cargador.mapa(b);
      if (A) pintar(A);
      if (B) { pintar(B, A ? k : 1); if (A) { ctx.fillStyle = '#B5472F'; ctx.fillRect(Math.round(lienzo.width * k) - 1, 0, 3, lienzo.height); } }
      return;
    }
    const i = Math.round(suave(k) * (n - 1)), T = tira(t);
    if (T) {
      tiras.forEach((x) => { if (x !== T) x.soltar(); });
      T.preparar(i, sentido); cargador.preparar([parada(t), parada(t + 1)]);
      const c = T.cerca(i), m = c?.[1] ?? cargador.mapa(parada(k < .5 ? t : t + 1));
      lienzo.dataset.cuadro = `${t}/${c?.[0] ?? '-'}`;
      if (m) pintar(m);
      return;
    }
    const porCercania = Array.from({ length: n }, (_, j) => j).sort((a, b) => Math.abs(a - i) - Math.abs(b - i));
    cargador.preparar(porCercania.filter((j) => cargador.tiene(cuadro(t, j))).slice(0, 13).map((j) => cuadro(t, j)));
    const j = porCercania.find((x) => cargador.mapa(cuadro(t, x)));
    const m = cargador.mapa(j === undefined ? parada(k < .5 ? t : t + 1) : cuadro(t, j));
    lienzo.dataset.cuadro = `${t}/${j ?? '-'}`; // lo lee la prueba automática
    if (m) pintar(m);
  }

  function rotular() {
    let actual = 0;
    paradas.forEach((li, i) => {
      const [a, b] = meseta(i), antes = i ? tramos[i - 1].hasta - tramos[i - 1].desde : 0, luego = i < tramos.length ? tramos[i].hasta - tramos[i].desde : 0;
      if (visto >= a - antes / 2) actual = i;
      li.toggleAttribute('data-texto', visto >= a - antes * .15 && visto <= b + luego * .15);
    });
    paradas.forEach((li, i) => li.toggleAttribute('data-visible', i === actual));
    marcas.forEach((m, i) => i === actual ? m.setAttribute('aria-current', 'step') : m.removeAttribute('aria-current'));
  }

  function medir() {
    const [w, h] = datos.medidas[formato], e = Math.min(devicePixelRatio || 1, 2), W = escena.clientWidth * e, H = escena.clientHeight * e;
const r = Math.min(1, 1 / Math.max(W / w, H / h)); // no agranda más que la imagen original
    lienzo.width = Math.round(W * r); lienzo.height = Math.round(H * r);
    dibujar();
  }

  const disparo = ScrollTrigger.create({
    trigger: sec, start: () => `top ${escena.offsetTop + parseFloat(getComputedStyle(escena).top)}px`, end: 'bottom bottom',
    onUpdate: (s) => mover(s.progress), onRefresh: (s) => mover(s.progress),
  });
  function mover(v: number) {
    p = v;
    const t = tramos.findIndex((x) => p <= x.hasta);
    cargar(t < 0 ? tramos.length - 1 : t);
    pedirDibujo();
  }

  const irA = (i: number, animado = false) => {
    const [a, b] = meseta(i), v = i === 0 ? 0 : i === paradas.length - 1 ? 1 - (1 - a) * .3 : (a + b) / 2;
    scrollTo({ top: disparo.start + v * (disparo.end - disparo.start), behavior: animado ? 'smooth' : 'instant' });
    if (!animado) { p = visto = v; rotular(); pedirDibujo(); }
  };
  marcas.forEach((m, i) => m.addEventListener('click', (e) => { e.preventDefault(); irA(i, true); }));
  sec.addEventListener('ir-parada', (e) => irA((e as CustomEvent<number>).detail)); // lo usa el explorador al volver al edificio
  // Con Tab se llega a los botones de cada parada: la vista acompaña al foco.
  paradas.forEach((li, i) => li.addEventListener('focusin', () => { if (!li.hasAttribute('data-texto')) irA(i); }));

  new ResizeObserver(medir).observe(escena);
  vertical.addEventListener('change', () => { formato = vertical.matches ? 'celular' : 'escritorio'; tramoPedido = -1; medir(); ScrollTrigger.refresh(); });
  // Los cuadros esperan a que la página termine de cargar.
  const empezar = () => new IntersectionObserver((e, o) => { if (e.some((x) => x.isIntersecting)) { o.disconnect(); cerca = true; mover(disparo.progress); } }, { rootMargin: '100%' }).observe(sec);
  if (document.readyState === 'complete') empezar(); else addEventListener('load', empezar, { once: true });
}
