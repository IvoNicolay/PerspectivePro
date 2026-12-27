class ComparadorObra extends HTMLElement {
  connectedCallback() {
    const rango = this.querySelector('input')!;
    const pasos = [...this.querySelectorAll<HTMLButtonElement>('[data-paso]')];
    const nombres = pasos.map((b) => b.textContent!.trim());
    const poner = (v: number) => {
      rango.value = String(v);
      this.style.setProperty('--v', String(v));
      const i = v < 14 ? 0 : v > 86 ? 2 : 1;
      pasos.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
      rango.setAttribute('aria-valuetext', i === 1 ? `Los tres estados, posición ${v} de 100` : `Solo ${nombres[i].toLowerCase()}`);
    };
    rango.addEventListener('input', () => poner(rango.valueAsNumber));
    pasos.forEach((b) => b.addEventListener('click', () => poner(Number(b.dataset.paso))));
    poner(50);
  }
}
customElements.define('comparador-obra', ComparadorObra);
