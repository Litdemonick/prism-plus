import { opcionesDeGenero, variantesDe } from './generos';
import { fichaDe, resolverServidor, SERVIDORES, type Servidor } from './servidores';
import type {
  PrismDetail,
  PrismItem,
  PrismMangaWatch,
  PrismWatch,
  PrismStream,
  PrismEpisode,
  ContentStatus,
} from '../../sdk/types';
import { elegidos } from '../../sdk/varios';
import { porPaginas } from '../../sdk/por_paginas';
import { conTodos, type Fuente } from './varios_generos';

declare function sendMessage(channel: string, data: string): Promise<string>;

const BASE = 'https://www.shademanga.com';
const HOST = 'shademanga.com';

async function _get(url: string): Promise<any> {
  const raw = await sendMessage(
    'request',
    JSON.stringify([url, { method: 'get', headers: { Referer: `${BASE}/` } }]),
  );
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function _splitGenres(g?: string | null): string[] | undefined {
  if (!g) return undefined;
  const list = g.split(',').map((s) => s.trim()).filter(Boolean);
  return list.length > 0 ? list : undefined;
}

// ─── Manga — API real (/api/series-locales/*), confirmada en vivo — sin
// scraping de HTML, catálogo/búsqueda/detalle/páginas del capítulo son todas
// llamadas JSON directas. Cada extensión "mixed" declara type: 'manga' o
// 'bangumi' por ítem (PrismItem.type para catálogo, PrismDetail.type para el
// detalle) — PrismHub no puede saberlo por sí solo porque la extensión entera
// tiene un único ExtensionType fijo en su manifest (ver ExtensionUtils.
// resolveType() del lado de la app).

interface _MangaListItem {
  id: number;
  // Único para las DOS fuentes (ver abajo) — se usa para deduplicar, porque
  // `id` NO sirve: los ítems externos vienen todos con id 0.
  publicId?: string;
  titulo: string;
  descripcion?: string;
  generos?: string;
  portadaUrl?: string;
  esMayorDeEdad?: boolean;
  puntuacion?: number | null;
  // La sección +18 mezcla DOS fuentes (confirmado con la API: de 931 ítems del
  // dump de adultos, 157 son locales y 774 externos):
  //   - locales    -> fuente:"local", id real, smId null   -> /serie/local/{id}
  //   - externos   -> fuente:"smhentai", externo:true, id 0, smId numérico
  //                   -> /adultos/manga/o/{smId} (ruta real del sitio)
  // Antes esto no se distinguía: se armaba /serie/local/0 para todos los
  // externos, así que el 83% del catálogo +18 quedaba con una URL rota y,
  // además, colapsaba en un solo ítem al deduplicar por id.
  externo?: boolean;
  smId?: number | null;
  fuente?: string;
}

function _mangaUrl(id: number): string {
  return `${BASE}/serie/local/${id}`;
}

// Ítem externo (oneshot de smhentai). Misma ruta que usa la web del sitio,
// así que la URL también abre bien en un navegador.
function _extMangaUrl(smId: number): string {
  return `${BASE}/adultos/manga/o/${smId}`;
}

function _extSmIdFromUrl(url: string): number | null {
  const m = /\/adultos\/manga\/o\/(\d+)/.exec(url);
  return m ? parseInt(m[1], 10) : null;
}

function _isExternal(m: _MangaListItem): boolean {
  return (m.externo === true || m.fuente === 'smhentai') && !!m.smId;
}

// Clave de deduplicación: publicId cuando está (único en ambas fuentes), y si
// no, algo estable según el tipo. Nunca `id` solo: los externos comparten id 0.
function _mangaDedupeKey(m: _MangaListItem): string {
  if (m.publicId) return m.publicId;
  if (_isExternal(m)) return `ext:${m.smId}`;
  return `local:${m.id}`;
}

function _mangaChapterUrl(seriesId: number, chapterId: number): string {
  return `${BASE}/serie/local/${seriesId}/capitulo/${chapterId}`;
}

function _mangaItemToPrismItem(m: _MangaListItem): PrismItem {
  const rating = typeof m.puntuacion === 'number' && m.puntuacion > 0 ? m.puntuacion : undefined;
  return {
    title: m.titulo,
    url: _isExternal(m) ? _extMangaUrl(m.smId!) : _mangaUrl(m.id),
    cover: m.portadaUrl,
    description: m.descripcion,
    tags: _splitGenres(m.generos),
    rating,
    type: 'manga',
  };
}

async function _latestManga(page: number): Promise<PrismItem[]> {
  const json = await _get(`${BASE}/api/series-locales/populares?page=${page}`);
  if (!json || typeof json === 'string') return [];
  const items: _MangaListItem[] = json.items ?? [];
  return items.filter((m) => !m.esMayorDeEdad).map(_mangaItemToPrismItem);
}

// "Novedades" ordena por capítulo subido (no por serie) — confirmado en
// vivo que /capitulos/recientes SÍ pagina de verdad (a diferencia de
// /novedades-recientes, que solo acepta un límite fijo sin page real).
// Cada entrada es un capítulo, no una serie — se dedupea por serie.id
// quedándose con el capítulo más nuevo de cada una, y se usa el número de
// capítulo como PrismItem.update (mismo campo que "Cap. X" en otras
// extensiones de este repo).
interface _RecentChapterApi {
  numeroCapitulo: number;
  serie: _MangaListItem;
}

// Medido (2026-10-27): el sitio guarda solo sus últimos ~96 capítulos, y
// varios son de la misma obra. De a 20 por página quedaban unas 9 obras en la
// primera y 0 desde la sexta; una obra podía repetirse entre páginas. De a 100
// salen las ~41 obras distintas de una vez (y si algún día guarda más, la
// página 2 sigue con las que vienen).
const _NOVEDADES_POR_PAGINA = 100;

async function _mangaNovedades(page: number, includeAdult: boolean): Promise<PrismItem[]> {
  const json = await _get(
    `${BASE}/api/series-locales/capitulos/recientes?page=${page}&pageSize=${_NOVEDADES_POR_PAGINA}`,
  );
  const items: _RecentChapterApi[] = json?.items ?? [];
  const seen = new Set<number>();
  const out: PrismItem[] = [];
  for (const it of items) {
    if (!it.serie || seen.has(it.serie.id)) continue;
    if (!includeAdult && it.serie.esMayorDeEdad) continue;
    seen.add(it.serie.id);
    const item = _mangaItemToPrismItem(it.serie);
    item.update = `Cap. ${it.numeroCapitulo}`;
    out.push(item);
  }
  return out;
}

let _mangaGenresCache: string[] | null = null;

async function _fetchMangaGenres(): Promise<string[]> {
  if (_mangaGenresCache) return _mangaGenresCache;
  const json = await _get(`${BASE}/api/series-locales/generos`);
  if (!Array.isArray(json)) return [];
  _mangaGenresCache = json.map((g: { nombre?: string }) => g.nombre).filter((n): n is string => !!n);
  return _mangaGenresCache;
}

async function _mangaByGenero(genero: string, page: number, includeAdult: boolean): Promise<PrismItem[]> {
  const url =
    `${BASE}/api/series-locales?genero=${encodeURIComponent(genero)}` +
    `&page=${page}&pageSize=20&includeAdult=${includeAdult}`;
  const json = await _get(url);
  const items: _MangaListItem[] = Array.isArray(json) ? json : (json?.items ?? []);
  return items.filter((m) => includeAdult || !m.esMayorDeEdad).map(_mangaItemToPrismItem);
}

async function _searchManga(keyword: string, includeAdult: boolean): Promise<PrismItem[]> {
  const url =
    `${BASE}/api/series-locales/search-candidates?q=${encodeURIComponent(keyword)}` +
    `&take=20&includeAdult=${includeAdult}`;
  const json = await _get(url);
  if (!Array.isArray(json)) return [];
  const items = json as _MangaListItem[];
  return (includeAdult ? items : items.filter((m) => !m.esMayorDeEdad)).map(_mangaItemToPrismItem);
}

// El endpoint dedicado de adultos (/api/series-locales/adultos) declara
// total=47606 / totalPages=1984, pero NO se puede paginar: ignora `page`
// (siempre responde page:1) y su cursor `p=<pageToken>` se traba — el
// `next` que devuelve la página 2 es el mismo token que se le mandó, así
// que la cadena no avanza (verificado en vivo con curl, con el Referer de
// su propio catálogo, siguiendo los tokens tal cual y también armándolos a
// mano: base64 de {"lo":N,"so":N}). Es un bug del servidor de ellos.
// Su /adultos/home tampoco pagina: un solo dump agrupado (~147 ítems).
//
// La vía que SÍ pagina de verdad es el listado general con el flag de
// adultos: /api/series-locales?genero=X&page=N&pageSize=100&includeAdult=true
// (verificado: género "Hentai" da 94 ítems +18 en la página 1, 53 en la 2 y
// 18 en la 3, y ahí se termina). Así que el listado +18 se arma recorriendo
// los géneros para adultos en paralelo, quedándose solo con lo marcado
// esMayorDeEdad y deduplicando por id. Con esto la Zona +18 deja de
// quedarse en ~147 ítems sin más datos y llega a miles, con paginación real.
// Elegidos midiendo el rendimiento real de cada uno (ítems +18 en su página
// 1, con pageSize=100): Hentai 94, Ecchi 78, Adult 83, Erotica 85, Full
// Color 40, Smut 25, Doujinshi. Se dejaron afuera los que casi no aportaban
// (Yaoi 9, Manhwa 10, Yuri 19, Webtoon 6) y Futanari, que no existe como
// género en este endpoint (devuelve 0) — cada género de más es un pedido más
// por página, y el puente JS de PrismHub los procesa de a uno.
const _ADULT_MANGA_GENRES = [
  'Hentai',
  'Adult',
  'Erotica',
  'Ecchi',
  'Smut',
  'Doujinshi',
  'Full Color',
];

async function _mangaAdultByGenrePage(genero: string, page: number): Promise<_MangaListItem[]> {
  const url =
    `${BASE}/api/series-locales?genero=${encodeURIComponent(genero)}` +
    `&page=${page}&pageSize=100&includeAdult=true`;
  const json = await _get(url);
  const items: _MangaListItem[] = Array.isArray(json) ? json : (json?.items ?? []);
  return items.filter((m) => m.esMayorDeEdad);
}

async function _latestMangaAdult(page: number): Promise<PrismItem[]> {
  const lists = await Promise.all(
    _ADULT_MANGA_GENRES.map((g) =>
      _mangaAdultByGenrePage(g, page).catch(() => [] as _MangaListItem[]),
    ),
  );

  // Dedupe por publicId, NO por id: los ítems externos vienen TODOS con id 0
  // (774 de los 931 del dump de adultos), así que deduplicar por id los
  // colapsaba en uno solo y se perdía el 83% del catálogo +18 — la causa real
  // de "sale contenido pero no está todo", reportado en vivo.
  const seen = new Set<string>();
  const items: _MangaListItem[] = [];

  // La página 1 suma además el dump curado de /adultos/home (lo que se
  // mostraba antes) para no perder nada de lo que ya se veía ahí.
  if (page === 1) {
    try {
      const json = await _get(`${BASE}/api/series-locales/adultos/home`);
      if (json && typeof json !== 'string') {
        const secciones: { items?: _MangaListItem[] }[] = json.secciones ?? [];
        for (const s of secciones) {
          for (const it of s.items ?? []) {
            const key = _mangaDedupeKey(it);
            if (seen.has(key)) continue;
            seen.add(key);
            items.push(it);
          }
        }
      }
    } catch {}
  }

  for (const list of lists) {
    for (const it of list) {
      const key = _mangaDedupeKey(it);
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(it);
    }
  }
  return items.map(_mangaItemToPrismItem);
}

function _mapMangaStatus(estado?: string): ContentStatus | undefined {
  if (!estado) return undefined;
  const s = estado.toLowerCase();
  if (s.indexOf('curso') !== -1) return 'ongoing';
  if (s.indexOf('complet') !== -1) return 'completed';
  if (s.indexOf('pausa') !== -1 || s.indexOf('hiatus') !== -1) return 'hiatus';
  return undefined;
}

interface _MangaChapter {
  id: number;
  numeroCapitulo: number;
  titulo?: string | null;
  visible?: boolean;
}

interface _MangaDetailApi {
  id: number;
  titulo: string;
  descripcion?: string;
  portadaUrl?: string;
  generos?: string;
  puntuacion?: number | null;
  estado?: string;
  capitulos: _MangaChapter[];
}

async function _mangaDetail(id: number): Promise<PrismDetail> {
  const json: _MangaDetailApi = await _get(`${BASE}/api/series-locales/${id}`);
  const episodes: PrismEpisode[] = (json.capitulos ?? [])
    .filter((c) => c.visible !== false)
    .slice()
    .sort((a, b) => a.numeroCapitulo - b.numeroCapitulo)
    .map((c) => ({
      title: c.titulo ? `Cap. ${c.numeroCapitulo}: ${c.titulo}` : `Capítulo ${c.numeroCapitulo}`,
      url: _mangaChapterUrl(id, c.id),
      number: c.numeroCapitulo,
    }));

  const rating = typeof json.puntuacion === 'number' && json.puntuacion > 0 ? json.puntuacion : undefined;

  return {
    title: json.titulo,
    cover: json.portadaUrl,
    description: json.descripcion,
    genres: _splitGenres(json.generos),
    episodes,
    rating,
    status: _mapMangaStatus(json.estado),
    type: 'manga',
  };
}

async function _watchChapter(seriesId: string, chapterId: string): Promise<PrismMangaWatch> {
  const json = await _get(
    `${BASE}/api/series-locales/${seriesId}/capitulos/${chapterId}/paginas`,
  );
  const paginas: string[] = json?.paginas ?? [];
  return { urls: paginas };
}

// ─── Anime — API real (/api/anime/*), confirmada en vivo por separado de la
// de manga (no comparten prefijo). Servidores por episodio: en la práctica la
// mayoría son mp4upload/yourupload (resolver ya existente en el SDK
// compartido) — solo un puñado ("HD", player.zilla-networks.com) es una SPA
// sin datos estáticos, cae al WebView fallback como cualquier otro
// proveedor no resoluble.

interface _AnimeListItem {
  token: string;
  titulo: string;
  generos?: string;
  puntuacion?: number | null;
  esMayorDeEdad?: boolean;
  portadaUrl: string;
}

function _animeUrl(token: string): string {
  return `${BASE}/anime/${token}`;
}

function _animeEpisodeUrl(token: string, numero: number): string {
  return `${BASE}/anime/${token}/${numero}`;
}

function _animeAssetUrl(u: string): string {
  return u.indexOf('http') === 0 ? u : `${BASE}${u}`;
}

function _animeItemToPrismItem(a: _AnimeListItem): PrismItem {
  const rating = typeof a.puntuacion === 'number' && a.puntuacion > 0 ? a.puntuacion : undefined;
  return {
    title: a.titulo,
    url: _animeUrl(a.token),
    cover: _animeAssetUrl(a.portadaUrl),
    tags: _splitGenres(a.generos),
    rating,
    type: 'anime',
  };
}

async function _latestAnime(page: number): Promise<PrismItem[]> {
  const json = await _get(`${BASE}/api/anime?page=${page}`);
  if (!json || typeof json === 'string') return [];
  const items: _AnimeListItem[] = json.items ?? [];
  return items.filter((a) => !a.esMayorDeEdad).map(_animeItemToPrismItem);
}

let _animeGenresCache: string[] | null = null;

async function _fetchAnimeGenres(): Promise<string[]> {
  if (_animeGenresCache) return _animeGenresCache;
  const json = await _get(`${BASE}/api/anime/generos`);
  const list: { genero?: string }[] = json?.generos ?? [];
  _animeGenresCache = list.map((g) => g.genero).filter((n): n is string => !!n);
  return _animeGenresCache;
}

async function _animeByGenero(genero: string, page: number): Promise<PrismItem[]> {
  const json = await _get(`${BASE}/api/anime?genero=${encodeURIComponent(genero)}&page=${page}`);
  if (!json || typeof json === 'string') return [];
  const items: _AnimeListItem[] = json.items ?? [];
  return items.filter((a) => !a.esMayorDeEdad).map(_animeItemToPrismItem);
}

async function _searchAnime(keyword: string): Promise<PrismItem[]> {
  const json = await _get(`${BASE}/api/anime?q=${encodeURIComponent(keyword)}`);
  if (!json || typeof json === 'string') return [];
  const items: _AnimeListItem[] = json.items ?? [];
  return items.filter((a) => !a.esMayorDeEdad).map(_animeItemToPrismItem);
}

// El anime +18 sale de /api/anime/adultos/home, NO de /api/anime/adultos.
//
// /api/anime/adultos parece el endpoint obvio y devuelve `total:1129`, pero
// entrega siempre los mismos 36 ítems y punto: ignora `page`, `pageSize` (se
// probó hasta 500), `q`, `tipo` y `estado`, y siempre responde `page:1`. No es
// un catálogo paginable, es una vitrina fija — dos llamadas seguidas devuelven
// exactamente los mismos tokens. La propia web tiene el mismo problema: su
// buscador con ?q=overflow muestra igual el catálogo entero sin filtrar. Es un
// bug del servidor de ellos, no algo que se pueda rodear con parámetros.
//
// /adultos/home en cambio devuelve el dump agrupado por género que la web
// dibuja como filas (Más vistos, Netorare, Petit, …): 53 secciones y 651
// títulos únicos, 18 veces lo que daba la vitrina. Se junta todo, se deduplica
// por token —una serie aparece en varias filas— y se pagina del lado de acá,
// que es lo mismo que se hace con el manga +18 y evita repetir el pedido.
const _ANIME_ADULT_PAGE_SIZE = 48;

let _animeAdultDump: Promise<_AnimeListItem[]> | null = null;

function _animeAdultAll(): Promise<_AnimeListItem[]> {
  if (_animeAdultDump) return _animeAdultDump;
  _animeAdultDump = (async () => {
    const json = await _get(`${BASE}/api/anime/adultos/home`);
    if (!json || typeof json === 'string') return [];
    const secciones: { items?: _AnimeListItem[] }[] = json.secciones ?? [];
    const vistos = new Set<string>();
    const items: _AnimeListItem[] = [];
    for (const s of secciones) {
      for (const it of s.items ?? []) {
        if (!it?.token || vistos.has(it.token)) continue;
        vistos.add(it.token);
        items.push(it);
      }
    }
    return items;
  })().catch(() => {
    // Que un fallo de red no deje el dump vacío cacheado para siempre: se
    // limpia para que el próximo intento vuelva a pedirlo.
    _animeAdultDump = null;
    return [] as _AnimeListItem[];
  });
  return _animeAdultDump;
}

async function _latestAnimeAdult(page: number): Promise<PrismItem[]> {
  const todos = await _animeAdultAll();
  const desde = (page - 1) * _ANIME_ADULT_PAGE_SIZE;
  if (desde >= todos.length) return [];
  return todos.slice(desde, desde + _ANIME_ADULT_PAGE_SIZE).map(_animeItemToPrismItem);
}

function _mapAnimeStatus(estado?: string): ContentStatus | undefined {
  if (!estado) return undefined;
  const s = estado.toLowerCase();
  if (s.indexOf('emisi') !== -1) return 'ongoing';
  if (s.indexOf('final') !== -1 || s.indexOf('complet') !== -1) return 'completed';
  return undefined;
}

interface _AnimeEpisodeApi {
  numero: number;
  titulo?: string | null;
  fechaEmision?: string | null;
  thumbUrl?: string | null;
}

interface _AnimeDetailApi {
  token: string;
  titulo: string;
  titulosAlternativos?: string | null;
  sinopsis?: string | null;
  portadaUrl?: string;
  generos?: string;
  puntuacion?: number | null;
  estado?: string;
  episodios: _AnimeEpisodeApi[];
}

async function _animeDetail(token: string): Promise<PrismDetail> {
  const json: _AnimeDetailApi = await _get(`${BASE}/api/anime/${token}`);
  const episodes: PrismEpisode[] = (json.episodios ?? [])
    .slice()
    .sort((a, b) => a.numero - b.numero)
    .map((e) => ({
      title: e.titulo ? `Ep. ${e.numero}: ${e.titulo}` : `Episodio ${e.numero}`,
      url: _animeEpisodeUrl(token, e.numero),
      number: e.numero,
      thumbnail: e.thumbUrl ? _animeAssetUrl(e.thumbUrl) : undefined,
      airDate: e.fechaEmision ? e.fechaEmision.slice(0, 10) : undefined,
    }));

  const extra: Record<string, string> = {};
  if (json.titulosAlternativos) extra['Títulos alternativos'] = json.titulosAlternativos;

  const rating = typeof json.puntuacion === 'number' && json.puntuacion > 0 ? json.puntuacion : undefined;

  return {
    title: json.titulo,
    cover: json.portadaUrl ? _animeAssetUrl(json.portadaUrl) : undefined,
    description: json.sinopsis ?? undefined,
    genres: _splitGenres(json.generos),
    episodes,
    rating,
    status: _mapAnimeStatus(json.estado),
    extra: Object.keys(extra).length > 0 ? extra : undefined,
    type: 'bangumi',
  };
}

interface _AnimeEmbed {
  servidor: string;
  embedUrl: string;
  idioma?: string | null;
}

// ── Qué servidores se ofrecen (medido el 2026-10-27, 16 obras, 47 episodios) ──
//
// Antes se ofrecía todo lo que traía el sitio. De eso: Okru 0 de 7 (no tenía
// resolvedor), Maru (mail.ru) 0 de 4 (los vídeos dan 404), filelions 0 de 7 (solo
// navegador, que la app ya no tiene), YourUpload 14 de 22 y Mp4upload 48 de 53
// (los que fallan devuelven una página en vez del vídeo). Ahora, igual que en
// tioanime:
//
// - Solo lo que reproduce la app (tabla de `servidores/`, `nativo`). Lo que
//   no tiene ficha o no es nativo no se ofrece.
// - Sin repetidos: la misma dirección dos veces es un solo botón. SUB y DUB son
//   archivos distintos y quedan los dos.
// - Lo borrado no se ofrece: se le pregunta a todos a la vez, con tope de 3 s.
//   El que no contesta a tiempo se esconde solo si otro ya contestó que anda;
//   si nadie confirmó, ante la duda se ofrece (internet lento).
// - Apenas uno contesta que anda, a los demás se les da 2,5 s más y no los 3
//   enteros: un servidor que no conecta hacía esperar el tope en cada
//   episodio (medido: la lista tardaba 3,2 s siempre).
// - En el orden de la tabla, el mejor primero: la app arranca siempre igual.
async function _watchEpisode(token: string, numero: string): Promise<PrismWatch> {
  const json = await _get(`${BASE}/api/anime/${token}/${numero}`);
  const embeds: _AnimeEmbed[] = json?.embeds ?? [];

  type Candidato = { url: string; etiqueta: string; ficha: Servidor };
  const candidatos: Candidato[] = [];
  for (const e of embeds) {
    if (!e?.embedUrl) continue;
    // El sitio a veces arma el botón sin el código del vídeo
    // (`mp4upload.com/embed-undef.html`, medido 2026-12-24): no abre nunca.
    if (/[-/]undef(?:ined)?(?:\.html)?$/i.test(e.embedUrl)) continue;
    const ficha = fichaDe(e.embedUrl);
    if (!ficha || !ficha.nativo) {
      console.log(`[sm] servidor sin reproducción en la app, no se ofrece: ${e.servidor} ${e.embedUrl.slice(0, 50)}`);
      continue;
    }
    if (candidatos.some((c) => c.url === e.embedUrl)) continue;
    // El nombre del sitio y no el de la tabla: el mismo servidor viene como
    // "Mp4upload (SUB)" y "Mp4upload (DUB)", y esa diferencia importa.
    const etiqueta = e.idioma ? `${e.servidor} (${e.idioma})` : e.servidor;
    candidatos.push({ url: e.embedUrl, etiqueta, ficha });
  }

  const borrados: Record<string, boolean> = {};
  const tarde: Candidato[] = [];
  let algunoVivo = false;
  // Se cumple apenas alguno confirma que anda: desde ahí, 2,5 s más y listo.
  let avisarVivo: () => void = () => {};
  const unoVivo = new Promise<void>((ok) => (avisarVivo = ok));
  // Dos cortes distintos: el tope entero (3 s) y el de «ya hay uno que anda»
  // (2,5 s más). Solo el primero puede esconder: lo que no llegó a contestar
  // por el corte corto NO está borrado, solo tarda — medido 2026-10-28,
  // YourUpload (que pide la página y el primer byte) quedaba afuera en 33 de
  // 46 episodios porque otro contestaba antes.
  const corte = Promise.race([
    new Promise<'tarde'>((ok) => setTimeout(() => ok('tarde'), 3000)),
    // 2,5 s: Maru tarda 0,8–1,9 s en contestar que un vídeo ya no está
    // (medido 2026-12-24). Con 1,5 s, si Mp4upload confirmaba a los 0,3 s el
    // corte caía a los 1,8 s y Maru quedaba afuera por una décima: se ofrecía
    // un botón borrado (lo vio el banco en Naruto y Bleach). El total sigue
    // sin pasar de los 3 s.
    unoVivo.then(() => new Promise<'pronto'>((ok) => setTimeout(() => ok('pronto'), 2500))),
  ]);
  await Promise.all(
    candidatos.map(async (c) => {
      if (!c.ficha.estaVivo) return;
      const vivo = await Promise.race([
        c.ficha.estaVivo(c.url, `${BASE}/`).then((v) => {
          if (v === true) avisarVivo();
          return v;
        }).catch(() => null),
        corte,
      ]);
      if (vivo === true) algunoVivo = true;
      if (vivo === 'tarde') tarde.push(c);
      if (vivo === false) {
        borrados[c.url] = true;
        console.log(`[sm] ${c.ficha.boton} ya no tiene este vídeo, no se ofrece: ${c.url.slice(0, 50)}`);
      }
    }),
  );
  if (algunoVivo) {
    for (const c of tarde) {
      borrados[c.url] = true;
      console.log(`[sm] ${c.ficha.boton} no contestó en 3 s y hay otro que anda, no se ofrece: ${c.url.slice(0, 50)}`);
    }
  }

  const orden = (f: Servidor) => SERVIDORES.indexOf(f);
  const streams: PrismStream[] = candidatos
    .filter((c) => !borrados[c.url])
    .sort((a, b) => orden(a.ficha) - orden(b.ficha))
    .map((c) => ({ url: c.url, quality: c.etiqueta, nativo: true }));

  if (!streams.length) {
    return {
      streams: [],
      // Vacío con candidatos solo pasa si TODOS dijeron «borrado» (los que
      // tardan se esconden únicamente cuando otro anda): es del sitio.
      reason: candidatos.length ? 'videos_borrados' : 'sin_servidores',
    };
  }
  return { streams };
}

// ─── Catálogo combinado ─────────────────────────────────────────────────────

function _interleave(a: PrismItem[], b: PrismItem[]): PrismItem[] {
  const merged: PrismItem[] = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i++) {
    if (a[i]) merged.push(a[i]);
    if (b[i]) merged.push(b[i]);
  }
  return merged;
}

export async function latest(page: number): Promise<PrismItem[]> {
  // ── Novedades, no populares ─────────────────────────────────────────────
  //
  // Acá se pedia /populares, que ordena por vistas: el Home mostraba siempre
  // las mismas series y nunca lo que se acababa de subir. «Novedades» es la
  // seccion que el propio sitio usa para eso, y ya estaba implementada —
  // `_mangaNovedades` dedupea por serie, se queda con el capitulo mas nuevo de
  // cada una y lo pone en `update` como «Cap. X».
  //
  // Sin adultos: esta es la puerta normal. Lo +18 entra por su filtro
  // (ver `adultos` en createFilter) y la app lo pide a proposito.
  const [manga, anime] = await Promise.all([
    _mangaNovedades(page, false),
    _latestAnime(page),
  ]);
  return _interleave(manga, anime);
}

const _TYPE_OPTIONS: Record<string, string> = {
  '': 'Todos',
  manga: 'Manga',
  anime: 'Anime',
};

// Populares (populares/anime por vistas) vs Novedades (por capítulo subido,
// ver _mangaNovedades) — mismos nombres de sección que usa el sitio real.
// Anime no tiene un endpoint de "recién actualizado" separado confirmado,
// así que Novedades con tipo=anime (o Todos) cae al catálogo normal para
// esa mitad.
const _ORDEN_OPTIONS: Record<string, string> = {
  populares: 'Populares',
  novedades: 'Novedades',
};

// "adultos" no es un filtro de contenido más — PrismHub lo trata distinto
// (ExtensionFilter.adultOption) porque antes de llamar search() con esta
// opción, la app chequea el switch de NSFW de Ajustes y bloquea con un
// aviso si está apagado. Confirmado en vivo que manga Y anime tienen su
// propia sección +18 (/series-locales/adultos y /anime/adultos) — la de
// anime no soporta búsqueda de texto (el parámetro q= se ignora), así que
// con keyword se cae solo a manga.
const _ADULT_OPTIONS: Record<string, string> = {
  no: 'Ocultar +18',
  si: 'Mostrar +18',
};

// Géneros del listado +18. La lista NORMAL (cientos de géneros de manga y
// anime) no sirve acá: casi ninguno devuelve contenido para adultos, así que
// elegir uno con el +18 puesto dejaba la pantalla vacía. Estos son los que SÍ
// rinden, medidos uno por uno contra el endpoint que pagina
// (/api/series-locales?genero=X&includeAdult=true, ítems +18 en su página 1):
// Hentai 94, Erotica 85, Adult 83, Ecchi 78, Doujinshi 41, Full Color 40,
// Smut 25, Yuri 19, Yaoi 9.
//
// No se usan los géneros que muestra la web en su zona +18 (Oneshots,
// Futanari, Mind break, Paizuri...): son etiquetas del endpoint /adultos, que
// no pagina —ni en la propia web, donde los filtros no hacen nada— así que
// ofrecerlos sería prometer un filtro que no funciona. "Oneshots" se probó y
// devuelve 0 en el endpoint que sí anda.
const _ADULT_GENRE_OPTIONS: Record<string, string> = {
  '': 'Todos',
  Hentai: 'Hentai',
  Erotica: 'Erótico',
  Adult: 'Adulto',
  Ecchi: 'Ecchi',
  Doujinshi: 'Doujinshi',
  'Full Color': 'A color',
  Smut: 'Smut',
  Yuri: 'Yuri',
  Yaoi: 'Yaoi',
};

// `filter` trae la selección ACTUAL: PrismHub vuelve a llamar acá cada vez que
// el usuario cambia algo, así que el filtro de género puede cambiar según si
// está en modo +18 o no (mismo mecanismo que usa JKAnime para temporada según
// el año). Sin esto, con el +18 puesto se seguían ofreciendo los géneros de la
// zona normal, que ahí no encuentran nada.
export async function createFilter(
  filter?: Record<string, string[]>,
): Promise<Record<string, unknown>> {
  const isAdult = filter?.['adultos']?.[0] === 'si';

  let generoOptions: Record<string, string>;
  if (isAdult) {
    generoOptions = _ADULT_GENRE_OPTIONS;
  } else {
    const [mangaGenres, animeGenres] = await Promise.all([
      _fetchMangaGenres(),
      _fetchAnimeGenres(),
    ]);
    generoOptions = opcionesDeGenero([...mangaGenres, ...animeGenres]);
  }

  return {
    tipo: { title: 'Tipo', options: _TYPE_OPTIONS, default: '', min: 1, max: 1 },
    orden: { title: 'Orden', options: _ORDEN_OPTIONS, default: 'populares', min: 1, max: 1 },
    // El título dice de qué zona son los géneros que se están ofreciendo, así
    // queda claro que la lista cambió al prender el +18 y no parece un bug.
    genero: {
      title: isAdult ? 'Género (+18)' : 'Género',
      options: generoOptions,
      default: '',
      min: 1,
      max: 5,
      combina: 'todos',
    },
    adultos: {
      title: 'Adultos',
      options: _ADULT_OPTIONS,
      default: 'no',
      min: 1,
      max: 1,
      adultOption: 'si',
    },
  };
}

// Todas las formas en que cada lado del sitio escribe el género, juntas y sin
// repetir obras. Ver generos.ts.
async function _porFamilia(
  nombres: string[],
  pedir: (nombre: string) => Promise<PrismItem[]>,
): Promise<PrismItem[]> {
  const listas = await Promise.all(nombres.map(pedir));
  const vistas = new Set<string>();
  return listas
    .reduce((a, b) => _interleave(a, b), [] as PrismItem[])
    .filter((i) => !vistas.has(i.url) && !!vistas.add(i.url));
}

async function _mangaPorFamilia(genero: string, page: number): Promise<PrismItem[]> {
  const nombres = variantesDe(genero, await _fetchMangaGenres(), false);
  return _porFamilia(nombres, (n) => _mangaByGenero(n, page, false));
}

async function _animePorFamilia(genero: string, page: number): Promise<PrismItem[]> {
  const nombres = variantesDe(genero, await _fetchAnimeGenres(), true);
  return _porFamilia(nombres, (n) => _animeByGenero(n, page));
}

// Pedidos de a 100: el sitio los acepta y son cinco veces menos consultas.
const _MANGA_POR_TRAMO = 100;

function _fuenteDeManga(privado: boolean): Fuente {
  return {
    nombre: privado ? 'manga-privado' : 'manga',
    // En +18 los géneros son los medidos del endpoint, sin variantes.
    nombresDe: async (g) => (privado ? [g] : variantesDe(g, await _fetchMangaGenres(), false)),
    tramo: async (nombres, n) => {
      const json = await _get(
        `${BASE}/api/series-locales?genero=${encodeURIComponent(nombres.join(','))}` +
          `&page=${n}&pageSize=${_MANGA_POR_TRAMO}&includeAdult=${privado}`,
      );
      const items: _MangaListItem[] = Array.isArray(json) ? json : (json?.items ?? []);
      return {
        obras: items.filter((m) => privado || !m.esMayorDeEdad).map(_mangaItemToPrismItem),
        total: Number(json?.total ?? items.length),
        ultimo: items.length === 0 || n >= Number(json?.totalPages ?? n),
      };
    },
  };
}

const _fuenteDeAnime: Fuente = {
  nombre: 'anime',
  nombresDe: async (g) => variantesDe(g, await _fetchAnimeGenres(), true),
  tramo: async (nombres, n) => {
    const partes = await Promise.all(
      nombres.map((g) => _get(`${BASE}/api/anime?genero=${encodeURIComponent(g)}&page=${n}`)),
    );
    const listas = partes.map((j) => (j && typeof j !== 'string' ? j : {}));
    const items: _AnimeListItem[] = [].concat(...listas.map((j) => j.items ?? []));
    return {
      obras: items.filter((a) => !a.esMayorDeEdad).map(_animeItemToPrismItem),
      total: listas.reduce((s, j) => s + Number(j.total ?? 0), 0),
      ultimo: items.length === 0,
    };
  },
};

const _PRIVADAS_POR_PAGINA = 300;

export async function search(
  keyword: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  const tipo = filter?.['tipo']?.[0];
  const orden = filter?.['orden']?.[0] ?? 'populares';
  const generos = elegidos(filter, 'genero');
  const genero = generos[0];
  const includeAdult = filter?.['adultos']?.[0] === 'si';
  const kw = keyword.trim();

  // Texto libre: género/orden no aplican (el sitio no combina búsqueda de
  // texto con esos filtros) — se mantiene el comportamiento de búsqueda tal
  // cual, solo respetando tipo/adultos.
  if (kw) {
    if (includeAdult) return _searchManga(kw, true); // anime +18 no soporta búsqueda de texto
    if (tipo === 'manga') return _searchManga(kw, false);
    if (tipo === 'anime') return _searchAnime(kw);
    const [manga, anime] = await Promise.all([_searchManga(kw, false), _searchAnime(kw)]);
    return _interleave(manga, anime);
  }

  if (generos.length > 1) {
    if (includeAdult) return tipo === 'anime' ? [] : conTodos(_fuenteDeManga(true), generos, page);
    if (tipo === 'manga') return conTodos(_fuenteDeManga(false), generos, page);
    if (tipo === 'anime') return conTodos(_fuenteDeAnime, generos, page);
    const [manga, anime] = await Promise.all([
      conTodos(_fuenteDeManga(false), generos, page),
      conTodos(_fuenteDeAnime, generos, page),
    ]);
    return _interleave(manga, anime);
  }

  if (genero) {
    // En +18 los géneros son los medidos del endpoint, sin variantes.
    if (includeAdult && tipo !== 'anime') return _mangaByGenero(genero, page, true);
    if (tipo === 'anime') return _animePorFamilia(genero, page);
    if (tipo === 'manga') return _mangaPorFamilia(genero, page);
    const [manga, anime] = await Promise.all([
      _mangaPorFamilia(genero, page),
      _animePorFamilia(genero, page),
    ]);
    return _interleave(manga, anime);
  }

  if (includeAdult) {
    // El sitio entrega más de mil juntas: van de a páginas (ver por_paginas).
    return porPaginas(`privado-${tipo ?? ''}`, page, _PRIVADAS_POR_PAGINA, async (n) => {
      if (tipo === 'manga') return _latestMangaAdult(n);
      if (tipo === 'anime') return _latestAnimeAdult(n);
      const [manga, anime] = await Promise.all([_latestMangaAdult(n), _latestAnimeAdult(n)]);
      return _interleave(manga, anime);
    });
  }

  const mangaFetch = orden === 'novedades' ? _mangaNovedades(page, false) : _latestManga(page);
  if (tipo === 'manga') return mangaFetch;
  if (tipo === 'anime') return _latestAnime(page);

  const [manga, anime] = await Promise.all([mangaFetch, _latestAnime(page)]);
  return _interleave(manga, anime);
}

// ─── Detalle ────────────────────────────────────────────────────────────────

function _mangaIdFromUrl(url: string): number | null {
  const m = /\/serie\/local\/(\d+)(?:\/|$)/.exec(url);
  return m ? parseInt(m[1], 10) : null;
}

function _animeTokenFromUrl(url: string): string | null {
  const m = /\/anime\/([^/]+)/.exec(url);
  return m ? m[1] : null;
}

// Ficha de un oneshot externo (smhentai). Endpoints tomados del propio JS del
// sitio (animeService/getOneshot): /series-locales/ext/{smId} para la ficha y
// /series-locales/ext/{smId}/paginas para las imágenes. Verificado en vivo:
// devuelve titulo/autor/generos/portadaUrl/totalPaginas y la lista completa de
// páginas (278 en el caso probado).
//
// Son oneshots: no tienen lista de capítulos, así que se expone UN capítulo
// único que apunta a la misma URL — PrismHub lo abre directo en el lector.
interface _ExtMangaApi {
  smId: number;
  titulo: string;
  autor?: string | null;
  descripcion?: string | null;
  generos?: string;
  portadaUrl?: string;
  capituloId?: number | null;
  totalPaginas?: number;
}

async function _extMangaDetail(smId: number): Promise<PrismDetail> {
  const json: _ExtMangaApi = await _get(`${BASE}/api/series-locales/ext/${smId}`);
  const pages = json.totalPaginas ?? 0;
  return {
    title: json.titulo,
    cover: json.portadaUrl,
    description: json.descripcion ?? undefined,
    genres: _splitGenres(json.generos),
    episodes: [
      {
        title: pages > 0 ? `Oneshot (${pages} páginas)` : 'Oneshot',
        url: _extMangaUrl(smId),
        number: 1,
      },
    ],
    status: 'completed',
    type: 'manga',
  };
}

async function _extMangaWatch(smId: number): Promise<PrismMangaWatch> {
  const json = await _get(`${BASE}/api/series-locales/ext/${smId}/paginas`);
  const raw = Array.isArray(json) ? json : (json?.paginas ?? []);
  const urls: string[] = raw
    .map((p: unknown) =>
      typeof p === 'string' ? p : ((p as { url?: string })?.url ?? ''),
    )
    .filter((u: string) => !!u);
  return { urls };
}

export async function detail(url: string): Promise<PrismDetail> {
  // Antes que el de manga local: la URL externa también contiene dígitos y no
  // debe caer en el parseo de /serie/local/.
  const extId = _extSmIdFromUrl(url);
  if (extId !== null) return _extMangaDetail(extId);

  const mangaId = _mangaIdFromUrl(url);
  if (mangaId !== null) return _mangaDetail(mangaId);

  const token = _animeTokenFromUrl(url);
  if (token) return _animeDetail(token);

  throw new Error(`URL de detalle no reconocida: ${url}`);
}

// ─── Reproducción/lectura ───────────────────────────────────────────────────

export async function watch(url: string): Promise<PrismMangaWatch | PrismWatch> {
  const extId = _extSmIdFromUrl(url);
  if (extId !== null) return _extMangaWatch(extId);

  const chapterM = /\/serie\/local\/(\d+)\/capitulo\/(\d+)/.exec(url);
  if (chapterM) return _watchChapter(chapterM[1], chapterM[2]);

  const episodeM = /\/anime\/([^/]+)\/(\d+)/.exec(url);
  if (episodeM) return _watchEpisode(episodeM[1], episodeM[2]);

  // Fast-path: switchServer pidiendo resolver UN servidor de anime puntual
  // (embed crudo: mp4upload, yourupload, etc. — mismo patrón que las demás
  // extensiones de este repo).
  if (url.indexOf('http') === 0 && url.indexOf(HOST) === -1) {
    try {
      const res = await resolverServidor(url, `${BASE}/`);
      if (res && res.url) {
        return { streams: [{ url: res.url, quality: 'Servidor', headers: res.headers }] };
      }
    } catch {
      /* sigue abajo con la URL cruda */
    }
    return { streams: [{ url, quality: 'Servidor' }] };
  }

  return { streams: [] };
}
