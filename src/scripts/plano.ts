// Plano del piso 3: la zona del dibujo, el botón y la ficha muestran siempre la misma unidad.
const caja = document.querySelector<HTMLElement>('[data-fichas]');
if (caja) {
  const zonas = document.querySelectorAll<SVGPolygonElement>('[data-zona]');
  const botones = caja.querySelectorAll<HTMLButtonElement>('[data-unidad]');
  const fichas = caja.querySelectorAll<HTMLElement>('[data-ficha]');
  const elegir = (id: string) => {
    zonas.forEach((z) => z.toggleAttribute('data-elegida', z.dataset.zona === id));
    fichas.forEach((f) => f.toggleAttribute('data-elegida', f.dataset.ficha === id));
    botones.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.unidad === id)));
  };
  zonas.forEach((z) => {
    z.addEventListener('pointerenter', () => elegir(z.dataset.zona!));
    z.addEventListener('click', () => elegir(z.dataset.zona!));
  });
  botones.forEach((b) => b.addEventListener('click', () => elegir(b.dataset.unidad!)));
  caja.classList.add('lista');
  elegir('301');
}
export {};
