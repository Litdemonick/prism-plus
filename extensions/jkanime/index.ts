import { matchFirst, matchGroups, stripTags, decodeEntities } from '../../sdk/html';
import { SERVIDORES, fichaDe, resolverServidor, resolverReproductorPropio, estaBorrado, filemoonListo, pedir } from './servidores';
import type { PrismDetail, PrismItem, PrismWatch, PrismStream } from '../../sdk/types';
import { cualquiera, conUno, elegidos, TOPE_DE_PEDIDOS } from '../../sdk/varios';

// sendMessage("request", ...) usa el dio de PrismHub (con UA, cookies y redirecciones),
// a diferencia de fetch() que usa http.Client básico.
declare function sendMessage(channel: string, data: string): Promise<string>;

async function _get(url: string, headers: Record<string, string> = {}): Promise<string> {
  const raw = await sendMessage('request', JSON.stringify([url, { method: 'get', headers }]));
  try { return JSON.parse(raw); } catch { return raw; }
}

async function _post<T>(url: string, token: string): Promise<T> {
  const raw = await sendMessage('request', JSON.stringify([url, {
    method: 'post',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'X-Requested-With': 'XMLHttpRequest',
      'Accept': 'application/json',
    },
    data: '_token=' + encodeURIComponent(token),
  }]));
  if (typeof raw === 'string') {
    try { return JSON.parse(raw) as T; } catch (e) {
      throw e;
    }
  }
  return raw as T;
}

interface _EpItem { id: number; number: number; title: string; }
interface _EpPage { data: _EpItem[]; last_page: number; total: number; current_page?: number; }

// ─── JKAnime ──────────────────────────────────────────────────────────────────
const BASE = 'https://jkanime.net';

interface JKServer {
  remote: string | null;
  server: string;
  lang: number;   // 0=SUB, 1=LAT, 2=CAST
  slug: string;
}

// Dedup solo para search (evita el mismo resultado en páginas distintas).
// latest() NO usa dedup inter-página: cada página contiene el mismo anime con
// diferente episodio — filtrarlos vaciaría páginas 2, 3... dando "no hay datos".
const _searchSeen = new Map<string, Set<string>>();

interface JKDirectoryItem {
  title: string;
  slug: string;
  image: string;
}

interface JKDirectoryPage {
  current_page: number;
  last_page: number;
  data: JKDirectoryItem[];
}

// /directorio parece client-side (MixItUp/Vue) a simple vista — el <body>
// no trae cards armadas — pero en realidad SÍ es server-rendered: la data
// completa de la página viaja como `var animes = {JSON de paginación
// Laravel};` en un <script> inline, y un jQuery.each() la vuelca al DOM
// recién en el browser. Como el HTML crudo YA trae el JSON, no hace falta
// ejecutar ese JS — se parsea directo. Confirmado en vivo: 162 páginas
// reales de 30 c/u (4832 animes), cada página con contenido distinto.
// El corte en `};\r?\n` (no solo `};`) evita terminar el match antes de
// tiempo si una sinopsis contuviera "};" de casualidad.
function _parseDirectoryPage(html: string): JKDirectoryPage | null {
  const m = /var animes = (\{[\s\S]*?\});\r?\n/.exec(html);
  if (!m) return null;
  try { return JSON.parse(m[1]) as JKDirectoryPage; } catch { return null; }
}

// /directorio trae 9 selects reales — confirmados en vivo, uno por uno,
// contra el sitio (no solo mirando el <select>, varios vienen vacíos en el
// HTML crudo — genero/demografia/categoria/tipo/estado/orden SÍ traen
// opciones estáticas, pero letra y fecha quedan en blanco ahí y solo se
// llenan con JS del lado del sitio — igual el parámetro funciona pasado
// directo por query, probado con letra=a y fecha=2020).
// URLSearchParams no existe en el QuickJS de PrismHub — arma la query a mano.
function _directorioQuery(page: number, filter?: Record<string, string[]>): string {
  const f = filter ?? {};
  const parts = [`p=${page}`];
  const add = (key: string) => {
    const v = f[key]?.[0];
    if (v) parts.push(`${key}=${encodeURIComponent(v)}`);
  };
  add('filtro');
  add('orden');
  add('genero');
  add('demografia');
  add('categoria');
  add('tipo');
  add('estado');
  add('letra');
  add('fecha');
  add('temporada');
  return parts.join('&');
}

/**
 * «Programacion» de la portada: los episodios que acaban de salir.
 *
 * Devuelve EPISODIOS —la direccion es /<slug>/<n>/— con el numero en `update`.
 * Al tocar la tarjeta, `_toSlug` se queda con la serie (ver el comentario ahi).
 *
 * La portada del sitio pone en `src` una captura del episodio y en
 * `data-animepic` la portada de la serie. Se usa la segunda: es la que se
 * reconoce de un vistazo y la que ya se ve en el resto del Home.
 */
function _parseProgramacion(html: string): PrismItem[] {
  const i = html.search(/Programaci/i);
  if (i < 0) return [];
  // ── Solo la pestaña «Animes» ──────────────────────────────────────────
  //
  // La seccion trae TRES pestañas en el mismo HTML —Animes, Donghuas y Ovas—
  // aunque el sitio muestre una sola. Leyendolas todas salian 64 tarjetas en
  // vez de 32, mezcladas: el usuario veia titulos que no estaban en la
  // programacion que el sitio le enseña.
  //
  // Se recorta al panel de animes, que es el que esta activo por defecto.
  const seccion = html.slice(i);
  const desde = seccion.indexOf('id="animes"');
  const hasta = seccion.indexOf('id="donghuas"');
  const frag = desde < 0
    ? seccion
    : seccion.slice(desde, hasta > desde ? hasta : undefined);
  const items: PrismItem[] = [];
  const re =
    /<a href="(https:\/\/jkanime\.net\/[^"\/]+\/\d+\/)">[\s\S]{0,400}?data-animepic="([^"]+)"[\s\S]{0,600}?<span class="badge badge-primary">Ep\s*(\d+)<\/span>[\s\S]{0,400}?<h5[^>]*>([^<]+)<\/h5>/g;
  for (const m of frag.matchAll(re)) {
    items.push({
      title: decodeEntities(m[4].trim()),
      url: m[1],
      cover: m[2],
      update: `Ep. ${m[3]}`,
    });
  }
  return items;
}

/**
 * Una tarjeta por serie en la programación: cuando una serie sube dos
 * episodios juntos, la portada los lista por separado y se veían tarjetas
 * repetidas (medido 2026-12-24: Mahou no Shimai Lulutto Lilly Part 2 con el 10
 * y el 11). Se deja la del episodio más alto, en el lugar de la primera.
 */
function _unaPorSerie(items: PrismItem[]): PrismItem[] {
  const partes = (url: string) => /jkanime\.net\/([^/]+)\/(\d+(?:\.\d+)?)\/?$/.exec(url);
  const lugar = new Map<string, number>();
  const salida: PrismItem[] = [];
  for (const x of items) {
    const m = partes(x.url);
    const serie = m?.[1] ?? x.url;
    const i = lugar.get(serie);
    if (i === undefined) {
      lugar.set(serie, salida.length);
      salida.push(x);
      continue;
    }
    const n = parseFloat(m?.[2] ?? '0');
    const antes = parseFloat(partes(salida[i].url)?.[2] ?? '0');
    if (n > antes) salida[i] = x;
  }
  return salida;
}

export async function latest(
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  // ── Pagina 1 y sin filtros: la programacion de la portada ───────────────
  //
  // El directorio devuelve el catalogo en su orden, que no es por fecha: el
  // Home mostraba animes viejos como novedades. La programacion es lo que el
  // sitio pone primero, con lo que salio hoy y ayer.
  //
  // Con filtros NO: ahi el usuario pidio algo concreto y la portada no sabe
  // filtrar. Y desde la pagina 2 tampoco, porque la portada no se pagina —
  // mejor seguir por el directorio que cortarse en seco.
  if (page <= 1 && (!filter || Object.keys(filter).length === 0)) {
    try {
      const portada = await _get(BASE);
      const programacion = _parseProgramacion(portada);
      if (programacion.length) return _unaPorSerie(programacion);
    } catch {
      // Sin portada se sigue por el directorio, que es lo que hacia antes.
    }
  }
  const html = await _get(`${BASE}/directorio?${_directorioQuery(page, filter)}`);
  const dir = _parseDirectoryPage(html);
  if (!dir || page > dir.last_page) return [];
  return dir.data.map(a => ({
    title: decodeEntities(a.title),
    url: a.slug,
    cover: a.image,
  }));
}

export async function search(
  keyword: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  const kw = keyword.trim();
  // Sin palabra clave: usar el directorio filtrable (mismo endpoint que
  // latest(), pero con los filtros aplicados).
  if (!kw) {
    // El directorio acepta UN género: con varios separados por coma se queda
    // con el primero (medido 2026-12-28). Se pide cada uno y se juntan.
    const generos = elegidos(filter, 'genero');
    if (generos.length <= 1) return latest(page, { ...filter, genero: generos });
    const otros = JSON.stringify({ ...filter, genero: [] });
    return cualquiera(otros, page, generos.slice(0, TOPE_DE_PEDIDOS), (g) =>
      latest(page, conUno(filter, 'genero', g)),
    );
  }

  // /buscar NO soporta estos filtros — confirmado en vivo: la misma
  // búsqueda con y sin "genero" en la query devuelve exactamente el mismo
  // HTML (mismo tamaño en bytes). Se ignoran acá a propósito en vez de
  // fingir que funcionan.
  if (page === 1) _searchSeen.delete(keyword);
  if (!_searchSeen.has(keyword)) _searchSeen.set(keyword, new Set());
  const seen = _searchSeen.get(keyword)!;
  const html = await _get(`${BASE}/buscar/${encodeURIComponent(keyword)}/?page=${page}`);
  const cards = _parseCards(html);
  const fresh = cards.filter(c => !seen.has(c.url));
  fresh.forEach(c => seen.add(c.url));
  return fresh;
}

// Géneros reales (46) confirmados desde el <select name="genero"> del sitio.
const _GENRES: Record<string, string> = {
  '': 'Todos',
  accion: 'Acción', aventura: 'Aventura', autos: 'Autos', comedia: 'Comedia',
  dementia: 'Dementia', demonios: 'Demonios', misterio: 'Misterio', drama: 'Drama',
  ecchi: 'Ecchi', fantasia: 'Fantasía', juegos: 'Juegos', hentai: 'Hentai',
  historico: 'Histórico', terror: 'Terror', 'nios': 'Niños', magia: 'Magia',
  'artes-marciales': 'Artes Marciales', mecha: 'Mecha', musica: 'Música',
  parodia: 'Parodia', samurai: 'Samurai', romance: 'Romance', colegial: 'Colegial',
  'sci-fi': 'Sci-Fi', shoujo: 'Shoujo', 'shoujo-ai': 'Shoujo Ai', shounen: 'Shounen',
  'shounen-ai': 'Shounen Ai', space: 'Space', deportes: 'Deportes',
  'super-poderes': 'Super Poderes', vampiros: 'Vampiros', yaoi: 'Yaoi', yuri: 'Yuri',
  harem: 'Harem', 'cosas-de-la-vida': 'Cosas de la vida', sobrenatural: 'Sobrenatural',
  militar: 'Militar', policial: 'Policial', psicologico: 'Psicológico',
  thriller: 'Thriller', seinen: 'Seinen', josei: 'Josei', latino: 'Español Latino',
  isekai: 'Isekai',
};

// Genera A-Z para "letra" — el <select> del sitio queda vacío en el HTML
// crudo (se llena con JS propio), pero el parámetro sí funciona pasado
// directo (confirmado en vivo con letra=a).
const _LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

export async function createFilter(): Promise<Record<string, unknown>> {
  return {
    filtro: {
      title: 'Ordenar por',
      options: { '': 'Fecha', nombre: 'Nombre', popularidad: 'Popularidad' },
      default: '',
      min: 1,
      max: 1,
    },
    orden: {
      title: 'Dirección',
      options: { '': 'Descendente', asc: 'Ascendente' },
      default: '',
      min: 1,
      max: 1,
    },
    tipo: {
      title: 'Tipo',
      options: {
        '': 'Todos',
        animes: 'Animes',
        peliculas: 'Películas',
        especiales: 'Especiales',
        ovas: 'Ovas',
        onas: 'Onas',
      },
      default: '',
      min: 1,
      max: 1,
    },
    estado: {
      title: 'Estado',
      options: {
        '': 'Todos',
        emision: 'En emisión',
        finalizados: 'Finalizado',
        estrenos: 'Por estrenar',
      },
      default: '',
      min: 1,
      max: 1,
    },
    categoria: {
      title: 'Categoría',
      options: { '': 'Todas', donghua: 'Donghua', latino: 'Latino' },
      default: '',
      min: 1,
      max: 1,
    },
    demografia: {
      title: 'Demografía',
      options: {
        '': 'Todas',
        'nios': 'Niños',
        shoujo: 'Shoujo',
        shounen: 'Shounen',
        seinen: 'Seinen',
        josei: 'Josei',
      },
      default: '',
      min: 1,
      max: 1,
    },
    genero: {
      title: 'Género',
      options: _GENRES,
      default: '',
      min: 1,
      max: TOPE_DE_PEDIDOS,
      combina: 'cualquiera',
    },
    letra: {
      title: 'Letra',
      options: { '': 'Todas', ..._LETTERS.reduce((acc, l) => ({ ...acc, [l]: l.toUpperCase() }), {}) },
      default: '',
      min: 1,
      max: 1,
    },
    fecha: {
      title: 'Año',
      options: { '': 'Todos', ..._DIRECTORIO_YEARS.reduce((acc, y) => ({ ...acc, [y]: y }), {}) },
      default: '',
      min: 1,
      max: 1,
    },
    // Ojo: los valores reales del <select name="temporada"> de /directorio
    // van en minúscula (invierno/primavera/verano/otoño) — confirmado en
    // vivo que "Invierno" (mayúscula, como usa /top más abajo) es IGNORADO
    // silenciosamente por este endpoint (misma cantidad de resultados que
    // sin filtro), mientras que "invierno" sí filtra correctamente.
    temporada: {
      title: 'Temporada',
      options: {
        '': 'Todas',
        invierno: 'Invierno',
        primavera: 'Primavera',
        verano: 'Verano',
        'otoño': 'Otoño',
      },
      default: '',
      min: 1,
      max: 1,
    },
  };
}

// <select name="fecha"> real de /directorio confirmado en vivo: 2026 hasta
// 1981 (no 2000 — un tope inventado que se había puesto por error acá).
const _DIRECTORIO_YEARS = Array.from({ length: 2026 - 1981 + 1 }, (_, i) => String(2026 - i));

// ─── Top animes (/top) — filtros reales confirmados en vivo: form GET con
// selects temporada (Primavera/Verano/Otoño/Invierno/"" = Top general) y
// fecha (año 2000-2026). Ambos combinables en la misma URL. Nota: /top usa
// temporada en MAYÚSCULA — es un endpoint distinto de /directorio con su
// propio casing, no unificar los dos _YEARS/temporada sin volver a probar
// en vivo cada uno por separado.
const _TOP_YEARS = Array.from({ length: 2026 - 2000 + 1 }, (_, i) => String(2026 - i));

export async function createTopFilter(): Promise<Record<string, unknown>> {
  return {
    temporada: {
      title: 'Temporada',
      options: {
        '': 'Top general',
        Primavera: 'Primavera',
        Verano: 'Verano',
        Otoño: 'Otoño',
        Invierno: 'Invierno',
      },
      default: '',
      min: 1,
      max: 1,
    },
    fecha: {
      title: 'Año',
      options: { '': 'Todos', ..._TOP_YEARS.reduce((acc, y) => ({ ...acc, [y]: y }), {}) },
      default: '',
      min: 1,
      max: 1,
    },
  };
}

export async function top(
  filter?: Record<string, string[]>,
  _page?: number,
): Promise<PrismItem[]> {
  const temporada = filter?.['temporada']?.[0] ?? '';
  const fecha = filter?.['fecha']?.[0] ?? '';
  // URLSearchParams no existe en el QuickJS de PrismHub — arma la query a
  // mano (confirmado en vivo: "ReferenceError: 'URLSearchParams' is not
  // defined" apenas se ejercita este código con un filtro puesto).
  const parts: string[] = [];
  if (temporada) parts.push(`temporada=${encodeURIComponent(temporada)}`);
  if (fecha) parts.push(`fecha=${encodeURIComponent(fecha)}`);
  const qs = parts.join('&');
  const html = await _get(`${BASE}/top${qs ? '?' + qs : ''}`);
  return _parseTopCards(html);
}

// Estructura confirmada en vivo (jkanime.net/top):
// <div class="col toplist mb-4"><div class="card">
//   <a href="https://jkanime.net/SLUG/"><div class="card-img">
//     <img class="card-img-top" src="COVER" alt="TITLE"></div>
//   <div class="card-badge"><i class="ti ti-thumb-up"></i> VOTOS</div>
//   <div class="card-body"><div data-rank="N" class="ranking">...
//   <h5 class="card-title">TITLE</h5>...
function _parseTopCards(html: string): PrismItem[] {
  const items: PrismItem[] = [];
  const blocks = html.split('class="col toplist mb-4"').slice(1);
  for (const block of blocks) {
    const hrefM = /<a\s+href="https?:\/\/jkanime\.net\/([a-z0-9-]+)\/"/i.exec(block);
    if (!hrefM) continue;
    const coverM = /class="card-img-top"\s+src="([^"]+)"/i.exec(block);
    const votesM = /class="card-badge">[\s\S]{0,40}?<\/i>\s*([\d.,]+)/i.exec(block);
    const titleM = /class="card-title">([^<]+)<\/h5>/i.exec(block);
    if (!titleM) continue;
    items.push({
      title: decodeEntities(titleM[1].trim()),
      url: hrefM[1],
      cover: coverM ? coverM[1] : undefined,
      update: votesM ? `👍 ${votesM[1]}` : undefined,
    });
  }
  return items;
}

export async function detail(url: string): Promise<PrismDetail> {
  const slug = _toSlug(url);
  const html = await _get(`${BASE}/${slug}/`);
  // Sin página (el sitio no contestó a tiempo): se dice eso, en vez de
  // reventar más abajo con «cannot read property 'matchAll' of undefined»
  // (visto en un registro real, con jkanime tardando 25 s).
  if (typeof html !== 'string' || !html) {
    throw new Error('JKAnime no respondió a tiempo. Probá de nuevo en un rato.');
  }

  // Ninguna página de jkanime trae <h1> (confirmado en vivo en varios
  // animes) — siempre cae al <title>, que viene con el nombre duplicado y
  // relleno SEO: "{título} - anime {título} online JkAnime". Cortar antes
  // de " - anime " da el nombre limpio; sin eso, el título completo con
  // basura terminaba mostrándose en toda la app (header, botón continuar, etc).
  const title =
    matchFirst(html, /<h1[^>]*>([^<]+)<\/h1>/i) ||
    matchFirst(html, /<title>\s*([^<]*?)\s*-\s*anime\s/i) ||
    matchFirst(html, /<title>([^|<]+)/i) ||
    slug;

  const cover =
    matchFirst(html, /property="og:image"\s+content="([^"]+)"/i) ||
    matchFirst(html, /class="card-img-top"\s+src="([^"]+)"/i) || '';

  // La sinopsis va hoy en <p class="scroll"> (medido 2026-09-30: salía vacía
  // en las 168 fichas del banco porque solo se buscaba "sinopsis"). Las
  // otras dos quedan de respaldo por si el sitio vuelve atrás.
  const description = stripTags(
    matchFirst(html, /<p[^>]*class="[^"]*scroll[^"]*"[^>]*>([\s\S]*?)<\/p>/i) ||
    matchFirst(html, /class="[^"]*sinopsis[^"]*"[^>]*>([\s\S]*?)<\/(?:div|p)>/i) ||
    matchFirst(html, /class="[^"]*descripci[^"]*"[^>]*>([\s\S]*?)<\/(?:div|p)>/i) || ''
  ).trim();

  // data-anime y csrf-token para la API de episodios — múltiples patrones
  const animeId =
    matchFirst(html, /data-anime="(\d+)"/i) ||
    matchFirst(html, /data-id="(\d+)"/i) ||
    matchFirst(html, /"anime_id"\s*:\s*(\d+)/i) ||
    matchFirst(html, /animeId\s*=\s*(\d+)/i);

  const token =
    matchFirst(html, /name="csrf-token"\s+content="([^"]+)"/i) ||
    matchFirst(html, /content="([^"]+)"\s+name="csrf-token"/i) ||
    matchFirst(html, /"csrf[_-]token"\s*:\s*"([^"]+)"/i);

  const episodes: PrismEpisode[] = [];

  if (animeId && token) {
    const allEps: _EpItem[] = [];
    let lastPage = 1;
    let first: _EpPage | null = null;

    // Página 1 primero — para obtener last_page
    try {
      first = await _post<_EpPage>(`${BASE}/ajax/episodes/${animeId}/1`, token);
      if (first && Array.isArray(first.data)) {
        allEps.push(...first.data);
        lastPage = first.last_page || 1;
      }
    } catch {}

    // La API pagina de a 16 fijos (per_page=16 del lado del servidor: probado,
    // ignora ?per_page=/&limit=), así que un anime largo salía carísimo —
    // One Piece son 74 páginas = 75 pedidos, y el puente JS de PrismHub los
    // procesa de a uno, así que abrir su detalle se sentía eterno.
    //
    // Atajo: la respuesta ya trae `total`, las URLs de episodio son solo
    // `slug/número` y los títulos son mecánicos ("One Piece - 625"), así que
    // si la numeración es la corrida 1..total se puede armar la lista entera
    // sin bajar el resto de las páginas.
    //
    // Pero eso NO se asume: cada anime/extensión es distinto (especiales,
    // numeración con 0, huecos, recopilatorios), así que se VERIFICA pidiendo
    // solo la última página y comprobando que la aritmética cierre exacta —
    // la primera página tiene que ser 1..n y la última tiene que arrancar
    // justo donde corresponde y terminar en `total`. Si algo no cuadra, se
    // cae al camino completo de siempre (bajar todas las páginas), así que
    // un anime con numeración rara sigue saliendo bien, solo sin el atajo.
    const perPage = first?.data?.length ?? 0;
    const total = first?.total ?? 0;
    let shortcutEps: _EpItem[] | null = null;

    if (first && lastPage > 2 && perPage > 0 && total > perPage) {
      try {
        const last = await _post<_EpPage>(
          `${BASE}/ajax/episodes/${animeId}/${lastPage}`,
          token,
        );
        const lastData = last?.data ?? [];
        const expectedLastStart = (lastPage - 1) * perPage + 1;
        const firstIsSequential = first.data.every((e, i) => e.number === i + 1);
        const lastIsSequential = lastData.every(
          (e, i) => e.number === expectedLastStart + i,
        );
        const countsMatch = expectedLastStart - 1 + lastData.length === total;

        if (lastData.length && firstIsSequential && lastIsSequential && countsMatch) {
          // Prefijo real tomado de un título de verdad (le saco el número del
          // final) — así los generados quedan igual que los que manda el
          // sitio, en vez de inventar un formato distinto.
          const sample = lastData[lastData.length - 1];
          const prefix = sample.title.replace(/\s*\d+\s*$/, '');
          const byNumber: Record<number, _EpItem> = {};
          for (const e of [...first.data, ...lastData]) byNumber[e.number] = e;
          shortcutEps = [];
          for (let n = 1; n <= total; n++) {
            const real = byNumber[n];
            shortcutEps.push(
              real ?? { id: n, number: n, title: `${prefix} ${n}`.trim() },
            );
          }
        }
      } catch {}
    }

    if (shortcutEps) {
      allEps.length = 0;
      allEps.push(...shortcutEps);
    } else if (lastPage > 1) {
      // Camino completo (o el atajo no validó): páginas restantes en paralelo
      // (batches de 10 para no saturar).
      const remaining = Array.from({ length: lastPage - 1 }, (_, i) => i + 2);
      const BATCH = 10;
      for (let i = 0; i < remaining.length; i += BATCH) {
        const batch = remaining.slice(i, i + BATCH);
        const results = await Promise.all(
          batch.map(p =>
            _post<_EpPage>(`${BASE}/ajax/episodes/${animeId}/${p}`, token)
              .catch(() => null),
          ),
        );
        for (const res of results) {
          if (res && Array.isArray(res.data)) allEps.push(...res.data);
        }
      }
    }

    const seenNumbers: Record<number, boolean> = {};
    for (const ep of allEps) {
      if (seenNumbers[ep.number]) continue;
      seenNumbers[ep.number] = true;
      episodes.push({ title: ep.title, url: `${slug}/${ep.number}`, number: ep.number });
    }
    episodes.sort((a, b) => (a.number || 0) - (b.number || 0));
  }

  // Sin repetidos: la página los lista dos veces (arriba y en el cuadro de
  // datos) y la ficha mostraba «Acción, Comedia, Seinen» dos veces.
  const genres = [...new Set(matchGroups(
    html,
    /<a[^>]+href="[^"]*\/genero\/[^"]*"[^>]*>([^<]+)<\/a>/gi,
  ).map(g => g[0].trim()).filter(Boolean))];

  // ── Los datos del cuadro de la ficha ─────────────────────────────────────
  //
  // El sitio publica «Emitido: Domingo, 12 de Octubre de 2025», «Puntuación:
  // 8.58» (ya sobre 10) y «Duracion: 24 min.». La app los mostraba vacíos
  // porque la extensión no los leía.
  const emitido = matchFirst(html, /Emitido:\s*<\/span>\s*([^<]+)/i) || '';
  const anio = parseInt(matchFirst(emitido, /(\d{4})/) || '', 10);
  const year = Number.isFinite(anio) && anio > 1900 ? anio : undefined;
  const puntos = parseFloat(matchFirst(html, /Puntuaci[oó]n:\s*<\/span>\s*([\d.]+)/i) || '');
  const rating = Number.isFinite(puntos) && puntos > 0 && puntos <= 10 ? puntos : undefined;
  const duracion = (matchFirst(html, /Duracion:\s*<\/span>\s*([^<]+)/i) || '').trim();
  const extra: Record<string, string> = {};
  if (duracion) extra['Duración'] = duracion;
  if (emitido.trim()) extra['Emitido'] = emitido.trim();

  // Estado de emisión — el sitio lo pone como
  // <li><span>Estado:</span> <div class="enemision finished">Concluido</div></li>
  // (confirmado en vivo). Se lee el TEXTO, no la clase: la clase mezcla
  // "enemision" y "finished" en el mismo div aun estando concluido, así que
  // matchear por clase daría el estado al revés.
  const statusText = (
    matchFirst(html, /Estado:\s*<\/span>\s*<div[^>]*>([^<]+)<\/div>/i) || ''
  ).toLowerCase();
  const status: PrismDetail['status'] =
    statusText.includes('concluido') || statusText.includes('finalizado')
      ? 'completed'
      : statusText.includes('emision') || statusText.includes('emisión')
      ? 'ongoing'
      : statusText.includes('proximamente') || statusText.includes('próximamente')
      ? 'upcoming'
      : undefined;

  return {
    title, cover, description, episodes, genres, status,
    ...(year ? { year } : {}),
    ...(rating ? { rating } : {}),
    ...(Object.keys(extra).length ? { extra } : {}),
  };
}

type PrismEpisode = { title: string; url: string; number?: number };

// Servidores que solo funcionan con JS en el browser — dio nunca puede extraer su stream.
// Para estos, saltamos directo al WebView sniffer sin perder tiempo con HTTP scraping.
// OJO: streamwish/sfastwish/wishfast/swdyu se sacaron de esta lista —
// confirmado en vivo con curl que _resolveStreamwishDio() (ya existía, con
// API + fallback de desempaquetado del embed) SÍ funciona: el endpoint de
// API da 403 de Cloudflare, pero la página del embed en sí no está
// bloqueada y trae el eval(p,a,c,k) empaquetado con la URL real del m3u8.
// Esta lista los excluía sin haberlo probado nunca de verdad.
// voe.sx/voe. también se sacaron: _resolveVoeDio() funciona (verificado con
// curl, direct_access_url real y reproducible).
// vidhide también se sacó, y por lo mismo: nunca se había probado. Medido en
// vivo contra el bundle ya compilado: 3 de 3 intentos dan la lista HLS real
// (master.m3u8 en acek-cdn.com, 200 application/vnd.apple.mpegurl).
// (Ya no hay hosts «solo navegador»: la app no tiene WebView.)

// URLs internas de jkanime que son embeds propios (desu, magi, desuka, etc.),
// no URLs de episodio. Se detectan por el path después del dominio.
function _isJkInternalEmbed(url: string): boolean {
  if (url.indexOf('jkanime.net') === -1) return false;
  // URLs de episodio tienen formato: /anime-slug/numero/
  // URLs de embed propio tienen paths como /desu/hash, /magi/hash, /desuka/hash, etc.
  const path = url.replace(/^https?:\/\/jkanime\.net/, '').replace(/\/+$/, '');
  const parts = path.split('/').filter(Boolean);
  // Episodio: partes[0]=slug, partes[1]=numero → segundo segmento es número
  if (parts.length === 2 && /^\d+$/.test(parts[1])) return false;
  // Si el primer segmento es un nombre de servidor conocido → embed interno
  const knownEmbeds = ['desu', 'magi', 'desuka', 'embed', 'player', 'desudesuka'];
  return knownEmbeds.some(e => parts[0] === e || url.indexOf('desudesuka') !== -1);
}

// ─── Timeout de resolución ─────────────────────────────────────────────────────
// Evita que un solo servidor lento (LAT/CAST con host caído, DNS lento, etc.)
// retrase toda la respuesta de watch(): si no resuelve a tiempo, se usa el
// fallback (URL cruda sin resolver) para que el WebView sniffer pueda intentarlo.

const _SERVER_TIMEOUT = 6_000;

async function _withTimeout<T>(promise: Promise<T>, ms: number, fallback: () => T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>(resolve => {
    timer = setTimeout(() => resolve(fallback()), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Fallback síncrono de _resolveServer: sólo calcula la URL cruda + etiqueta,
// sin intentar ningún resolver de red. Se usa cuando el resolver real tarda
// más de _SERVER_TIMEOUT.
/**
 * Los VOE del episodio cuyo vídeo fue borrado (contestan 404/410).
 *
 * Medido 2026-10-04: VOE no abrió en 16 de 30 episodios, por obra entera
 * (Skate-Leading Stars, Manaria Friends, AKB0048…): `voe.sx/e/…` contesta
 * «404 - Not found». El sitio lo sigue listando y el usuario elegía un
 * servidor muerto. Se pide la página de cada VOE con tope de 2,5 s: si dice
 * que ya no existe (por su contenido, ver abajo), no se ofrece. Ante cualquier duda (no contestó a tiempo,
 * otro error) se ofrece igual: nunca se saca un servidor que podría andar.
 *
 * Filemoon, igual (medido 2026-12-24): su API dice «resource not found» cuando
 * el vídeo fue borrado y el sitio lo sigue listando. Ver `filemoonListo`.
 */
async function _servidoresBorrados(html: string, referer: string): Promise<Set<string>> {
  const fuera = new Set<string>();
  const m = /(?:var|let|const)\s+servers\s*=\s*(\[[\s\S]*?\]);/.exec(html);
  if (!m) return fuera;
  let lista: JKServer[] = [];
  try {
    lista = JSON.parse(m[1]) as JKServer[];
  } catch {
    return fuera;
  }
  if (!Array.isArray(lista)) return fuera;
  const urls = lista.map((x) => _rawServerStream(x)?.url ?? '');
  const voes = urls.filter((u) => /voe/i.test(u));
  const filemoons = urls.filter((u) => fichaDe(u)?.boton === 'Filemoon');
  const chequeoDeFilemoon = Promise.all(
    filemoons.map(async (u) => {
      const listo = await _withTimeout(filemoonListo(u, referer), 2500, () => true);
      if (!listo) fuera.add(u);
    }),
  );
  await Promise.all(
    voes.map(async (u) => {
      const pagina = await _withTimeout(pedir(u, referer), 2500, () => null);
      // OJO: el puente de la app NO da error ante un 404 (devuelve la página,
      // porque hay sitios que mandan contenido útil con ese código). Por eso
      // se mira el CONTENIDO: VOE contesta «<title>404 - Not found</title>».
      // `estaBorrado` queda para cuando sí llegó como error.
      const dice404 = typeof pagina === 'string' && /<title>\s*404\b/i.test(pagina);
      if (dice404 || estaBorrado(u)) fuera.add(u);
    }),
  );
  await chequeoDeFilemoon;
  return fuera;
}

function _rawServerStream(server: JKServer): PrismStream | null {
  let raw = '';
  if (server.remote) {
    try { raw = _b64decode(server.remote); } catch { raw = ''; }
  }
  if (!raw && server.slug) {
    raw = server.slug.indexOf('http') === 0 ? server.slug : `${BASE}${server.slug}`;
  }
  if (!raw) return null;
  raw = _resolveRedirect(raw);
  const name = server.server || 'Embed';
  const langSuffix = server.lang === 1 ? ' LAT' : server.lang === 2 ? ' CAST' : '';
  // Nativo o no sale de la tabla de `servidores/`, que es donde está lo que se
  // midió de cada uno.
  return {
    url: raw,
    quality: `${name}${langSuffix}`,
    nativo: fichaDe(raw)?.nativo,
  };
}

export async function watch(url: string): Promise<PrismWatch> {
  // Fast-path A: embed URL externo (dominio != jkanime.net)
  if (url.indexOf('http') === 0 && url.indexOf('jkanime.net') === -1) {
    const name = _guessServerName(url);
    const stream = await _resolveEmbedDio(name, url, `${BASE}/`);
    if (stream) return { streams: [stream], pageUrl: '' };
    // Ya no hay navegador de respaldo en la app (se sacó el WebView): un
    // servidor que no se resuelve se dice, con el motivo cuando se sabe.
    throw new Error(estaBorrado(url)
      ? 'VIDEO_BORRADO: el vídeo ya no existe en este servidor'
      : 'No se pudo abrir este servidor');
  }

  // Fast-path B: embed interno de jkanime (desu/magi/desuka) — NO es URL de episodio
  if (_isJkInternalEmbed(url)) {
    const uLow = url.toLowerCase();
    const isDesu = uLow.indexOf('/desu') !== -1 || uLow.indexOf('desudesuka') !== -1;
    // Solo Desu: Magi era siempre el mismo vídeo (medido 2026-09-30).
    if (isDesu) {
      const res = await resolverServidor(url, `${BASE}/`);
      if (res && res.url) {
        return {
          streams: [{ url: res.url, quality: 'Desu', headers: res.headers, nativo: true }],
          pageUrl: '',
        };
      }
    }
    throw new Error('No se pudo abrir este servidor');
  }

  const episodeUrl =
    url.indexOf('http') === 0
      ? url
      : `${BASE}/${url.replace(/\/+$/, '')}/`;

  // **Un error de un momento del sitio se reintenta solo, una vez.** Medido el
  // 2026-10-13 (Dragon Ball Super: Beerus 1): jkanime.net contestó 502 y la
  // página de error siguió de largo como si fuera el episodio; sin servidores,
  // la app terminaba diciendo «Servidor no accesible». Un segundo después el
  // mismo episodio abría bien. Toda página de episodio buena trae su
  // reproductor (`jkplayer`, `var servers` o `video[n]`: 29 de 29 medidas); si
  // no lo trae, se espera 1,5 s y se pide de nuevo. Cuando el sitio anda, esto
  // no agrega ninguna espera.
  const esEpisodio = (h: unknown): h is string =>
    typeof h === 'string' && /jkplayer|var servers|video\[\d+\]/.test(h);
  let html = await _get(episodeUrl);
  if (!esEpisodio(html)) {
    console.log(`[jk] la página del episodio llegó sin reproductor, se reintenta una vez: ${episodeUrl.slice(0, 70)}`);
    await new Promise((ok) => setTimeout(ok, 1500));
    html = await _get(episodeUrl);
  }
  // Sigue sin página de episodio (el sitio no contestó a tiempo, está caído o
  // devolvió un error dos veces): se corta acá con un error claro, que la app
  // muestra como «el sitio no respondió», en vez de seguir y ofrecer la página
  // de error como si fuera un vídeo.
  if (!esEpisodio(html)) {
    throw new Error('JKAnime no respondió: el sitio puede estar caído o muy lento');
  }

  // Los VOE y Filemoon de este episodio que ya no existen: se miran YA, en paralelo con
  // Desu, para no sumarle espera a abrir el episodio. Ver `_servidoresBorrados`.
  const chequeoDeBorrados = _servidoresBorrados(html, episodeUrl);

  // Servidores SUB propios de JKAnime (Desu/Magi) — nunca viven en el array
  // `servers` de abajo, así que se resuelven aparte y siempre se intentan,
  // pase lo que pase con ese array (incluso si no existe o viene vacío).
  // Fuera Magi (el mismo vídeo que Desu, 153 de 153 medidos) y las
  // direcciones relativas (`/jkokru.php`: el OK.ru propio da 404 en el sitio).
  const subEntries = _parseJkSubServers(html).filter(
    (e) => e.name.toLowerCase() !== 'magi' && /^https?:\/\//.test(e.iframeSrc),
  );
  // Desu siempre primero: es el servidor default del propio sitio y el más
  // confiable — garantiza que sea streams[0] (X-Primary-Server) sin depender
  // del orden en que la página lo liste.
  subEntries.sort((a, b) => {
    const aDesu = a.name.toLowerCase() === 'desu' ? 0 : 1;
    const bDesu = b.name.toLowerCase() === 'desu' ? 0 : 1;
    return aDesu - bDesu;
  });
  const subResolved = await Promise.all(
    subEntries.map(e =>
      _withTimeout(
        _resolveJkInternalPlayer(e.iframeSrc, episodeUrl, e.name),
        _SERVER_TIMEOUT,
        // Sin navegador de respaldo, la página cruda del reproductor no se
        // puede abrir: si no llegó a tiempo, no se ofrece.
        () => null,
      ),
    ),
  );
  // Sin repetidos: en algunos episodios viejos la página trae el mismo iframe
  // dos veces (visto en One Piece 100: Desu y Magi salían dos veces, con la
  // misma dirección), y el usuario veía dos botones idénticos.
  const yaVistos = new Set<string>();
  const subStreams = subResolved
    .filter((s): s is PrismStream => s !== null)
    .filter((s) => {
      // Por la dirección: dos botones con el mismo archivo son uno solo.
      const clave = s.url;
      if (yaVistos.has(clave)) return false;
      yaVistos.add(clave);
      return true;
    });

  const m =
    /(?:var|let|const)\s+servers\s*=\s*(\[[\s\S]*?\]);/.exec(html) ||
    /(?:var|let|const)\s+video\s*=\s*(\[[\s\S]*?\]);/.exec(html);

  if (!m) {
    return { streams: subStreams, pageUrl: episodeUrl };
  }

  let servers: JKServer[];
  try {
    servers = JSON.parse(m[1]) as JKServer[];
  } catch {
    return { streams: subStreams, pageUrl: episodeUrl };
  }

  if (!Array.isArray(servers) || servers.length === 0) {
    return { streams: subStreams, pageUrl: episodeUrl };
  }

  // SUB primero, luego LAT, luego CAST
  servers.sort((a, b) => (a.lang || 0) - (b.lang || 0));

  // NO resolver estos servidores acá: Desu (arriba) ya es el default y carga
  // solo, así que el resto se deja crudo/sin resolver (sin red, instantáneo)
  // — switchServer() en la app ya pide la resolución real on-demand cuando
  // el usuario elige uno de estos a mano, así que resolverlos acá de nuevo
  // sería trabajo duplicado y lo único que logra es demorar el arranque.
  const resolved = servers
    .map(s => _rawServerStream(s))
    .filter((s): s is PrismStream => s !== null);

  // ── Solo los seis servidores activos, y ninguno más ─────────────────────
  //
  // Pedido explícito (2026-09-18): Desu, Magi, Streamwish, VOE, Vidhide y
  // Filemoon — "no más, no menos". El sitio sigue mandando otros botones
  // (Mixdrop, Mp4upload, Streamtape, Mega, Doodstream, Mediafire...) que ya
  // no se ofrecen; por qué sale cada uno está en el historial de git de
  // esta función, no acá.
  //
  // Es una lista de LOS QUE SÍ, no de los que no: Mixdrop cambia de dominio
  // seguido (`mdbekjwqa.pw`, `mdy48tn97.com`...) y una lista de excluidos
  // por texto de la URL se le escapaba cada vez que rotaba. Con la de
  // permitidos, cualquier botón nuevo que el sitio sume mañana queda afuera
  // solo, hasta que alguien lo agregue a propósito en `servidores/`.
  //
  // Pasa el que es de un host conocido (`fichaDe`) O el que trae el nombre
  // de uno de los seis en el botón: así no se pierde uno válido si su sitio
  // cambia de dominio pero el botón sigue llamándose igual.
  // Y sin los VOE y Filemoon cuyo vídeo fue borrado (ver `_servidoresBorrados`).
  const borrados = await chequeoDeBorrados;
  const usable = resolved.filter((s) => {
    if (borrados.has(s.url ?? '')) return false;
    const boton = (s.quality ?? '').toLowerCase().replace(/\s+(lat|cast)$/, '').trim();
    return fichaDe(s.url ?? '') !== null || SERVIDORES.some((f) => f.boton.toLowerCase() === boton);
  });

  // Direct streams (mp4/m3u8) antes que embeds crudos
  const direct = usable.filter(s => _isDirect(s.url));
  const embeds = usable.filter(s => !_isDirect(s.url));

  // SUB (Desu/Magi, resueltos arriba) primero — es lo que la página muestra
  // por default — luego LAT directos, luego embeds sin resolver.
  // Del mejor al peor (medido 2026-09-30): Filemoon (100 %, hasta 1080p)
  // antes que VOE (tope 720p, vídeos borrados en lo viejo). SUB antes que LAT.
  const orden = (s: PrismStream): number => {
    const q = (s.quality ?? '').toLowerCase();
    const lat = /\b(lat|cast)$/.test(q) ? 10 : 0;
    const host = q.startsWith('filemoon') ? 0 : q.startsWith('voe') ? 1 : 2;
    return lat + host;
  };
  const streams = [...subStreams, ...direct, ...embeds.sort((a, b) => orden(a) - orden(b))];

  // Sin ningún servidor: el reproductor propio del sitio («JK»), que en
  // algunos episodios es lo único que hay (medido: listas de servidores
  // vacías y solo `jkplayer/jk`). Si su archivo fue borrado, el reproductor
  // de la app lo dice al intentar abrirlo.
  if (!streams.length) {
    const jk = await _reproductorJk(html, episodeUrl);
    if (jk) return { streams: [jk], pageUrl: episodeUrl };
  }

  // Sin nada: la página del episodio no trae servidores. El motivo llega a
  // la app, que lo dice como algo del sitio y no de la app.
  // Si los únicos que había eran vídeos borrados, se dice eso: es del sitio.
  if (!streams.length) {
    const soloBorrados = resolved.length > 0 && resolved.every((s) => borrados.has(s.url ?? ''));
    return { streams, pageUrl: episodeUrl, reason: soloBorrados ? 'videos_borrados' : 'sin_servidores' };
  }
  return { streams, pageUrl: episodeUrl };
}

// ─── Resolvers con dio (_get) ─────────────────────────────────────────────────

// Dispatcher unificado: usa _get (dio) primero para embed externos.
// Llamado desde el fast-path de watch() cuando switchServer envía una URL de embed.
async function _resolveEmbedDio(
  name: string,
  url: string,
  referer: string,
): Promise<PrismStream | null> {
  // Todo el enrutado por host vive ahora en `servidores/`: una carpeta por
  // servidor, con su resolver y lo que se midio de el. Aca solo se le pega la
  // etiqueta que ve el usuario.
  const res = await resolverServidor(url, referer);
  if (res && res.url) return { url: res.url, quality: name, headers: res.headers };
  return null;
}

// Los resolvers por servidor se mudaron a `servidores/`, una carpeta cada uno,
// con lo que se midio arriba de todo. Lo que sigue aca es solo el armado de la
// lista de servidores del episodio, que es propio de este sitio.

// ─── Servidores SUB propios de JKAnime (Desu/Magi vía jkplayer interno) ────────
//
// Estos NO viven en el array `servers` (ese solo trae el grupo LAT en la
// mayoría de episodios). Son asignaciones sueltas tipo:
//   video[0] = '<iframe ... src="https://jkanime.net/jkplayer/um?e=...&t=...">...';
// correlacionadas con el nombre del servidor via los botones:
//   <a id="btn-show-0" data-id="0" class="servers ...">Desu</a>
// El iframe apunta al REPRODUCTOR PROPIO de JKAnime (dominio jkdesa.com/DPlayer),
// no a un host externo — adentro, la URL real del .m3u8 está ofuscada en un
// atob('base64...') (con un bloque viejo comentado que NO hay que usar).

interface _JkSubEntry {
  index: number;
  name: string;
  iframeSrc: string;
}

/**
 * El reproductor propio del sitio para episodios sin otros servidores:
 * `jkplayer/jk?u=stream/jkmedia/…` → su página trae `url: 'https://jkplayers.com/stream/…'`,
 * que redirige al archivo. mpv sigue la redirección solo.
 */
async function _reproductorJk(html: string, episodeUrl: string): Promise<PrismStream | null> {
  const iframe = /src="(https:\/\/jkanime\.net\/jkplayer\/jk\?u=[^"]+)"/.exec(html)?.[1];
  if (!iframe) return null;
  const pagina = await pedir(iframe, episodeUrl);
  const url = pagina ? /url:\s*'(https:\/\/jkplayers\.com\/stream\/[^']+)'/.exec(pagina)?.[1] : undefined;
  if (!url) return null;
  return { url, quality: 'JK', headers: { Referer: `${BASE}/` }, nativo: true };
}

function _parseJkSubServers(html: string): _JkSubEntry[] {
  const nameByIndex: Record<number, string> = {};
  const btnRe = /<a\s+id="btn-show-(\d+)"\s+data-id="\d+"\s+class="servers[^"]*"[^>]*>([^<]+)<\/a>/g;
  for (const bm of html.matchAll(btnRe)) {
    nameByIndex[parseInt(bm[1], 10)] = bm[2].trim();
  }

  const entries: _JkSubEntry[] = [];
  const videoRe = /video\[(\d+)\]\s*=\s*'<iframe[^']*?\ssrc="([^"]+)"/g;
  for (const vm of html.matchAll(videoRe)) {
    const idx = parseInt(vm[1], 10);
    entries.push({ index: idx, name: nameByIndex[idx] || `Sub ${idx + 1}`, iframeSrc: vm[2] });
  }
  return entries;
}

async function _resolveJkInternalPlayer(
  iframeSrc: string,
  referer: string,
  label: string,
): Promise<PrismStream | null> {
  const res = await resolverReproductorPropio(iframeSrc, referer || `${BASE}/`);
  if (!res) return null;
  // Desu y Magi salen de aca ya resueltos, marcados como nativos: se midio que
  // reproducen (206 application/vnd.apple.mpegurl) en todos los episodios
  // probados.
  return { url: res.url, quality: label, headers: res.headers, nativo: true };
}

// Desempaqueta eval(function(p,a,c,k,e,d){...}) de Dean Edwards
function _unpackEval(html: string): string {
  let out = '';
  const re = /eval\(function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\.split\('\|'\)[^)]*\)\)/g;
  for (const m of html.matchAll(re)) {
    const inner = /\}\s*\(\s*'(.*?)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'(.*?)'\.split\('\|'\)/s.exec(m[0]);
    if (!inner) continue;
    let payload = inner[1];
    const radix = parseInt(inner[2], 10);
    const count = parseInt(inner[3], 10);
    const words = inner[4].split('|');
    payload = payload.split("\\'").join("'");
    const enc = (n: number): string =>
      (n < radix ? '' : enc(Math.floor(n / radix))) +
      ((n = n % radix) > 35 ? String.fromCharCode(n + 29) : n.toString(36));
    const dict: Record<string, string> = {};
    for (let i = count - 1; i >= 0; i--) dict[enc(i)] = words[i] || enc(i);
    out += '\n' + payload.replace(/\b\w+\b/g, (w) => dict[w] ?? w);
  }
  return out;
}

// ─── Helpers generales ───────────────────────────────────────────────────────

function _isDirect(url: string): boolean {
  const u = url.toLowerCase();
  return u.indexOf('.m3u8') !== -1 || u.indexOf('.mp4') !== -1 ||
    u.indexOf('.mkv') !== -1 || u.indexOf('.ts') !== -1;
}

function _resolveRedirect(url: string): string {
  if (url.indexOf('/jksw.php') !== -1) {
    const id = _urlParam(url, 'u');
    return id ? `https://sfastwish.com/e/${id}` : url;
  }
  if (url.indexOf('/jk.php') !== -1) {
    const path = _urlParam(url, 'u');
    return path ? `${BASE}/${path}` : url;
  }
  return url;
}

function _urlParam(url: string, name: string): string {
  const re = new RegExp('[?&]' + name + '=([^&#]+)');
  const m = re.exec(url);
  return m ? decodeURIComponent(m[1]) : '';
}

// Base64 decode puro sin atob (para QuickJS)
function _b64decode(s: string): string {
  const T = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let r = '';
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  s = s.replace(/[^A-Za-z0-9+/]/g, '');
  for (let i = 0; i < s.length; i += 4) {
    const a = T.indexOf(s[i]);
    const b = T.indexOf(s[i + 1]);
    const c = T.indexOf(s[i + 2]);
    const d = T.indexOf(s[i + 3]);
    if (a < 0 || b < 0) break;
    r += String.fromCharCode((a << 2) | (b >> 4));
    if (c >= 0) r += String.fromCharCode(((b & 15) << 4) | (c >> 2));
    if (d >= 0) r += String.fromCharCode(((c & 3) << 6) | d);
  }
  return r;
}

function _guessServerName(url: string): string {
  const u = url.toLowerCase();
  if (u.indexOf('voe') !== -1) return 'Voe';
  if (u.indexOf('streamwish') !== -1 || u.indexOf('sfastwish') !== -1 ||
      u.indexOf('wishfast') !== -1 || u.indexOf('vidhide') !== -1) return 'Streamwish';
  if (u.indexOf('filemoon') !== -1 || u.indexOf('moonplayer') !== -1) return 'Filemoon';
  return 'Embed';
}

function _toSlug(url: string): string {
  const limpio =
    url.indexOf('http') !== 0
      ? url.replace(/\/+$/, '')
      : url.replace(/^https?:\/\/jkanime\.net\//, '').replace(/\/+$/, '');
  // ── Si viene un EPISODIO, se queda la serie ─────────────────────────────
  //
  // La programacion de la portada enlaza a `/<slug>/<n>/` — el numero de
  // episodio es un segmento de ruta propio, no parte del nombre. Asi que
  // quitarlo es estructural y no una suposicion sobre el titulo: una serie
  // cuyo nombre termine en numero no se rompe, porque ese numero va dentro del
  // mismo segmento y no en uno aparte.
  return limpio.replace(/\/\d+$/, '');
}

const _NAV_SLUGS = new Set([
  'genero','directorio','buscar','ajax','tag','temporada',
  'anime','ver','episodio','wp-content','wp-includes',
  // páginas de categoría de jkanime (no son animes)
  'serie','pelicula','especial','ova','ona','music','peli','especiales','cortos',
]);

function _isNavSlug(s: string): boolean {
  return !s || s.length < 3 || _NAV_SLUGS.has(s) || /[?&#]/.test(s);
}

// Extrae el primer segmento de un path tipo "slug" o "slug/23" → "slug"
function _firstSegment(path: string): string {
  return path.split('/')[0];
}

function _parseCards(html: string): PrismItem[] {
  const items: PrismItem[] = [];
  if (!html) return items;

  const seen = new Set<string>();

  // ── Estrategia A: img.card-img-top (home page — recientes) ───────────────
  const imgRe = /<img\b[^>]*>/gi;
  let imgM: RegExpExecArray | null;
  while ((imgM = imgRe.exec(html)) !== null) {
    const tag = imgM[0];
    if (tag.indexOf('card-img-top') === -1) continue;

    // Cover: data-animepic > data-setbg (jkanime) > data-src > src
    // jkanime usa <div data-setbg="URL"> en lugar de <img src="URL">;
    // buscamos en ±500 chars alrededor del <img>
    const setbgNearM = /\bdata-setbg=["'](https?:\/\/[^"']{10,})["']/i.exec(
      html.slice(Math.max(0, imgM.index - 200), imgM.index + tag.length + 500),
    );
    const animePicM = /\bdata-animepic=["']([^"']+)["']/i.exec(tag);
    const dataSrcM  = /\bdata-src=["']([^"']+)["']/i.exec(tag);
    const srcM      = /\bsrc=["']([^"']+)["']/i.exec(tag);
    const srcVal    = srcM && srcM[1] && !/data:image|\.gif$|placeholder/i.test(srcM[1]) ? srcM[1] : '';
    const cover = (setbgNearM && setbgNearM[1]) ||
                  (animePicM  && animePicM[1])   ||
                  (dataSrcM   && dataSrcM[1])    ||
                  srcVal;

    // Slug: buscar el ÚLTIMO href de anime (no de categoría) en los 700 chars
    // antes de la imagen. El más cercano = el del <a> que envuelve este card.
    // Hasta 300 caracteres: con 80, los títulos japoneses largos (medido
    // 2026-12-24: 7 de 12 en «tsuihou», de hasta 230) no salían en la búsqueda.
    const pos = imgM.index;
    const beforeImg = html.slice(Math.max(0, pos - 700), pos);
    const allHrefs = [...beforeImg.matchAll(/href=["']https?:\/\/jkanime\.net\/([a-z0-9][a-z0-9-]{1,300}(?:\/\d+)?)\/["']/gi)];
    // Filtrar slugs de navegación/categoría y tomar el último válido
    const validHrefs = allHrefs.filter(m => !_isNavSlug(_firstSegment(m[1])));
    if (validHrefs.length === 0) continue;
    const hrefM = validHrefs[validHrefs.length - 1];
    const slug = _firstSegment(hrefM[1]);
    if (seen.has(slug)) continue;
    seen.add(slug);

    // Título: alt del img > heading/link en los 500 chars después del img > slug
    let title = '';
    const altM = /\balt=["']([^"']{2,})["']/i.exec(tag);
    if (altM && altM[1].trim().length > 1) {
      title = altM[1].trim();
    } else {
      const afterImg = html.slice(pos + tag.length, pos + tag.length + 500);
      // <h4/5/6><a href="...">TÍTULO</a></h4/5/6>
      const hLinkM = /<h[4-6][^>]*>\s*<a[^>]*>([^<]{2,300})<\/a>/i.exec(afterImg);
      // <h4/5/6>TÍTULO</h4/5/6>
      const hPlainM = /<h[4-6][^>]*>([^<]{2,300})<\/h[4-6]>/i.exec(afterImg);
      // class="card-title" o "anime-title"
      const cardTitleM = /class="[^"]*(?:card-title|anime-title)[^"]*"[^>]*>([^<]{2,300})</i.exec(afterImg);
      title = (hLinkM  && hLinkM[1].trim())  ||
              (hPlainM && hPlainM[1].trim())  ||
              (cardTitleM && cardTitleM[1].trim()) ||
              slug.replace(/-/g, ' ');
    }

    items.push({ title: decodeEntities(title), url: slug, cover });
  }

  // ── Estrategia B: resultados de búsqueda y directorio (estructura diferente) ────
  // Soporta hrefs absolutos (https://jkanime.net/slug/) Y relativos (/slug/)
  // ya que el directorio usa rutas relativas mientras la búsqueda usa absolutas.
  if (items.length === 0) {
    const hrefRe = /href=["'](?:https?:\/\/jkanime\.net)?\/([a-z0-9][a-z0-9-]{1,300})\/["']/gi;
    let hrefMatch: RegExpExecArray | null;
    while ((hrefMatch = hrefRe.exec(html)) !== null) {
      const slug = hrefMatch[1];
      if (_isNavSlug(slug)) continue;
      if (seen.has(slug)) continue;

      const pos = hrefMatch.index;
      // Ventana ajustada: 600 antes + 800 después (evita capturar otro card)
      const ctx = html.slice(Math.max(0, pos - 600), pos + 800);

      // Imagen: jkanime usa <div data-setbg="URL"> para el poster (no <img>)
      // También intentamos <img> con atributos lazy-load como fallback.
      let cover = '';

      // 1) data-setbg (patrón principal de jkanime)
      const setbgM = /\bdata-setbg=["'](https?:\/\/[^"']{10,})["']/i.exec(ctx);
      if (setbgM) {
        cover = setbgM[1];
      }

      // 2) background-image inline (misma info que data-setbg, usada cuando JS la aplica)
      if (!cover) {
        const bgM = /background-image:\s*url\(['"]?(https?:\/\/[^'")\s]{10,})['"]?\)/i.exec(ctx);
        if (bgM) cover = bgM[1];
      }

      // 3) Fallback <img> con atributos lazy-load
      if (!cover) {
        const imgCtxRe = /<img\b[^>]*>/gi;
        let imgCtxM: RegExpExecArray | null;
        while ((imgCtxM = imgCtxRe.exec(ctx)) !== null) {
          const t = imgCtxM[0];
          const s = /\b(?:data-lazy-src|data-lazy|data-original|data-src|src)=["']([^"']{20,})["']/i.exec(t);
          if (s && !/\.gif$|data:image|\.js$|\.css$|\.svg$|logo|icon|sprite/i.test(s[1])) {
            cover = s[1];
            break;
          }
        }
      }

      // Título: alt de imagen real > texto del link > headings > slug humanizado
      // OJO: usar SOLO contexto hacia adelante (desde `pos`) acá. El `ctx` de
      // arriba mira 600 chars hacia atrás para encontrar la portada (que a
      // veces precede al href) — pero para el título eso reengancha el
      // heading/card ANTERIOR (o el título de la página en el primer card),
      // dejando cada anime con el título del que viene después.
      // 1200, no 800: jkanime repite el mismo href para la imagen y para el
      // <h5><a>título</a></h5> del card, y ese segundo href (con el título
      // real) puede aparecer a ~800 chars del primero — con 800 la ventana
      // cortaba el <h5> a la mitad y nunca llegaba a leer el título.
      // Y crece con la dirección: la tarjeta la repite cuatro veces (dos
      // enlaces, `data-setbg` y `background-image`), así que con un título
      // largo (hasta 230 caracteres, medido 2026-12-24) el <h5> queda más allá
      // de los 1200 y se mostraba la dirección en minúsculas en vez del título.
      const titleCtx = html.slice(pos, pos + 1200 + slug.length * 4);
      let title = '';
      // 1) alt de la imagen (si no es decorativo)
      const altM = /<img\b[^>]*\balt=["']([^"']{2,300})["'][^>]*>/i.exec(titleCtx);
      if (altM && !/logo|icon|banner|avatar/i.test(altM[1])) title = altM[1].trim();
      // 2) texto directamente dentro del <a href="...slug...">TEXTO</a>
      if (!title) {
        const linkEndCtx = html.slice(pos, pos + hrefMatch[0].length + 300);
        const linkTextM = /href=["'][^"']+["'][^>]*>([^<]{2,300})</i.exec(linkEndCtx);
        if (linkTextM) title = linkTextM[1].trim().replace(/\s+/g, ' ');
      }
      // 3) headings y spans de título en el contexto
      if (!title) {
        // <h4/5/6><a>TÍTULO</a> — estructura más común en jkanime
        const hLinkM = /<h[4-6][^>]*>\s*<a[^>]*>([^<]{2,300})<\/a>/i.exec(titleCtx);
        const hPlainM = /<h[2-6][^>]*>([^<]{2,300})<\/h[2-6]>/i.exec(titleCtx);
        const spanM = /class="[^"]*(?:title|name|anime)[^"]*"[^>]*>([^<]{2,300})</i.exec(titleCtx);
        title = (hLinkM  && hLinkM[1].trim())  ||
                (hPlainM && hPlainM[1].trim())  ||
                (spanM   && spanM[1].trim())    ||
                slug.replace(/-/g, ' ');
      }

      // Solo incluir si tiene imagen — filtra enlaces de navegación falsos positivos
      if (!cover) continue;
      seen.add(slug);
      items.push({ title: decodeEntities(title), url: slug, cover });
    }
  }

  return items;
}
