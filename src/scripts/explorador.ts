// Explorador de espacios. En /modelo es la página entera; en el inicio, una capa que se abre sobre el recorrido.
// Siempre queda una foto fija. Entre una y otra, la cámara viaja en video por el mismo edificio.
import zonas from '../data/zonas.json';

type Espacio = 'terraza' | 'living' | 'cocina';
type Escena = 'edificio' | 'planta' | Espacio;
interface Estado { escena: Escena; piso?: number; unidad?: string }

const quieto = matchMedia('(prefers-reduced-motion: reduce)');
const espera = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const ESPACIOS: Espacio[] = ['terraza', 'living', 'cocina'];

/* ---- Videos: se bajan enteros antes de arrancar, para que no se corten a mitad de camino ---- */
const bajados = new Map<string, Promise<string>>();
const bajar = (id: string) => {
  if (!bajados.has(id)) bajados.set(id, fetch(`/espacios/${id}.mp4`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }).then((b) => URL.createObjectURL(b)));
  const p = bajados.get(id)!; p.catch(() => bajados.delete(id)); return p;
};

/** Pasos de una escena a otra. El living es el centro: desde ahí se va a la terraza, a la cocina o al corte. */
function camino(de: Estado, a: Estado): string[] | null {
  const linea: Escena[] = ['edificio', 'planta', 'living'], col = (a.unidad ?? de.unidad)?.endsWith('03') ? '03' : '01';
  if (de.piso && a.piso && de.piso !== a.piso) return null;
  const hasta = (e: Escena) => (e === 'terraza' || e === 'cocina' ? 2 : linea.indexOf(e)), piso = a.piso ?? de.piso, pasos: string[] = [];
  if (de.escena === 'terraza') pasos.push('02-03'); else if (de.escena === 'cocina') pasos.push('04-03');
  for (let i = hasta(de.escena); i !== hasta(a.escena); i += Math.sign(hasta(a.escena) - i)) {
    const baja = hasta(a.escena) > i, tramo = Math.min(i, baja ? i : i - 1); pasos.push((tramo === 0 ? `piso-${piso}` : `living-${col}`) + (baja ? '' : '-vuelta'));
  }
  if (a.escena === 'terraza') pasos.push('03-02'); else if (a.escena === 'cocina') pasos.push('03-04');
  return pasos;
}

function crear(raiz: HTMLElement) {
  const capaInicio = raiz.dataset.explorador === 'capa';
  const uno = <T extends Element = HTMLElement>(s: string) => raiz.querySelector<T>(s)!;
  const todos = <T extends Element = HTMLElement>(s: string) => [...raiz.querySelectorAll<T>(s)];
  const caja = uno('[data-escena]'), videos = todos<HTMLVideoElement>('[data-pelicula]'), cartel = uno('[data-cartel]'), verVideo = uno<HTMLButtonElement>('[data-ver-video]');
  const irEdificio = uno('[data-ir-edificio]'), irPiso = uno('[data-ir-piso]'), aviso = uno('[data-aviso]');
  const clave = (e: Estado) => (e.escena === 'planta' ? `planta-${e.piso}` : e.escena);
  const capa = (e: Estado) => raiz.querySelector<HTMLElement>(`[data-capa="${clave(e)}"]`); // en el inicio, el edificio no tiene foto propia
  const enEspejo = (e: Estado) => !!e.unidad?.endsWith('03');
  let actual: Estado = { escena: 'edificio' }, turno = 0;

  /* ---- Imágenes y video ---- */
  // Cada cambio nuevo toma un turno: lo que haya quedado a medias se abandona.
  async function mostrar(e: Estado, mio: number, fundido = true) {
    const f = capa(e);
    if (f) { const img = f.querySelector('img')!; f.hidden = false; img.loading = 'eager'; await img.decode().catch(() => {}); }
    if (mio !== turno) return;
    if (f && !fundido) f.style.transition = 'none';
    if (f) void f.offsetWidth;
    caja.toggleAttribute('data-espejo', enEspejo(e));
    todos('[data-capa]').forEach((x) => x.toggleAttribute('data-activa', x === f));
    if (fundido && !quieto.matches) await espera(320);
    if (f) f.style.transition = '';
    if (mio === turno) todos('[data-capa]').forEach((x) => { if (x !== f) x.hidden = true; });
  }
  function apagarVideo() { videos.forEach((v) => { v.removeAttribute('data-viva'); v.pause(); }); verVideo.setAttribute('aria-pressed', 'false'); verVideo.textContent = 'Ver video'; }
  /** Deja un video listo en su primer cuadro. */
  async function cargar(v: HTMLVideoElement, id: string, vuelta: boolean) {
    const url = await bajar(id);
    v.loop = false; v.toggleAttribute('data-dado-vuelta', vuelta);
    await new Promise<void>((ok, mal) => { v.oncanplay = () => ok(); v.onerror = () => mal(new Error(id)); v.src = url; v.preload = 'auto'; v.load(); });
  }
  const arrancar = async (v: HTMLVideoElement, ritmo = 1) => {
    v.playbackRate = ritmo; await v.play();
    if ('requestVideoFrameCallback' in v) await Promise.race([new Promise((r) => v.requestVideoFrameCallback(r)), espera(200)]);
    v.style.zIndex = '3'; videos.forEach((x) => { if (x !== v) x.style.zIndex = '2'; });
    v.setAttribute('data-viva', '');
  };
  const termina = (v: HTMLVideoElement, mio: number) => new Promise<void>((r) => {
    const mirar = () => (v.ended || mio !== turno || v.error ? r() : void requestAnimationFrame(mirar)); mirar();
  });

  async function pasar(de: Estado, a: Estado, mio: number) {
    const pasos = quieto.matches ? null : camino(de, a);
    if (pasos?.length) {
      const ritmo = [1, 1, 1.35, 1.6][Math.min(pasos.length, 3)], volteado = (id: string) => /^0\d-0\d$/.test(id) && enEspejo({ ...a, unidad: a.unidad ?? de.unidad });
      pasos.forEach((id) => void bajar(id).catch(() => {}));
      const demora = setTimeout(() => { if (mio === turno) { cartel.textContent = 'Cargando'; cartel.style.left = '50%'; cartel.style.top = '50%'; cartel.hidden = false; } }, 400);
      let n = 0;
      try {
        let lista = Promise.race([cargar(videos[0], pasos[0], volteado(pasos[0])), espera(8000).then(() => { throw new Error('tarda'); })]);
        for (; n < pasos.length; n++) {
          const v = videos[n % 2], otro = videos[(n + 1) % 2];
          await lista; clearTimeout(demora);
          if (mio !== turno) return;
          cartel.hidden = true;
          await arrancar(v, ritmo);
          if (mio !== turno) return;
          if (n) otro.removeAttribute('data-viva');
          if (pasos[n + 1]) { await espera(60); lista = cargar(otro, pasos[n + 1], volteado(pasos[n + 1])); lista.catch(() => {}); }
          else { await espera(300); if (mio === turno) await mostrar(a, mio, false); } // la foto espera debajo del video
          await termina(v, mio);
          if (mio !== turno) return;
        }
        apagarVideo(); return;
      } catch { clearTimeout(demora); if (mio !== turno) return; cartel.hidden = true; }
      apagarVideo();
    }
    await mostrar(a, mio);
  }

  /* ---- Estado ---- */
  const panelUnidad = (id: string) => raiz.querySelector<HTMLElement>(`[data-panel="unidad-${CSS.escape(id)}"]`);
  const deUnidad = (id: string, pedido?: string | null): Estado => {
    const p = panelUnidad(id)!, fotos = 'fotos' in p.dataset;
    return { unidad: id, piso: Number(p.dataset.pisoUnidad), escena: !fotos || pedido === 'planta' ? 'planta' : ESPACIOS.find((x) => x === pedido) ?? 'living' };
  };
  const direccion = (e: Estado) => {
    const q = new URLSearchParams();
    if (e.unidad) { q.set('unidad', e.unidad); if (e.escena !== 'living') q.set('espacio', e.escena); } else if (e.piso) q.set('piso', String(e.piso));
    return location.pathname + (q.size ? `?${q}` : '');
  };
  function leer(): Estado {
    const q = new URLSearchParams(location.search), u = q.get('unidad'), piso = Number(q.get('piso'));
    if (u && panelUnidad(u)) return deUnidad(u, q.get('espacio'));
    return raiz.querySelector(`[data-panel="piso-${piso}"]`) ? { piso, escena: 'planta' } : { escena: 'edificio' };
  }

  function pintarPanel(e: Estado, foco: boolean) {
    const nombre = e.unidad ? `unidad-${e.unidad}` : e.piso ? `piso-${e.piso}` : 'edificio', panel = raiz.querySelector<HTMLElement>(`[data-panel="${nombre}"]`), f = capa(e);
    if (!panel || !f) return; // en el inicio, al volver al edificio la capa se cierra
    const cambia = panel.hidden;
    todos('[data-panel]').forEach((p) => { p.hidden = p !== panel; });
    irPiso.hidden = !e.piso; irPiso.textContent = `Piso ${e.piso}`;
    irEdificio.toggleAttribute('aria-current', !e.piso); irPiso.toggleAttribute('aria-current', !!e.piso && !e.unidad);
    todos('[data-boton-espacio]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.botonEspacio === e.escena)));
    const rotulo = f.dataset.rotulo!;
    uno('[data-rotulo-vista]').textContent = rotulo; aviso.textContent = `${panel.querySelector('h2')!.textContent}. ${rotulo}`;
    marcarPiso(); marcarUnidad(e.unidad);
    verVideo.hidden = !f.dataset.video;
    if (foco && cambia) panel.querySelector<HTMLElement>('h2')!.focus({ preventScroll: true });
  }
  async function ir(e: Estado, { guardar = true, animar = true } = {}) {
    const de = actual, mio = ++turno;
    actual = e;
    if (guardar && !capaInicio) history.pushState(null, '', direccion(e));
    apagarVideo(); caja.setAttribute('data-ocupada', '');
    pintarPanel(e, guardar);
    if (animar && clave(de) !== clave(e)) await pasar(de, e, mio); else await mostrar(e, mio, false);
    if (mio !== turno) return false;
    caja.removeAttribute('data-ocupada');
    // Lo más probable después de un corte es entrar a una unidad.
    if (e.escena === 'planta' && e.piso! < 7 && !quieto.matches) for (const id of ['living-01', 'living-03']) void bajar(id).catch(() => {});
    return true;
  }

  /* ---- Resaltado ---- */
  const zonaPiso = (n?: number) => (zonas.escritorio.pisos as Record<string, number[][]>)[String(n)];
  function marcarPiso(n?: number) {
    todos<SVGPolygonElement>('[data-piso]').forEach((z) => z.toggleAttribute('data-marcado', Number(z.dataset.piso) === n));
    todos('[data-boton-piso]').forEach((b) => b.toggleAttribute('data-marcado', Number(b.dataset.botonPiso) === n));
    cartel.hidden = !n;
    if (!n) return;
    if (!quieto.matches) void bajar(`piso-${n}`).catch(() => {});
    const p = zonaPiso(n), { ancho, alto } = zonas.escritorio;
    cartel.textContent = `Piso ${n}: ${uno(`[data-boton-piso="${n}"]`).dataset.resumen}`;
    cartel.style.left = `${p[2][0] / ancho * 100}%`; cartel.style.top = `${(p[2][1] + p[3][1]) / 2 / alto * 100}%`;
  }
  function marcarUnidad(id?: string) {
    todos<SVGPolygonElement>('[data-zona]').forEach((z) => z.toggleAttribute('data-elegida', z.dataset.zona === id));
    todos('[data-boton-unidad]').forEach((b) => b.toggleAttribute('data-marcado', b.dataset.botonUnidad === id));
  }
  function resaltar(els: Element[], al: (e: HTMLElement) => void, salir: () => void) {
    els.forEach((x) => { const el = x as HTMLElement; for (const ev of ['pointerenter', 'focus']) el.addEventListener(ev, () => { if (!caja.hasAttribute('data-ocupada')) al(el); }); for (const ev of ['pointerleave', 'blur']) el.addEventListener(ev, () => { if (!caja.hasAttribute('data-ocupada')) salir(); }); });
  }
  resaltar(todos('[data-piso]'), (z) => marcarPiso(Number(z.dataset.piso)), () => marcarPiso());
  resaltar(todos('[data-boton-piso]'), (b) => marcarPiso(Number(b.dataset.botonPiso)), () => marcarPiso());
  resaltar(todos('[data-zona]'), (z) => marcarUnidad(z.dataset.zona), () => marcarUnidad(actual.unidad));
  resaltar(todos('[data-boton-unidad]'), (b) => marcarUnidad(b.dataset.botonUnidad), () => marcarUnidad(actual.unidad));

  /* ---- Controles ---- */
  const abrirPiso = (n: number) => ir({ piso: n, escena: 'planta' });
  const abrirUnidad = (id: string) => ir(deUnidad(id)); // con fotos, directo al living
  todos('[data-piso]').forEach((z) => z.addEventListener('click', () => abrirPiso(Number(z.dataset.piso))));
  todos('[data-boton-piso]').forEach((b) => b.addEventListener('click', () => abrirPiso(Number(b.dataset.botonPiso))));
  todos('[data-zona]').forEach((z) => z.addEventListener('click', () => abrirUnidad(z.dataset.zona!)));
  todos('[data-boton-unidad]').forEach((b) => b.addEventListener('click', () => abrirUnidad(b.dataset.botonUnidad!)));
  todos('[data-boton-espacio]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.botonEspacio !== actual.escena) void ir({ ...actual, escena: b.dataset.botonEspacio as Escena }); }));
  irPiso.addEventListener('click', () => { if (actual.piso) void abrirPiso(actual.piso); });
  verVideo.addEventListener('click', async () => {
    const mio = ++turno, id = capa(actual)?.dataset.video;
    if (verVideo.getAttribute('aria-pressed') === 'true') { apagarVideo(); caja.removeAttribute('data-ocupada'); return; }
    await mostrar(actual, mio, false); // si había una transición en curso, queda la foto debajo
    if (mio !== turno) return;
    caja.setAttribute('data-ocupada', ''); cartel.hidden = true; apagarVideo();
    verVideo.setAttribute('aria-pressed', 'true'); verVideo.textContent = 'Volver a la foto';
    try { await cargar(videos[0], `video-${id}`, enEspejo(actual)); if (mio === turno) { videos[0].loop = true; await arrancar(videos[0]); } } catch { if (mio === turno) { apagarVideo(); caja.removeAttribute('data-ocupada'); aviso.textContent = 'No se pudo cargar el video.'; } }
  });

  return { raiz, ir, leer, deUnidad, irEdificio, fijar: (e: Estado) => { actual = e; }, parar: () => { turno++; apagarVideo(); todos('[data-capa]').forEach((x) => { x.hidden = true; x.removeAttribute('data-activa'); }); caja.removeAttribute('data-ocupada'); } };
}

/* ---- /modelo ---- */
const pagina = document.querySelector<HTMLElement>('[data-explorador="pagina"]');
if (pagina) {
  const x = crear(pagina), fin = x.leer(), entra = new URLSearchParams(location.search).has('entrar') && !quieto.matches;
  x.irEdificio.addEventListener('click', () => x.ir({ escena: 'edificio' }));
  addEventListener('popstate', () => x.ir(x.leer(), { guardar: false }));
  if (entra) { // viene del inicio: hace el viaje en vez de aparecer en destino
    history.replaceState(null, '', location.href.replace(/[?&]entrar=1/, ''));
    void x.ir(fin.unidad && fin.escena !== 'planta' ? { escena: 'planta', piso: fin.piso } : { escena: 'edificio' }, { guardar: false, animar: false }).then((si) => si && x.ir(fin, { guardar: false }));
  } else void x.ir(fin, { guardar: false, animar: false });
}

/* ---- Inicio ---- */
const seccion = document.querySelector<HTMLElement>('#recorrido.activo'), capaInicio = seccion?.querySelector<HTMLElement>('[data-explorador="capa"]');
if (seccion && capaInicio) {
  const x = crear(capaInicio), ancha = matchMedia('(min-width: 1024px) and (min-height: 600px) and (min-aspect-ratio: 5/4)');
  const resto = () => [...seccion.querySelectorAll<HTMLElement>('.escena > ol, .escena > .marcas, .saltar'), ...document.querySelectorAll<HTMLElement>('main > :not(#recorrido), footer')];
  let origen: HTMLElement | null = null;
  const abierta = () => !capaInicio.hidden;
  function abrir(desde: Estado, hasta: Estado) {
    origen = document.activeElement as HTMLElement; x.fijar(desde);
    capaInicio!.hidden = false; seccion!.toggleAttribute('data-explorando', true); document.documentElement.classList.add('sin-scroll');
    resto().forEach((e) => { e.inert = true; });
    history.pushState({ capa: true }, '');
    void x.ir(hasta);
  }
  function cerrar(atras = true) {
    if (!abierta()) return;
    x.parar(); capaInicio!.hidden = true; seccion!.toggleAttribute('data-explorando', false); document.documentElement.classList.remove('sin-scroll');
    resto().forEach((e) => { e.inert = false; });
    if (atras && history.state?.capa) history.back();
    origen?.focus({ preventScroll: true });
  }
  async function alEdificio() {
    seccion!.dispatchEvent(new CustomEvent('ir-parada', { detail: 0 })); // queda la fachada debajo, esperando
    if (await x.ir({ escena: 'edificio' })) { cerrar(false); history.replaceState(null, ''); } // sin volver atrás: el navegador restauraría el scroll viejo
  }
  const pedir = (e: Event, hacer: () => void) => { const m = e as MouseEvent; if (!ancha.matches || m.ctrlKey || m.metaKey || m.shiftKey) return; e.preventDefault(); hacer(); };
  seccion.querySelectorAll<SVGAElement>('[data-abrir-piso]').forEach((a) => {
    const n = Number(a.dataset.abrirPiso);
    a.addEventListener('pointerenter', () => { if (ancha.matches) void bajar(`piso-${n}`).catch(() => {}); });
    a.addEventListener('click', (e) => pedir(e, () => abrir({ escena: 'edificio' }, { escena: 'planta', piso: n })));
  });
  const entrar = (id: string) => abrir({ escena: 'planta', piso: 3 }, x.deUnidad(id));
  seccion.querySelectorAll<HTMLElement>('[data-abrir-unidad]').forEach((a) => {
    a.addEventListener('pointerenter', () => { if (ancha.matches) void bajar(a.dataset.abrirUnidad!.endsWith('03') ? 'living-03' : 'living-01').catch(() => {}); });
    a.addEventListener('click', (e) => pedir(e, () => entrar(a.dataset.abrirUnidad!)));
  });
  // En la última parada, un clic sobre la unidad entra directo; con el dedo solo la elige.
  seccion.querySelectorAll<SVGElement>('#parada-06 [data-zona]').forEach((z) => z.addEventListener('click', (e) => { if (ancha.matches && (e as PointerEvent).pointerType !== 'touch' && x.deUnidad(z.dataset.zona!).escena === 'living') entrar(z.dataset.zona!); }));
  x.irEdificio.addEventListener('click', alEdificio);
  capaInicio.querySelector('[data-cerrar]')!.addEventListener('click', () => cerrar());
  addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar(); });
  addEventListener('popstate', () => cerrar(false));
  ancha.addEventListener('change', () => { if (!ancha.matches) cerrar(); });
  document.addEventListener('click', (e) => { // un enlace a otra sección cierra la capa y sigue
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href*="#"]');
    if (a && abierta()) { e.preventDefault(); const id = new URL(a.href).hash; cerrar(false); history.replaceState(null, ''); document.querySelector(id)?.scrollIntoView(); }
  }, true);
}
