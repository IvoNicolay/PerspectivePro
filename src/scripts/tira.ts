// Tramos del recorrido en H.264 por partes. Se baja comprimido y se decodifican solo los grupos cercanos al cuadro que se ve.
interface Indice { cuadros: number; grupo: number; parte: number; largos: number[] }
const CODEC = 'avc1.64002a', GRUPOS_VIVOS = 4;

export const hayTiras = async () => {
  try { return 'VideoDecoder' in window && !!(await VideoDecoder.isConfigSupported({ codec: CODEC })).supported; } catch { return false; }
};

export class Tira {
  private indice?: Indice;
  private partes = new Map<number, Uint8Array>();
  private mapas = new Map<number, ImageBitmap>();
  private uso: number[] = []; // grupos decodificados, el más reciente al final
  private deco?: VideoDecoder;
  private ocupada = false;
  private quiere: number[] = [];
  private hechos: Promise<void>[] = [];
  constructor(private base: string, public readonly cuadros: number, private alLlegar: () => void) {}

  get cantidadPartes() { return Math.ceil(this.cuadros / 24); }
  parteDe(i: number) { return Math.floor(i / 24); }
  tieneParte(n: number) { return this.partes.has(n); }
  async bajar(n: number) {
    this.indice ??= await fetch(`${this.base}/indice.json`).then((r) => r.json());
    const r = await fetch(`${this.base}/${n}.h264`); if (!r.ok) throw new Error(String(r.status));
    this.partes.set(n, new Uint8Array(await r.arrayBuffer())); this.alLlegar();
  }
  /** El cuadro pedido o, si todavía no está, el decodificado más cercano. */
  cerca(i: number): [number, ImageBitmap] | undefined {
    let mejor = -1; for (const k of this.mapas.keys()) if (mejor < 0 || Math.abs(k - i) < Math.abs(mejor - i)) mejor = k;
    return mejor < 0 ? undefined : [mejor, this.mapas.get(mejor)!];
  }
  preparar(i: number, sentido: number) {
    if (!this.indice) return;
    const g = Math.floor(i / this.indice.grupo), s = sentido < 0 ? -1 : 1, ultimo = Math.ceil(this.cuadros / this.indice.grupo) - 1;
    this.quiere = [g, g + s, g - s, g + 2 * s].filter((x, k, l) => x >= 0 && x <= ultimo && l.indexOf(x) === k);
    void this.seguir();
  }
  soltar() { this.quiere = []; this.uso = []; this.mapas.forEach((m) => m.close()); this.mapas.clear(); }

  private async seguir() {
    if (this.ocupada) return;
    this.ocupada = true;
    try {
      for (let g; (g = this.quiere.find((x) => !this.uso.includes(x) && this.partes.has(this.parteDe(x * this.indice!.grupo)))) !== undefined;) await this.decodificar(g);
    } catch { this.deco = undefined; } finally { this.ocupada = false; }
  }
  private async decodificar(g: number) {
    const { grupo, parte, largos } = this.indice!, ini = g * grupo, fin = Math.min(ini + grupo, this.cuadros), n = this.parteDe(ini), datos = this.partes.get(n)!, hechos: Promise<void>[] = [];
    this.hechos = hechos;
    if (this.deco?.state !== 'configured') {
      this.deco = new VideoDecoder({
        output: (f) => { const i = Math.round(f.timestamp / 1000); this.hechos.push(createImageBitmap(f).then((m) => { this.mapas.get(i)?.close(); this.mapas.set(i, m); }).finally(() => f.close())); },
        error: () => {}, // queda cerrado y el próximo grupo abre otro
      });
      this.deco.configure({ codec: CODEC, optimizeForLatency: true });
    }
    const deco = this.deco;
    let o = 0; for (let i = n * parte; i < ini; i++) o += largos[i];
    for (let i = ini; i < fin; i++) { deco.decode(new EncodedVideoChunk({ type: i === ini ? 'key' : 'delta', timestamp: i * 1000, data: datos.subarray(o, o + largos[i]) })); o += largos[i]; }
    await deco.flush(); await Promise.all(hechos);
    this.uso.push(g);
    // Libera los grupos que ya no hacen falta.
    for (const v of [...this.uso]) { if (this.uso.length <= GRUPOS_VIVOS) break; if (this.quiere.includes(v)) continue; this.uso.splice(this.uso.indexOf(v), 1); for (let i = v * grupo; i < (v + 1) * grupo; i++) { this.mapas.get(i)?.close(); this.mapas.delete(i); } }
    if (!this.quiere.length) this.soltar();
    this.alLlegar();
  }
}

/** Baja partes de a pocas, en el orden pedido. Una lista nueva reemplaza a la anterior. */
export class Descargas {
  private cola: [Tira, number][] = [];
  private enCurso = new Set<string>();
  private ids = new Map<Tira, number>();
  pedir(lista: [Tira, number][]) { this.cola = lista; this.seguir(); }
  private seguir() {
    while (this.enCurso.size < 3 && this.cola.length) {
      const [t, n] = this.cola.shift()!; if (!this.ids.has(t)) this.ids.set(t, this.ids.size);
      const id = `${this.ids.get(t)}/${n}`; if (t.tieneParte(n) || this.enCurso.has(id)) continue;
      this.enCurso.add(id); t.bajar(n).catch(() => {}).finally(() => { this.enCurso.delete(id); this.seguir(); });
    }
  }
}
