// ─── InkaPelis ──────────────────────────────────────────────────────────────
//
// Catálogo, fichas y temporadas: de TMDB, como el propio sitio (ver
// `tmdb.ts`). Vídeo: los reproductores de su `config.js` (ver `servidores/`).
import type { PrismDetail, PrismItem, PrismWatch } from '../../sdk/types';
import { buscar, catalogo, filtros, filtrosTop, listaTop } from './catalogo';
import { ficha } from './ficha';
import { referenciaDe } from './tmdb';
import { reproducir, volverAResolver as hayQueVolver } from './reproduccion';

export async function createFilter(): Promise<Record<string, unknown>> {
  return filtros();
}

export async function latest(page: number, filter?: Record<string, string[]>): Promise<PrismItem[]> {
  return catalogo(page, filter);
}

export async function createTopFilter(): Promise<Record<string, unknown>> {
  return filtrosTop();
}

export async function top(filter?: Record<string, string[]>, page?: number): Promise<PrismItem[]> {
  return listaTop(filter, page || 1);
}

export async function search(
  keyword: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  const kw = keyword.trim();
  if (!kw) return catalogo(page, filter);
  return buscar(kw, page, filter);
}

export async function detail(url: string): Promise<PrismDetail> {
  return ficha(referenciaDe(url));
}

export async function watch(url: string): Promise<PrismWatch> {
  return reproducir(url);
}

export function volverAResolver(url: string): boolean {
  return hayQueVolver(url);
}
