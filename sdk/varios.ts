// ─── Varias opciones a la vez en un mismo filtro ────────────────────────────
//
// La app deja marcar tantas opciones como diga `max`. Cada sitio las combina a
// su manera, y se declara en `combina` para que la app lo cuente:
//
//   'todos'       la obra tiene que tener TODOS los elegidos
//   'cualquiera'  alcanza con que tenga uno
//
// Los sitios que solo aceptan una opción por pedido se resuelven con
// `cualquiera()`: se pide cada una y se juntan. Son tantos pedidos como
// opciones, así que ahí el `max` es corto a propósito.
import type { PrismItem } from './types';

export type FiltrosElegidos = Record<string, string[]> | undefined;

/** Cuántas opciones se dejan marcar cuando cada una cuesta un pedido. */
export const TOPE_DE_PEDIDOS = 3;

/**
 * Lo elegido de verdad en un filtro. La opción «Todos» viaja como '' (en
 * LatAnime, 'false') y versiones anteriores de la app la mandan JUNTO con las
 * demás: contarla como una opción más rompía la consulta.
 */
export function elegidos(filter: FiltrosElegidos, clave: string, sinElegir = ''): string[] {
  const salida: string[] = [];
  for (const v of filter?.[clave] ?? []) {
    if (v && v !== sinElegir && salida.indexOf(v) < 0) salida.push(v);
  }
  return salida;
}

/** Las mismas opciones, con una sola en `clave`. */
export function conUno(filter: FiltrosElegidos, clave: string, valor: string): Record<string, string[]> {
  return { ...(filter ?? {}), [clave]: [valor] };
}

// Lo ya entregado de cada consulta: una obra puede estar en la página 1 de una
// opción y en la 2 de otra. Con techo, que no crezca.
const _entregadas = new Map<string, Set<string>>();
const _CONSULTAS_GUARDADAS = 6;

/**
 * Pide `valores` por separado y junta los resultados sin repetir. Primero van
 * las obras que salieron en más de una lista; después, de a una por lista.
 * Si alguna falla se sigue con las demás; si fallan todas, se avisa.
 */
export async function cualquiera(
  consulta: string,
  page: number,
  valores: string[],
  pedir: (valor: string) => Promise<PrismItem[]>,
): Promise<PrismItem[]> {
  let fallo: unknown;
  let fallaron = 0;
  const listas = await Promise.all(
    valores.map((v) =>
      pedir(v).catch((e) => {
        fallo = e;
        fallaron++;
        return [] as PrismItem[];
      }),
    ),
  );
  if (fallaron === valores.length && fallaron > 0) throw fallo;

  const clave = `${consulta}|${valores.join(',')}`;
  let vistas = _entregadas.get(clave);
  if (page <= 1 || !vistas) {
    vistas = new Set<string>();
    _entregadas.delete(clave);
    _entregadas.set(clave, vistas);
    while (_entregadas.size > _CONSULTAS_GUARDADAS) {
      _entregadas.delete(_entregadas.keys().next().value as string);
    }
  }

  const veces: Record<string, number> = {};
  for (const l of listas) for (const it of l) veces[it.url] = (veces[it.url] ?? 0) + 1;
  const enVarias: PrismItem[] = [];
  const resto: PrismItem[] = [];
  const largo = Math.max(0, ...listas.map((l) => l.length));
  for (let i = 0; i < largo; i++) {
    for (const l of listas) {
      const it = l[i];
      if (!it || vistas.has(it.url)) continue;
      vistas.add(it.url);
      (veces[it.url] > 1 ? enVarias : resto).push(it);
    }
  }
  return enVarias.concat(resto);
}
