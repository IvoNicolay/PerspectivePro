class SelectorUnidades extends HTMLElement {
  connectedCallback() {
    const pes = [...this.querySelectorAll<HTMLButtonElement>('[role=tab]')];
    const elegir = (n: number, foco = false) => pes.forEach((b, i) => {
      const si = i === n;
      b.setAttribute('aria-selected', String(si));
      b.tabIndex = si ? 0 : -1;
      document.getElementById(b.getAttribute('aria-controls')!)!.hidden = !si;
      if (si && foco) b.focus();
    });
    pes.forEach((b, i) => {
      b.addEventListener('click', () => elegir(i));
      b.addEventListener('keydown', (e) => {
        const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        elegir((i + d + pes.length) % pes.length, true);
      });
    });
  }
}
customElements.define('selector-unidades', SelectorUnidades);
