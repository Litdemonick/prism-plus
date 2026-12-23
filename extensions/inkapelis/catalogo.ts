// ─── InkaPelis · catálogo ───────────────────────────────────────────────────
//
// Las secciones son las del menú del sitio, cada una con el mismo pedido a
// TMDB que hace su `app.js` (medido el 2026-12-23):
//
//   Últimas películas  /peliculas       movie/now_playing
//   Populares          /populares       movie/popular
//   Series             /series          tv/popular
//   Top IMDb           /top-imdb        movie/top_rated
//   Tendencia (inicio) —                trending/movie/week
//   Géneros (18)       /accion …        discover/movie?with_genres=<id>
//
// El sitio solo tiene géneros de películas. Para que el filtro también sirva
// con series, cada género se cruza con su equivalente de series en TMDB
// cuando lo hay (Acción → «Acción y Aventura»). Los que no tienen equivalente
// (Terror, Romance, Historia…) traen solo películas.
//
// En las series se dejan afuera Noticias y Entrevistas: `tv/popular` mete
// noticieros diarios (Tagesschau) que ningún reproductor tiene.
import type { PrismItem } from '../../sdk/types';
import { itemDe, tmdb, ULTIMA_PAGINA, type Clase, type TmdbPagina } from './tmdb';

interface Genero {
  slug: string;
  nombre: string;
  peli: number;
  /** El género de series que le corresponde, si existe. */
  serie?: number;
}

/** Los 18 del menú «Géneros» del sitio, en su orden. */
const GENEROS: Genero[] = [
  { slug: 'accion', nombre: 'Acción', peli: 28, serie: 10759 },
  { slug: 'aventura', nombre: 'Aventura', peli: 12, serie: 10759 },
  { slug: 'animacion', nombre: 'Animación', peli: 16, serie: 16 },
  { slug: 'comedia', nombre: 'Comedia', peli: 35, serie: 35 },
  { slug: 'crimen', nombre: 'Crimen', peli: 80, serie: 80 },
  { slug: 'drama', nombre: 'Drama', peli: 18, serie: 18 },
  { slug: 'familiar', nombre: 'Familiar', peli: 10751, serie: 10751 },
  { slug: 'fantasia', nombre: 'Fantasía', peli: 14, serie: 10765 },
  { slug: 'historia', nombre: 'Historia', peli: 36 },
  { slug: 'terror', nombre: 'Terror', peli: 27 },
  { slug: 'musica', nombre: 'Música', peli: 10402 },
  { slug: 'misterio', nombre: 'Misterio', peli: 9648, serie: 9648 },
  { slug: 'romance', nombre: 'Romance', peli: 10749 },
  { slug: 'ciencia-ficcion', nombre: 'Ciencia Ficción', peli: 878, serie: 10765 },
  { slug: 'pelicula-tv', nombre: 'Película de TV', peli: 10770 },
  { slug: 'suspense', nombre: 'Suspense', peli: 53 },
  { slug: 'guerra', nombre: 'Guerra', peli: 10752, serie: 10768 },
  { slug: 'western', nombre: 'Western', peli: 37, serie: 37 },
];

/** Noticias y Entrevistas: fuera de las listas de series. */
const SIN_SERIES = 'without_genres=10763,10767';

type Orden = 'recientes' | 'populares' | 'valoradas';

interface Filtro {
  clase?: Clase;
  orden: Orden;
  genero?: Genero;
}

function leerFiltro(filter?: Record<string, string[]>): Filtro {
  const tipo = filter?.tipo?.[0];
  const orden = filter?.orden?.[0];
  const genero = filter?.genero?.[0];
  return {
    clase: tipo === 'movie' || tipo === 'tv' ? tipo : undefined,
    orden: orden === 'populares' || orden === 'valoradas' ? orden : 'recientes',
    genero: GENEROS.find((g) => g.slug === genero),
  };
}

export function filtros(): Record<string, unknown> {
  const generos: Record<string, string> = { '': 'Todos' };
  for (const g of GENEROS) generos[g.slug] = g.nombre;
  return {
    tipo: {
      title: 'Tipo',
      options: { '': 'Todos', movie: 'Películas', tv: 'Series' },
      default: '', min: 1, max: 1,
    },
    orden: {
      title: 'Orden',
      options: { recientes: 'Últimas', populares: 'Populares', valoradas: 'Mejor valoradas' },
      default: 'recientes', min: 1, max: 1,
    },
    genero: { title: 'Género', options: generos, default: '', min: 1, max: 1 },
  };
}

/** El pedido a TMDB de una lista, como lo hace el sitio. */
function pedidoDe(clase: Clase, f: Filtro): { ruta: string; params: string } | null {
  if (f.genero) {
    const id = clase === 'movie' ? f.genero.peli : f.genero.serie;
    if (!id) return null;
    const orden = f.orden === 'valoradas'
      ? 'vote_average.desc&vote_count.gte=300'
      : f.orden === 'recientes'
        ? (clase === 'movie' ? 'primary_release_date.desc' : 'first_air_date.desc') + '&vote_count.gte=20'
        : 'popularity.desc';
    return {
      ruta: `/discover/${clase}`,
      params: `with_genres=${id}&sort_by=${orden}${clase === 'tv' ? '&' + SIN_SERIES : ''}`,
    };
  }
  if (clase === 'movie') {
    const ruta = f.orden === 'populares' ? '/movie/popular'
      : f.orden === 'valoradas' ? '/movie/top_rated' : '/movie/now_playing';
    return { ruta, params: '' };
  }
  if (f.orden === 'valoradas') return { ruta: '/tv/top_rated', params: '' };
  // «Series» del sitio es `tv/popular`; por `discover` sale lo mismo, sin
  // noticieros. Las últimas: lo que está emitiendo.
  return f.orden === 'populares'
    ? { ruta: '/discover/tv', params: `sort_by=popularity.desc&${SIN_SERIES}` }
    : { ruta: '/tv/on_the_air', params: '' };
}

export async function listar(clase: Clase, page: number, f: Filtro): Promise<PrismItem[]> {
  const p = pedidoDe(clase, f);
  if (!p || page > ULTIMA_PAGINA) return [];
  const r = await tmdb<TmdbPagina>(p.ruta, `page=${page}${p.params ? '&' + p.params : ''}`);
  if (r.total_pages && page > r.total_pages) return [];
  return (r.results || []).map((i) => itemDe(i, clase)).filter((x): x is PrismItem => !!x);
}

/** Películas y series de a una, sin repetir, para que se vea de todo. */
export function intercalar(listas: PrismItem[][]): PrismItem[] {
  const mezcla: PrismItem[] = [];
  const vistos: Record<string, boolean> = {};
  const largo = Math.max(0, ...listas.map((l) => l.length));
  for (let i = 0; i < largo; i++) {
    for (const l of listas) {
      const it = l[i];
      if (it && !vistos[it.url]) {
        vistos[it.url] = true;
        mezcla.push(it);
      }
    }
  }
  return mezcla;
}

export async function catalogo(page: number, filter?: Record<string, string[]>): Promise<PrismItem[]> {
  const f = leerFiltro(filter);
  if (f.clase) return listar(f.clase, page, f);
  const clases: Clase[] = ['movie', 'tv'];
  const listas = await Promise.all(
    clases.map((c) =>
      listar(c, page, f).catch((e) => {
        console.log(`[inkapelis] no se pudo listar ${c}: ${e}`);
        return [] as PrismItem[];
      }),
    ),
  );
  return intercalar(listas);
}

// ─── Top ────────────────────────────────────────────────────────────────────
// Las listas fijas del sitio: la tendencia de la portada, Populares, Top IMDb
// y las series populares.
const TOPS: Record<string, { ruta: string; params: string; clase: Clase }> = {
  tendencia: { ruta: '/trending/movie/week', params: '', clase: 'movie' },
  populares: { ruta: '/movie/popular', params: '', clase: 'movie' },
  imdb: { ruta: '/movie/top_rated', params: '', clase: 'movie' },
  series: { ruta: '/discover/tv', params: `sort_by=popularity.desc&${SIN_SERIES}`, clase: 'tv' },
};

export function filtrosTop(): Record<string, unknown> {
  return {
    lista: {
      title: 'Lista',
      options: {
        tendencia: 'Películas en tendencia',
        populares: 'Películas populares',
        imdb: 'Top IMDb',
        series: 'Series populares',
      },
      default: 'tendencia', min: 1, max: 1,
    },
  };
}

export async function listaTop(filter?: Record<string, string[]>, page = 1): Promise<PrismItem[]> {
  if (page > ULTIMA_PAGINA) return [];
  const t = TOPS[filter?.lista?.[0] || 'tendencia'] || TOPS.tendencia;
  const r = await tmdb<TmdbPagina>(t.ruta, `page=${page}${t.params ? '&' + t.params : ''}`);
  if (r.total_pages && page > r.total_pages) return [];
  return (r.results || []).map((i) => itemDe(i, t.clase)).filter((x): x is PrismItem => !!x);
}

// ─── Búsqueda ───────────────────────────────────────────────────────────────
/** Como el buscador del sitio: películas y series, o solo una si se filtra. */
export async function buscar(
  texto: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  if (page > ULTIMA_PAGINA) return [];
  const f = leerFiltro(filter);
  const q = `query=${encodeURIComponent(texto)}&page=${page}&include_adult=false`;
  const r = f.clase
    ? await tmdb<TmdbPagina>(`/search/${f.clase}`, q)
    : await tmdb<TmdbPagina>('/search/multi', q);
  if (r.total_pages && page > r.total_pages) return [];
  let items = (r.results || []).map((i) => itemDe(i, f.clase)).filter((x): x is PrismItem => !!x);
  if (f.genero) {
    const nombre = f.genero.nombre;
    items = items.filter((i) => (i.tags || []).some((t) => t.indexOf(nombre) >= 0));
  }
  return items;
}
