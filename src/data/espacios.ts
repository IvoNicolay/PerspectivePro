import edificio from './edificio.json';
export type Unidad = (typeof edificio.unidades)[number];
export const m2 = (n: number) => n.toLocaleString('es-UY') + ' m²';
export const pisos = [...new Set(edificio.unidades.map((u) => u.piso))].sort((a, b) => b - a).map((n) => {
  const unidades = edificio.unidades.filter((u) => u.piso === n), libres = unidades.filter((u) => u.estado === 'Disponible').length;
  return { n, unidades, libres, resumen: `${libres} de ${unidades.length} disponibles` };
});
/** Pisos 1 a 6: misma planta que la foto del piso 3. El 7 son penthouses y todavía no tiene fotos. */
export const conPlanta = (piso: number) => piso <= 6;
/** Las fotos son de la 301. Valen para las unidades de esa columna y, en espejo, para las terminadas en 03. */
export const notaFotos = (u: Unidad) =>
  u.id === '301' ? '' : !conPlanta(u.piso) || u.id.endsWith('02') ? 'Fotos en preparación para esta tipología.'
    : u.id.endsWith('01') ? 'Las fotos son de la unidad 301, que tiene la misma planta.' : 'Las fotos son de la unidad 301, dadas vuelta: esta planta es su espejo.';
export const tieneFotos = (u: Unidad) => conPlanta(u.piso) && !u.id.endsWith('02');
