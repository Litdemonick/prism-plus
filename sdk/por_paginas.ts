// ─── Un listado enorme, de a páginas ────────────────────────────────────────
//
// Hay sitios que entregan cientos de obras juntas (medido el 2026-12-28: 1.389
// en la primera «página» de una). La app las dibujaba todas de una vez: una
// lista sin fin, pesada y sin manera de ir por partes.
//
// Acá se guarda lo recibido y se entrega de a [porPagina], sin repetir y sin
// perder ninguna: la página 2 sigue justo donde terminó la 1, y al sitio se le
// vuelve a pedir recién cuando hace falta.
import type { PrismItem } from './types';

interface Reserva {
  obras: PrismItem[];
  vistas: Set<string>;
  sigue: number;
  termino: boolean;
}

const _reservas = new Map<string, Reserva>();
const _CONSULTAS_GUARDADAS = 4;
/** Tramos del sitio que se miran como mucho para armar una página. */
const _TRAMOS_POR_PEDIDO = 6;

export async function porPaginas(
  consulta: string,
  page: number,
  porPagina: number,
  tramo: (numero: number) => Promise<PrismItem[]>,
): Promise<PrismItem[]> {
  const n = page < 1 ? 1 : page;
  let r = _reservas.get(consulta);
  // La primera página siempre es fresca: es la que se pide al recargar.
  if (n === 1 || !r) {
    r = { obras: [], vistas: new Set(), sigue: 1, termino: false };
    _reservas.delete(consulta);
    _reservas.set(consulta, r);
    while (_reservas.size > _CONSULTAS_GUARDADAS) {
      _reservas.delete(_reservas.keys().next().value as string);
    }
  }
  const hasta = n * porPagina;
  for (let i = 0; !r.termino && r.obras.length < hasta && i < _TRAMOS_POR_PEDIDO; i++) {
    const nuevas = await tramo(r.sigue);
    r.sigue++;
    if (nuevas.length === 0) r.termino = true;
    for (const o of nuevas) {
      if (r.vistas.has(o.url)) continue;
      r.vistas.add(o.url);
      r.obras.push(o);
    }
  }
  return r.obras.slice(hasta - porPagina, hasta);
}
