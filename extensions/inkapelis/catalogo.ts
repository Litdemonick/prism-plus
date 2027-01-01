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
import { conVideo } from './disponibilidad';
import {
  IDIOMA_INGLES, IDIOMA_LATINO, itemDe, legible, referenciaDe, tmdb, ULTIMA_PAGINA,
  type Clase, type TmdbPagina,
} from './tmdb';
import { elegidos } from '../../sdk/varios';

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
  /** Todos los elegidos: la obra tiene que tenerlos a todos. */
  generos: Genero[];
  /** Un pedido fijo (las listas de Top), en vez del que sale del filtro. */
  pedido?: { ruta: string; params: string };
}

function leerFiltro(filter?: Record<string, string[]>): Filtro {
  const tipo = filter?.tipo?.[0];
  const orden = filter?.orden?.[0];
  const generos = elegidos(filter, 'genero');
  return {
    clase: tipo === 'movie' || tipo === 'tv' ? tipo : undefined,
    orden: orden === 'populares' || orden === 'valoradas' ? orden : 'recientes',
    generos: GENEROS.filter((g) => generos.indexOf(g.slug) >= 0),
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
    genero: { title: 'Género', options: generos, default: '', min: 1, max: 5, combina: 'todos' },
  };
}

/** El pedido a TMDB de una lista, como lo hace el sitio. */
function pedidoDe(clase: Clase, f: Filtro): { ruta: string; params: string } | null {
  if (f.pedido) return f.pedido;
  if (f.generos.length) {
    const ids: number[] = [];
    for (const g of f.generos) {
      const uno = clase === 'movie' ? g.peli : g.serie;
      // Un género que las series no tienen: ninguna puede cumplir con todos.
      if (!uno) return null;
      if (ids.indexOf(uno) < 0) ids.push(uno);
    }
    // La coma es «y» en TMDB.
    const id = ids.join(',');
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

/**
 * Cuántas páginas de TMDB junta cada página de la app. En series, de cada 20
 * de TMDB quedan con vídeo entre 2 y 7 (medido el 2026-12-23): con una sola
 * página la lista se veía casi vacía y la app podía darla por terminada.
 * Las de TMDB se piden a la vez, así que tarda lo mismo que una.
 */
const PAGINAS_POR_PAGINA: Record<Clase, number> = { movie: 1, tv: 3 };

/**
 * En las LISTAS, una serie con menos votos que esto en TMDB no se le pregunta
 * a Vimeus: casi nunca la tiene, y cada pregunta es lo que hacía lenta la
 * carga (unas 80 por página para quedarse con 7; reportado «demora cargando»).
 * Medido el 2026-12-23 con 280 obras: de las series con menos de 50 votos,
 * 1 de 82 tenía vídeo (programas coreanos, telenovelas, concursos); todas las
 * que tenían vídeo en «emitiéndose» superaban los 100. Las películas se
 * preguntan todas (pocas tienen tan pocos votos y una de 45 sí tenía).
 *
 * No vale para la búsqueda: quien escribe el nombre de una serie la tiene que
 * encontrar aunque tenga pocos votos.
 */
const MIN_VOTOS_SERIE = 50;

/**
 * Lo que quedó con el nombre en otro alfabeto, con el de inglés. Un pedido por
 * cada página que traiga alguno, y solo entre lo que ya se va a mostrar: casi
 * siempre ninguno. Solo cambia lo que se lee: la dirección sigue siendo la de
 * siempre, así lo ya guardado no queda como otra obra. Sin nombre en inglés, o
 * si TMDB no contesta, queda el que tenía.
 */
async function conNombreLegible(
  items: PrismItem[],
  paginas: { ruta: string; params: string; trae: TmdbPagina }[],
): Promise<PrismItem[]> {
  const faltan: Record<number, boolean> = {};
  for (const i of items) {
    const id = legible(i.title) ? undefined : referenciaDe(i.url).id;
    if (id) faltan[id] = true;
  }
  const ingles: Record<number, string> = {};
  await Promise.all(paginas
    .filter((p) => (p.trae.results || []).some((r) => faltan[r.id]))
    .map(async (p) => {
      const r = await tmdb<TmdbPagina>(p.ruta, p.params, IDIOMA_INGLES).catch(() => null);
      for (const i of r?.results || []) {
        const t = i.title || i.name;
        if (t && legible(t)) ingles[i.id] = t;
      }
    }));
  return items.map((i) => {
    const t = legible(i.title) ? undefined : ingles[referenciaDe(i.url).id || 0];
    return t ? { ...i, title: t } : i;
  });
}

export async function listar(
  clase: Clase,
  page: number,
  f: Filtro,
  k = PAGINAS_POR_PAGINA[clase],
): Promise<PrismItem[]> {
  const p = pedidoDe(clase, f);
  const primera = (page - 1) * k + 1;
  if (!p || primera > ULTIMA_PAGINA) return [];
  const numeros: number[] = [];
  for (let n = primera; n < primera + k && n <= ULTIMA_PAGINA; n++) numeros.push(n);
  const consulta = (n: number) => `page=${n}${p.params ? '&' + p.params : ''}`;
  const paginas = await Promise.all(numeros.map((n) =>
    tmdb<TmdbPagina>(p.ruta, consulta(n))
      .catch((e) => {
        // La primera tiene que llegar; las de más, si fallan, se omiten.
        if (n === primera) throw e;
        return { results: [] } as TmdbPagina;
      })));
  const total = paginas[0].total_pages;
  if (total && primera > total) return [];
  const vistos: Record<number, boolean> = {};
  const items: PrismItem[] = [];
  for (const r of paginas) {
    for (const i of r.results || []) {
      if (vistos[i.id]) continue;
      vistos[i.id] = true;
      if (clase === 'tv' && (i.vote_count ?? 0) < MIN_VOTOS_SERIE) continue;
      const it = itemDe(i, clase);
      if (it) items.push(it);
    }
  }
  return conNombreLegible(await conVideo(items), paginas.map((trae, n) =>
    ({ ruta: p.ruta, params: consulta(numeros[n]), trae })));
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
  // Juntas, las películas ya llenan la página: una de series alcanza, y las que
  // siguen salen en la página siguiente. Con tres eran 130 pedidos para mostrar
  // 33 obras (medido 2027-01-01), y en un televisor viejo, hasta 14 segundos.
  // Con un género elegido hay menos de todo y se sigue como en las series solas.
  const deUna = f.generos.length === 0 ? 1 : undefined;
  const listas = await Promise.all(
    clases.map((c) =>
      listar(c, page, f, deUna).catch((e) => {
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
  const t = TOPS[filter?.lista?.[0] || 'tendencia'] || TOPS.tendencia;
  // Igual que una lista del catálogo, con su mismo pedido.
  return listar(t.clase, page, { generos: [], orden: 'populares', pedido: { ruta: t.ruta, params: t.params } });
}

// ─── Búsqueda ───────────────────────────────────────────────────────────────

function palabrasDe(t: string): string[] {
  return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/).filter((p) => p.length >= 3);
}

/**
 * El nombre latino cuando es ESE el que coincide con lo escrito.
 *
 * Medido 2026-12-24: buscando «Interestelar», TMDB devuelve la película con su
 * nombre de España, «Interstellar». No comparte una sola palabra con lo
 * escrito, así que el buscador general de la app la mandaba al fondo, a «Otros
 * resultados», aunque la extensión sí la había encontrado. Lo mismo con
 * «El Origen» (Origen) o «Batman: El caballero de la noche» (El caballero
 * oscuro).
 *
 * Solo cambia el nombre que se ve: la dirección sigue armada con el de
 * siempre, así lo ya guardado de esa obra no queda como otra.
 */
function conNombreLatino(item: PrismItem, latino: string | undefined, texto: string): PrismItem {
  if (!latino || latino === item.title) return item;
  if (!legible(item.title)) return legible(latino) ? { ...item, title: latino } : item;
  const buscadas = palabrasDe(texto);
  if (!buscadas.length) return item;
  const coincide = (t: string) => {
    const ps = palabrasDe(t);
    return buscadas.some((b) => ps.some((p) => p.indexOf(b) === 0 || b.indexOf(p) === 0));
  };
  return !coincide(item.title) && coincide(latino) ? { ...item, title: latino } : item;
}
/** Como el buscador del sitio: películas y series, o solo una si se filtra. */
export async function buscar(
  texto: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  if (page > ULTIMA_PAGINA) return [];
  const f = leerFiltro(filter);
  const q = `query=${encodeURIComponent(texto)}&page=${page}&include_adult=false`;
  const ruta = f.clase ? `/search/${f.clase}` : '/search/multi';
  // La misma búsqueda en latino, a la vez: solo para el nombre (ver
  // `conNombreLatino`). Si falla, se sigue con el de siempre.
  const [r, latino] = await Promise.all([
    tmdb<TmdbPagina>(ruta, q),
    tmdb<TmdbPagina>(ruta, q, IDIOMA_LATINO).catch(() => null),
  ]);
  if (r.total_pages && page > r.total_pages) return [];
  const nombreLatino = new Map<number, string>();
  for (const i of latino?.results || []) {
    const t = i.title || i.name;
    if (t) nombreLatino.set(i.id, t);
  }
  let items = (r.results || [])
    .map((i) => {
      const item = itemDe(i, f.clase);
      return item ? conNombreLatino(item, nombreLatino.get(i.id), texto) : null;
    })
    .filter((x): x is PrismItem => !!x);
  for (const { nombre } of f.generos) {
    items = items.filter((i) => (i.tags || []).some((t) => t.indexOf(nombre) >= 0));
  }
  return conNombreLegible(await conVideo(items), [{ ruta, params: q, trae: r }]);
}
