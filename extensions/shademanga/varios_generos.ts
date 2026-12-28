// Varios géneros a la vez: solo las obras que los tienen TODOS.
//
// El sitio no los cruza. En manga, separados por coma trae las de cualquiera
// (medido 2026-12-28: Romance 18530, Manhwa 207, los dos 18685) y en anime no
// devuelve nada. Pero cada obra viene con su lista de géneros, así que se
// recorre el género con MENOS obras y se dejan las que tienen los demás.
import type { PrismItem } from '../../sdk/types';

/** Un tramo del listado de un género. */
export interface Tramo {
  obras: PrismItem[];
  total: number;
  /** Ya no hay más después de este. */
  ultimo: boolean;
}

export interface Fuente {
  /** Para no mezclar la memoria de manga, anime y privado. */
  nombre: string;
  /** Con qué nombres escribe el sitio ese género; vacío si no lo tiene. */
  nombresDe(genero: string): Promise<string[]>;
  tramo(nombres: string[], numero: number): Promise<Tramo>;
}

/** Con esto alcanza para una pantalla; menos se vería casi vacía. */
const OBRAS_POR_PAGINA = 18;
/** Tramos que se miran como mucho por página, y de a cuántos a la vez. */
const TRAMOS_POR_PAGINA = 9;
const A_LA_VEZ = 3;

const _totales: Record<string, number> = {};
/** Por dónde iba cada consulta y qué obras ya entregó. */
const _marcas = new Map<string, { sigue: number; vistas: Set<string> }>();

export async function conTodos(fuente: Fuente, generos: string[], page: number): Promise<PrismItem[]> {
  const nombres = await Promise.all(generos.map((g) => fuente.nombresDe(g)));
  if (nombres.some((n) => n.length === 0)) return [];

  // El más chico: es el que menos hay que recorrer.
  const totales = await Promise.all(
    nombres.map(async (n) => {
      const k = `${fuente.nombre}|${n.join(',')}`;
      if (_totales[k] === undefined) _totales[k] = (await fuente.tramo(n, 1)).total;
      return _totales[k];
    }),
  );
  const menor = totales.indexOf(Math.min(...totales));
  const otros = nombres.filter((_, i) => i !== menor);

  const clave = `${fuente.nombre}|${generos.join(',')}`;
  let marca = _marcas.get(clave);
  if (page <= 1 || !marca) {
    marca = { sigue: page <= 1 ? 1 : (page - 1) * TRAMOS_POR_PAGINA + 1, vistas: new Set() };
    _marcas.delete(clave);
    _marcas.set(clave, marca);
    while (_marcas.size > 6) _marcas.delete(_marcas.keys().next().value as string);
  }

  const salida: PrismItem[] = [];
  // Hasta juntar una pantalla. Con ninguna todavía se sigue un poco más: una
  // página vacía le dice a la app que se terminó.
  for (let mirados = 0; marca.sigue > 0; mirados += A_LA_VEZ) {
    if (salida.length >= OBRAS_POR_PAGINA) break;
    if (mirados >= TRAMOS_POR_PAGINA * (salida.length ? 1 : 2)) break;
    const desde = marca.sigue;
    const tramos = await Promise.all(
      Array.from({ length: A_LA_VEZ }, (_, i) => fuente.tramo(nombres[menor], desde + i)),
    );
    marca.sigue = tramos.some((t) => t.ultimo) ? 0 : desde + A_LA_VEZ;
    for (const t of tramos) {
      for (const o of t.obras) {
        if (marca.vistas.has(o.url)) continue;
        const suyos = o.tags ?? [];
        if (!otros.every((formas) => formas.some((f) => suyos.indexOf(f) >= 0))) continue;
        marca.vistas.add(o.url);
        salida.push(o);
      }
    }
  }
  return salida;
}
