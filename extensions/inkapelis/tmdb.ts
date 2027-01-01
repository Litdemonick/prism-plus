// ─── InkaPelis · TMDB ───────────────────────────────────────────────────────
//
// InkaPelis no tiene catálogo propio: su web es una página encima de TMDB. Su
// `/js/config.js` trae la clave pública de la API y su `/js/app.js` arma TODO
// con ella (portada, listas, géneros, búsqueda, fichas y temporadas). Acá se
// pide lo mismo y con la misma clave, así que la app ve exactamente lo que ve
// el sitio. Medido el 2026-12-23: 200 sin Cloudflare, `now_playing` con 5511
// títulos.
//
// Las direcciones son las del sitio (`/pelicula/<slug>`, `/series/<slug>`,
// `/ver/…`) con `?id=<tmdb>` al final: el sitio las abre igual (busca por el
// slug) y la extensión no tiene que adivinar el título por el nombre.
//
// El QuickJS de la app no tiene `URLSearchParams` ni `URL`: las consultas se
// arman a mano.
import type { MediaType, PrismItem } from '../../sdk/types';

declare function sendMessage(channel: string, data: string): Promise<string>;

export const BASE = 'https://inkapelis.cyou';
const API = 'https://api.themoviedb.org/3';
const CLAVE = '4cd74458f1b7aa577506fb26d94189b5';
const IMG = 'https://image.tmdb.org/t/p';
/** El idioma que usa el sitio (`CONFIG.LANGUAGE`). */
const IDIOMA = 'es-ES';
/**
 * El de Latinoamérica, solo para buscar (ver `buscar` en `catalogo.ts`). No se
 * usa para todo: la dirección de cada obra se arma con su título, y cambiarlo
 * dejaría lo ya guardado (biblioteca, historial, minuto) como otra obra. Y en
 * es-MX faltan más sinopsis (medido 2026-12-24, series populares: 13 de 20 sin
 * sinopsis contra 8 de 20 en es-ES).
 */
export const IDIOMA_LATINO = 'es-MX';
/** Solo para el nombre de lo que no lo tiene en español (ver `legible`). */
export const IDIOMA_INGLES = 'en-US';

/**
 * Si el nombre se puede leer: sin chino, japonés, coreano, tailandés, árabe…
 *
 * TMDB devuelve el nombre original cuando no hay uno en español. Medido el
 * 2027-01-01: 29 de 157 títulos, y en inglés había nombre para 28. Así no los
 * encontraba quien escribía «The Wandering Earth», aunque TMDB sí.
 */
export function legible(t: string | undefined): boolean {
  return !!t && !/[\u0370-\u1cff\u2e80-\ud7ff\uf900-\ufaff\ufb1d-\ufefc\uff66-\uff9d]/.test(t);
}

export type Clase = 'movie' | 'tv';

/**
 * La última página que TMDB entrega: más allá contesta error («Pages start at
 * 1 and max at 500») en vez de una lista vacía.
 */
export const ULTIMA_PAGINA = 500;

export interface TmdbItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  vote_count?: number;
  genre_ids?: number[];
  original_language?: string;
  adult?: boolean;
}

export interface TmdbPagina {
  page?: number;
  total_pages?: number;
  results?: TmdbItem[];
}

/** Pide a TMDB. `params` va sin `?` ni `&` inicial: «page=2&with_genres=28». */
export async function tmdb<T = any>(ruta: string, params = '', idioma = IDIOMA): Promise<T> {
  const url = `${API}${ruta}?api_key=${CLAVE}&language=${idioma}${params ? '&' + params : ''}`;
  const raw = await sendMessage('request', JSON.stringify([url, { method: 'get', headers: {} }]));
  const t = (raw || '').trim();
  if (t.charAt(0) !== '{') throw new Error('TMDB no devolvió datos');
  const j = JSON.parse(t);
  // TMDB contesta errores con `success:false` y un mensaje.
  if (j && j.success === false) throw new Error(j.status_message || 'TMDB no encontró eso');
  return j as T;
}

export function imagen(path: string | null | undefined, tam: string): string | undefined {
  return path ? `${IMG}/${tam}${path}` : undefined;
}

/** Igual que `slugify` del sitio, para que las direcciones coincidan. */
export function slugDe(t: string): string {
  let s = String(t || 'item').toLowerCase();
  s = s.replace(/[áàäâ]/g, 'a').replace(/[éèëê]/g, 'e').replace(/[íìïî]/g, 'i')
    .replace(/[óòöô]/g, 'o').replace(/[úùüû]/g, 'u').replace(/ñ/g, 'n')
    .replace(/[ýÿ]/g, 'y');
  return s.replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '').substring(0, 60) || 'item';
}

// ─── Direcciones ────────────────────────────────────────────────────────────
export function fichaUrl(clase: Clase, titulo: string, id: number): string {
  return `${BASE}/${clase === 'tv' ? 'series' : 'pelicula'}/${slugDe(titulo)}?id=${id}`;
}

export function verPeliculaUrl(titulo: string, id: number): string {
  return `${BASE}/ver/${slugDe(titulo)}?id=${id}`;
}

export function verEpisodioUrl(titulo: string, id: number, s: number, e: number): string {
  return `${BASE}/ver/series/${slugDe(titulo)}?id=${id}&s=${s}&e=${e}`;
}

export interface Referencia {
  clase: Clase;
  id?: number;
  slug?: string;
  temporada?: number;
  episodio?: number;
}

/** Lee cualquier dirección de esta extensión o del sitio. */
export function referenciaDe(url: string): Referencia {
  const clase: Clase = /\/(series|tv)\//.test(url) ? 'tv' : 'movie';
  const id = /[?&]id=(\d+)/.exec(url);
  const s = /[?&]s=(\d+)/.exec(url);
  const e = /[?&]e=(\d+)/.exec(url);
  const slug = /\/(?:pelicula|series|ver(?:\/series)?)\/([^/?#]+)/.exec(url);
  // Dirección vieja del sitio: /pelicula/<slug>-<id> o /tv/<id>.
  const vieja = /\/(?:pelicula|tv)\/(?:[\w%-]+-)?(\d+)\/?(?:[?#]|$)/.exec(url);
  return {
    clase,
    id: id ? parseInt(id[1], 10) : vieja ? parseInt(vieja[1], 10) : undefined,
    slug: slug ? decodeURIComponent(slug[1]) : undefined,
    temporada: s ? parseInt(s[1], 10) : undefined,
    episodio: e ? parseInt(e[1], 10) : undefined,
  };
}

/**
 * El número de TMDB de una dirección. Si no lo trae (una dirección copiada
 * del sitio), se busca por el slug como hace el sitio: primero el que tenga
 * el mismo slug, si no el primero.
 */
export async function idDe(ref: Referencia): Promise<number> {
  if (ref.id) return ref.id;
  if (!ref.slug) throw new Error('No se pudo leer qué título es');
  const r = await tmdb<TmdbPagina>(`/search/${ref.clase}`, `query=${encodeURIComponent(ref.slug.replace(/-/g, ' '))}`);
  const lista = r.results || [];
  const exacto = lista.find((i) => slugDe(i.title || i.name || '') === ref.slug);
  const elegido = exacto || lista[0];
  if (!elegido) throw new Error('No se encontró ese título');
  return elegido.id;
}

// ─── Tarjetas ───────────────────────────────────────────────────────────────
/** Nombres de los géneros de TMDB (películas y series) en español. */
const NOMBRE_GENERO: Record<number, string> = {
  28: 'Acción', 12: 'Aventura', 16: 'Animación', 35: 'Comedia', 80: 'Crimen',
  99: 'Documental', 18: 'Drama', 10751: 'Familiar', 14: 'Fantasía', 36: 'Historia',
  27: 'Terror', 10402: 'Música', 9648: 'Misterio', 10749: 'Romance',
  878: 'Ciencia Ficción', 10770: 'Película de TV', 53: 'Suspense', 10752: 'Guerra',
  37: 'Western', 10759: 'Acción y Aventura', 10762: 'Infantil', 10763: 'Noticias',
  10764: 'Reality', 10765: 'Ciencia Ficción y Fantasía', 10766: 'Telenovela',
  10767: 'Entrevistas', 10768: 'Guerra y Política',
};

export function generosDe(ids: number[] | undefined): string[] | undefined {
  const nombres = (ids || []).map((g) => NOMBRE_GENERO[g]).filter((x): x is string => !!x);
  return nombres.length ? nombres : undefined;
}

export function anioDe(fecha: string | undefined): number | undefined {
  const y = fecha ? parseInt(fecha.slice(0, 4), 10) : NaN;
  return Number.isFinite(y) ? y : undefined;
}

export function puntaje(v: number | undefined): number | undefined {
  return v && v > 0 ? Math.round(v * 10) / 10 : undefined;
}

function tipoDe(clase: Clase, i: TmdbItem): MediaType {
  if (clase === 'movie') return 'movie';
  // Animación japonesa: género Animación y origen JP.
  return (i.genre_ids || []).indexOf(16) >= 0 && i.original_language === 'ja'
    ? 'anime'
    : 'series';
}

/** Una tarjeta. Sin póster no se muestra: el sitio pone un cartel vacío. */
export function itemDe(i: TmdbItem, claseFija?: Clase): PrismItem | null {
  const clase: Clase | null = claseFija
    || (i.media_type === 'movie' ? 'movie' : i.media_type === 'tv' ? 'tv' : null);
  if (!clase || !i.poster_path) return null;
  const titulo = (clase === 'tv' ? i.name : i.title) || i.title || i.name;
  if (!titulo) return null;
  return {
    title: titulo,
    url: fichaUrl(clase, titulo, i.id),
    cover: imagen(i.poster_path, 'w342'),
    description: i.overview || undefined,
    tags: generosDe(i.genre_ids),
    year: anioDe(clase === 'tv' ? i.first_air_date : i.release_date),
    rating: puntaje(i.vote_average),
    type: tipoDe(clase, i),
    adult: i.adult ? true : undefined,
  };
}
