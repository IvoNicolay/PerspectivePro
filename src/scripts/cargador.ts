// Baja los cuadros comprimidos y decodifica solo los cercanos al que se está viendo.
const A_LA_VEZ = 6, DECODIFICADOS = 28;

export class Cargador {
  private blobs = new Map<string, Blob>();
  private mapas = new Map<string, ImageBitmap>();
  private enCurso = new Set<string>();
  private decodificando = new Set<string>();
  private cola: string[] = [];
  constructor(private alLlegar: () => void) {}

  // Reemplaza la cola: lo primero de la lista baja primero.
  pedir(urls: string[]) {
    this.cola = urls.filter((u) => !this.blobs.has(u) && !this.enCurso.has(u));
    this.seguir();
  }
  private seguir() {
    while (this.enCurso.size < A_LA_VEZ && this.cola.length) {
      const u = this.cola.shift()!;
      this.enCurso.add(u);
      fetch(u).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
        .then((b) => { this.blobs.set(u, b); this.alLlegar(); })
        .catch(() => {}) // sin ese cuadro se dibuja el más cercano
        .finally(() => { this.enCurso.delete(u); this.seguir(); });
    }
  }
  tiene(u: string) { return this.blobs.has(u); }

  // Mantiene decodificadas estas imágenes, en orden de importancia.
  preparar(urls: string[]) {
    for (const u of urls) {
      const listo = this.mapas.get(u);
      if (listo) { this.mapas.delete(u); this.mapas.set(u, listo); continue; } // la pasa al final: es reciente
      const blob = this.blobs.get(u);
      if (!blob || this.decodificando.has(u) || this.decodificando.size >= 6) continue;
      this.decodificando.add(u);
      createImageBitmap(blob).then((m) => { this.mapas.set(u, m); this.alLlegar(); }).catch(() => {}).finally(() => this.decodificando.delete(u));
    }
    const fijas = new Set(urls);
    for (const [u, m] of this.mapas) {
      if (this.mapas.size <= DECODIFICADOS) break;
      if (!fijas.has(u)) { m.close(); this.mapas.delete(u); }
    }
  }
  mapa(u: string) { return this.mapas.get(u); }
}
