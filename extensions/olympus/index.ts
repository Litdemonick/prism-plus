import type { PrismItem, PrismDetail, PrismMangaWatch } from '../../sdk/types';
import { cualquiera, conUno, elegidos, TOPE_DE_PEDIDOS } from '../../sdk/varios';

// sendMessage("request", ...) usa el dio de PrismHub (con UA, cookies y redirecciones),
// a diferencia de fetch() que usa http.Client básico.
declare function sendMessage(channel: string, data: string): Promise<string>;

const BASE = 'https://olympusxyz.com';

// El sitio pasó a mandar las portadas relativas («/img/240/…», medido el
// 2026-12-17): sin el dominio la app no puede cargarlas (en el listado, la
// ficha y la biblioteca salían vacías). Se completan acá, una sola vez.
function _portada(c: unknown): string {
  const s = typeof c === 'string' ? c.trim() : '';
  if (!s) return '';
  if (s.startsWith('//')) return 'https:' + s;
  if (s.startsWith('/')) return BASE + s;
  return s;
}
// El listado de capítulos vivía en un backend aparte (panel.olympusxyz.com).
// Ese servidor desapareció (2026-10-27: ni resuelve el nombre) y el sitio
// principal ahora sirve la misma ruta. Todo va por BASE.

// La búsqueda por texto compara por substring exacto (`.includes`), y el
// título real lleva tildes ("Me Case con la Dragona que Maté") mientras que
// una consulta armada a mano —o venida de deslugificar un enlace roto, ver
// PrismHub `_tryAutoMigrate`— casi nunca las trae ("...que mate"). Sin
// sacarlas de los dos lados, esa búsqueda nunca encontraba el título de
// verdad. No se usa `String.prototype.normalize` (no está garantizado en el
// motor JS de la app) — se reemplaza a mano, alcanza con las vocales
// acentuadas y la diéresis del español.
const _TILDES: Record<string, string> = {
  á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u',
};
function _sinTildes(s: string): string {
  return s.replace(/[áéíóúü]/g, c => _TILDES[c] ?? c);
}

async function _get<T = unknown>(url: string): Promise<T> {
  const raw = await sendMessage('request', JSON.stringify([url, { method: 'get', headers: {} }]));
  try { return JSON.parse(raw) as T; } catch { return raw as unknown as T; }
}

interface OlympusListItem {
  id: number;
  name: string;
  slug: string;
  cover?: string;
  type: 'comic' | 'novel';
  chapter_count?: number;
}

interface OlympusNewChapterItem {
  id: number;
  name: string;
  slug: string;
  cover?: string;
  type: 'comic' | 'novel';
  last_chapters?: { id: number; name: string; published_at: string }[];
}

interface OlympusChapterRef {
  id: number;
  name: string;
  published_at: string;
}

function _item(s: OlympusListItem): PrismItem {
  return {
    title: s.name,
    url: s.slug,
    cover: _portada(s.cover),
    update: s.chapter_count != null ? `Cap. ${s.chapter_count}` : undefined,
  };
}

// Recientemente actualizados — solo comics, las novelas usan otro formato de
// lectura (texto, no páginas) y no son parte de esta extensión.
export async function latest(page: number): Promise<PrismItem[]> {
  const d = await _get<{ data: OlympusNewChapterItem[] }>(`${BASE}/api/new-chapters?page=${page}`);
  return (d.data || [])
    .filter(s => s.type === 'comic')
    .map(s => ({
      title: s.name,
      url: s.slug,
      cover: _portada(s.cover),
      update: s.last_chapters?.[0] ? `Cap. ${s.last_chapters[0].name}` : undefined,
    }));
}

// El listado alfabético (/api/series) no soporta búsqueda por texto — el sitio
// hace fuzzy-search client-side sobre /api/series/list (~850 series completas).
// Replicamos eso: sin keyword usamos el listado paginado con filtros, con
// keyword pedimos la lista completa una vez (cacheada) y filtramos localmente.
//
// Medido (2026-10-27): esa lista tarda entre 6 y 20 s en llegar (179 KB, el
// sitio la arma en cada pedido: Cloudflare no la guarda). Por eso se guarda
// acá, pero con vencimiento: antes quedaba para siempre (las obras nuevas no
// aparecían en la búsqueda hasta reabrir la app) y también se guardaba vacía
// si el pedido fallaba, dejando la búsqueda muerta toda la sesión.
let _listCache: OlympusListItem[] | null = null;
let _listCacheEn = 0;
const _VIDA_DE_LA_LISTA = 30 * 60 * 1000;
async function _fullList(renovar = false): Promise<OlympusListItem[]> {
  if (_listCache && !renovar && Date.now() - _listCacheEn < _VIDA_DE_LA_LISTA) return _listCache;
  const d = await _get<{ data: OlympusListItem[] }>(`${BASE}/api/series/list`);
  const lista = Array.isArray(d?.data) ? d.data : [];
  if (lista.length) {
    _listCache = lista;
    _listCacheEn = Date.now();
  }
  return _listCache ?? lista;
}

export async function search(
  keyword: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  const estados = elegidos(filter, 'estado');
  const estado = estados[0] ?? '';
  // Confirmado en vivo contra /api/series: direction=asc/desc sí cambia el
  // orden (alfabético A-Z / Z-A) — antes quedaba fijo en "asc". `sort=views`
  // (u otros nombres probados) no tuvo ningún efecto, así que no hay un
  // "ordenar por popularidad" real acá (eso ya lo cubre top()/Rankings).
  const direction = filter?.['direction']?.[0] ?? 'asc';
  const q = keyword.trim();

  if (!q) {
    // Un estado por pedido: con dos, el sitio se los saltea y devuelve todo
    // (medido 2026-12-28).
    if (estados.length > 1) {
      return cualquiera(direction, page, estados.slice(0, TOPE_DE_PEDIDOS), (e) =>
        search('', page, conUno(filter, 'estado', e)),
      );
    }
    // URLSearchParams no existe en el QuickJS de PrismHub — arma la query a
    // mano (confirmado en vivo: "ReferenceError: 'URLSearchParams' is not
    // defined" apenas se ejercita esta rama con un filtro puesto y sin
    // palabra clave).
    const parts = [`page=${page}`, `direction=${direction}`, 'type=comic'];
    if (estado) parts.push(`status=${encodeURIComponent(estado)}`);
    const d = await _get<{ data: { series: { data: OlympusListItem[] } } }>(
      `${BASE}/api/series?${parts.join('&')}`,
    );
    return (d.data?.series?.data || []).map(_item);
  }

  // /api/series/list (usado para buscar por texto) no trae género ni
  // estado por ítem — solo id/name/slug/cover/type — así que género/estado
  // no se pueden aplicar acá sin pedir el detalle de cada uno de los ~850
  // resultados (demasiado costoso). Orden sí se puede, es local.
  const all = await _fullList();
  const kw = _sinTildes(q.toLowerCase());
  const matches = all.filter(
    s => s.type === 'comic' && _sinTildes(s.name.toLowerCase()).includes(kw),
  );
  matches.sort((a, b) =>
    direction === 'desc' ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name),
  );
  const perPage = 24;
  const start = (page - 1) * perPage;
  return matches.slice(start, start + perPage).map(_item);
}

export async function createFilter(): Promise<Record<string, unknown>> {
  const d = await _get<{
    genres: { id: number; name: string }[];
    statuses: { id: number; name: string }[];
  }>(`${BASE}/api/genres-statuses`);

  const estadoOptions: Record<string, string> = { '': 'Todos' };
  for (const s of d.statuses || []) estadoOptions[String(s.id)] = s.name.trim();

  // El filtro de GÉNERO se quitó: /api/series lo ignora. Se probaron doce
  // formas contra la API real —genres, genres[], genre, genre_id, genre_ids,
  // genders, por id, por nombre, por slug y separadas por coma— y las doce
  // devuelven exactamente los mismos 29 ítems que sin filtro (filter[genres]
  // devuelve 0, o sea que es un error, no un filtro).
  //
  // Ofrecerlo igual sería peor que no tenerlo: el usuario elige "Acción" y
  // recibe el catálogo entero sin ninguna señal de que no pasó nada. La lista de
  // géneros sigue estando en el detalle de cada obra, que sí la trae.
  return {
    estado: { title: 'Estado', options: estadoOptions, default: '', min: 1, max: TOPE_DE_PEDIDOS, combina: 'cualquiera' },
    direction: {
      title: 'Orden',
      options: { asc: 'A-Z', desc: 'Z-A' },
      default: 'asc',
      min: 1,
      max: 1,
    },
  };
}

interface OlympusRankingItem {
  id: number;
  name: string;
  slug: string;
  cover?: string;
  chapter_count?: number;
  total_views: number;
  monthly_views: number;
}

// Formatea vistas al estilo del sitio (22.0M vistas, 350k vistas).
function _fmtViews(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

// Ranking real (/api/rankings) — confirmado en vivo: ya trae total_views Y
// monthly_views JUNTOS en cada ítem, sin parámetro de período — "Mensual"/
// "Total" del sitio es solo un reordenamiento local de los mismos datos.
export async function createTopFilter(): Promise<Record<string, unknown>> {
  return {
    periodo: {
      title: 'Periodo',
      options: { total: 'Total', mensual: 'Mensual' },
      default: 'total',
      min: 1,
      max: 1,
    },
  };
}

export async function top(
  filter?: Record<string, string[]>,
  page?: number,
): Promise<PrismItem[]> {
  const periodo = filter?.['periodo']?.[0] ?? 'total';
  const d = await _get<{ data: OlympusRankingItem[] }>(
    `${BASE}/api/rankings?page=${page ?? 1}`,
  );
  const list = [...(d.data || [])];
  list.sort((a, b) =>
    periodo === 'mensual' ? b.monthly_views - a.monthly_views : b.total_views - a.total_views,
  );
  return list.map(s => ({
    title: s.name,
    url: s.slug,
    cover: _portada(s.cover),
    update: `${_fmtViews(periodo === 'mensual' ? s.monthly_views : s.total_views)} vistas`,
  }));
}

async function _allChapters(slug: string): Promise<OlympusChapterRef[]> {
  const url = (page: number) =>
    `${BASE}/api/series/${encodeURIComponent(slug)}/chapters?page=${page}&direction=asc&type=comic`;
  const first = await _get<{ data: OlympusChapterRef[]; meta?: { last_page?: number } }>(url(1));
  // Array.isArray y no solo `|| []`: un 404 de esta ruta también puede traer
  // un `data` que no es la lista (ver el porqué largo en `_esSerieValida`,
  // que cubre el caso hermano del endpoint de arriba). Sin esto, un `data`
  // presente pero no-array rompía el spread entero (`TypeError: is not
  // iterable`) en vez de devolver una lista vacía como cualquier otro fallo
  // ya manejado acá.
  const all = [...(Array.isArray(first.data) ? first.data : [])];
  const lastPage = first.meta?.last_page ?? 1;
  // De a varias páginas a la vez: una por una, una obra de 200 capítulos
  // tardaba hasta 29 s en abrir la ficha (medido, 2026-10-27). El orden se
  // conserva porque cada tanda se agrega en el orden en que se pidió.
  const _TANDA = 4;
  for (let desde = 2; desde <= lastPage; desde += _TANDA) {
    const paginas: number[] = [];
    for (let p = desde; p < desde + _TANDA && p <= lastPage; p++) paginas.push(p);
    const tanda = await Promise.all(
      paginas.map(p => _get<{ data: OlympusChapterRef[] }>(url(p))),
    );
    for (const d of tanda) all.push(...(Array.isArray(d?.data) ? d.data : []));
  }
  return all;
}

// Olympus le agrega una marca de tiempo al slug y lo RENOMBRA cada tanto
// (confirmado en vivo: "la-vida-del-regresor-despues-del-retiro" pasó a
// "la-vida-del-regresor-despues-del-retiro-20260726-110242508" el mismo
// día). Eso rompe cualquier slug ya guardado en favoritos/historial: la API
// devuelve 500 para el viejo. Este helper saca ese sufijo para poder
// comparar dos slugs de la misma obra.
function _slugBase(slug: string): string {
  return slug.replace(/-\d{8}-\d{6,}$/, '');
}

// Busca en el listado completo el slug VIGENTE de una obra cuyo slug quedó
// viejo. Devuelve null si no aparece (obra borrada del sitio).
async function _resolveCurrentSlug(oldSlug: string): Promise<string | null> {
  try {
    const base = _slugBase(oldSlug);
    const buscar = (lista: OlympusListItem[]) =>
      lista.find(s => s && _slugBase(s.slug) === base && s.slug !== oldSlug);
    // Primero la lista ya guardada; si ahí no está, puede ser que el cambio
    // de nombre sea posterior a guardarla, así que se pide de nuevo.
    const hit = buscar(await _fullList()) ?? buscar(await _fullList(true));
    return hit ? hit.slug : null;
  } catch {
    return null;
  }
}

// ¿"data" es de verdad una serie, o es el sobre de un error que también
// trae ese campo?
//
// ── Por qué hace falta ──────────────────────────────────────────────────
//
// Confirmado en vivo (curl directo contra el sitio): un slug viejo NO
// devuelve un cuerpo vacío. Devuelve 404 con un JSON que TAMBIÉN tiene
// "data" — solo que es la ruta que no encontró, no la obra:
//
//   {"error":true,"statusCode":404,
//    "message":"Page not found: /api/__stale_slug_404?type=comic",
//    "data":{"path":"/api/__stale_slug_404?type=comic"}}
//
// El chequeo de antes era `if (!d?.data)` — y acá SIEMPRE hay `data`,
// error o no. O sea que la corrección de slug viejo (`_resolveCurrentSlug`,
// que existe justo para este caso — Olympus renombra sus obras cada
// tanto) nunca se disparaba: la obra se veía "sin capítulos" para
// siempre, en vez de reengancharse con el slug vigente. Reportado en vivo,
// con capturas de PrismHub, y confirmado con el pedido a mano de acá arriba.
//
// Una serie de VERDAD siempre trae un nombre. Con esto alcanza para
// distinguir las dos formas sin necesitar el `statusCode` del cuerpo
// (que ni pasa por `_get`, que solo devuelve el JSON ya parseado).
function _esSerieValida(data: unknown): data is Record<string, unknown> {
  return (
    !!data &&
    typeof data === 'object' &&
    typeof (data as Record<string, unknown>)['name'] === 'string'
  );
}

export async function detail(slug: string): Promise<PrismDetail> {
  let d = await _get<{ data: Record<string, unknown> }>(
    `${BASE}/api/series/${encodeURIComponent(slug)}?type=comic`,
  );

  // Slug viejo (la obra se renombró): buscar el vigente y reintentar UNA
  // vez. Sin esto, un título ya guardado en favoritos/historial quedaba
  // muerto para siempre con un error del servidor, aunque siguiera
  // perfectamente disponible en el sitio bajo otro slug.
  // 404 del sitio y tampoco aparece con otro slug: la obra ya no está (el
  // sitio la sacó). Visto el 2026-12-05 con una obra de la biblioteca: el
  // mensaje decía «intentá más tarde», y más tarde iba a dar lo mismo.
  let sinObra = false;
  if (!_esSerieValida(d?.data)) {
    const fue404 = (d as unknown as { statusCode?: number })?.statusCode === 404;
    const current = await _resolveCurrentSlug(slug);
    if (!current && fue404) sinObra = true;
    if (current) {
      slug = current;
      d = await _get<{ data: Record<string, unknown> }>(
        `${BASE}/api/series/${encodeURIComponent(slug)}?type=comic`,
      );
      // El reintento con el otro nombre también dio 404: la que se encontró
      // era otra obra de nombre parecido y la guardada ya no existe. Antes
      // este caso caía en «intentá más tarde» (reportado 2026-12-20).
      if ((d as unknown as { statusCode?: number })?.statusCode === 404) {
        sinObra = true;
      }
    }
  }

  // Sin este chequeo, cuando la API devuelve algo que no es el JSON
  // esperado (error 500/401, página de bloqueo, rate limit) `d.data` queda
  // undefined y la línea de abajo tiraba "cannot read property 'name' of
  // undefined" — un TypeError críptico que en la app se veía tal cual,
  // sin ninguna pista de que el problema era del servidor (confirmado en
  // vivo). Mejor un error explícito que el usuario pueda entender.
  const s = d?.data;
  if (!_esSerieValida(s)) {
    if (sinObra) throw new Error('Esta obra ya no está en Olympus');
    throw new Error('Olympus no devolvió datos para esta obra. Intentá más tarde.');
  }

  const title = (s['name'] as string) || slug;
  const cover = _portada(s['cover']);
  const description = (s['summary'] as string) || '';
  // g puede venir null/undefined dentro del array — filtrar antes de leer
  // .name, si no un solo elemento roto tumba todo el detalle.
  const genres = ((s['genres'] as { name?: string }[]) || [])
    .filter(g => g && typeof g.name === 'string')
    .map(g => g.name!.trim());

  const statusName = ((s['status'] as { name: string } | null)?.name || '').toLowerCase();
  const status = statusName.includes('activo')
    ? 'ongoing'
    : statusName.includes('final')
    ? 'completed'
    : statusName.includes('pausa') || statusName.includes('hiatus')
    ? 'hiatus'
    : undefined;

  const chapters = await _allChapters(slug);
  // Mismo criterio que con los géneros: un capítulo roto (null, o sin
  // name/id) no debe tumbar el detalle entero — se descarta y el resto
  // sigue funcionando.
  // El sitio a veces tiene el mismo capítulo subido dos veces (mismo
  // número, otro id, segundos de diferencia: medido en «El Antiguo Soberano
  // Marcial», 58 y 84). Como la lectura va por número, los dos abren lo
  // mismo: se deja solo el primero.
  const vistos = new Set<string>();
  const episodes = chapters
    .filter(c => c && c.name != null && c.id != null)
    .filter(c => !vistos.has(String(c.name)) && !!vistos.add(String(c.name)))
    .map(c => ({
      // El endpoint de lectura necesita slug + id del capítulo — viajan
      // juntos en la url ya que watch() solo recibe este string.
      title: `Capítulo ${c.name}`,
      url: `${slug}::${c.id}`,
      number: Number(c.name) || undefined,
      // Fecha de subida (ISO): la app la muestra en la lista de capítulos.
      airDate: /^\d{4}-\d{2}-\d{2}/.test(c.published_at ?? '')
        ? c.published_at.slice(0, 10)
        : undefined,
    }));

  return { title, cover, description, episodes, genres, status };
}

// ── Las páginas se piden por el NÚMERO del capítulo, no por su id ────────
//
// Medido (2026-10-27): `/api/capitulo/<obra>/<id>` contesta «Chapter not
// found» para TODOS los capítulos; el sitio ahora pide
// `/api/capitulo/<obra>/<número>` (el número de la ruta, «199», «0»).
//
// El capítulo se sigue guardando como «obra::id» A PROPÓSITO: es lo que ya
// tienen el historial y las descargas de cada usuario, y cambiarlo haría que
// los capítulos ya bajados dejaran de reconocerse. Así que al leer se busca
// el número de ese id en la lista de capítulos de la obra (que el sitio da
// con id y número), guardada en memoria para no pedirla en cada capítulo.
const _numeros = new Map<string, Map<string, string>>();
const _TOPE_DE_OBRAS = 20;

async function _numeroDelCapitulo(slug: string, id: string): Promise<string | null> {
  let deLaObra = _numeros.get(slug);
  if (!deLaObra || !deLaObra.has(id)) {
    const todos = await _allChapters(slug);
    deLaObra = new Map(todos.map(c => [String(c.id), String(c.name)]));
    _numeros.delete(slug);
    _numeros.set(slug, deLaObra);
    // Que no crezca: se van las obras leídas hace más tiempo.
    while (_numeros.size > _TOPE_DE_OBRAS) {
      _numeros.delete(_numeros.keys().next().value as string);
    }
  }
  return deLaObra.get(id) ?? null;
}

export async function watch(chapterId: string): Promise<PrismMangaWatch> {
  const sep = chapterId.indexOf('::');
  let slug = sep === -1 ? '' : chapterId.slice(0, sep);
  const id = sep === -1 ? chapterId : chapterId.slice(sep + 2);
  let numero = await _numeroDelCapitulo(slug, id);
  // La obra pudo cambiar de dirección (Olympus le renueva la marca de tiempo
  // al slug): se busca la vigente, y el id del capítulo sigue siendo el mismo.
  if (numero === null) {
    const actual = await _resolveCurrentSlug(slug);
    if (actual) {
      slug = actual;
      numero = await _numeroDelCapitulo(slug, id);
    }
  }
  if (numero === null) {
    throw new Error('Olympus ya no tiene este capítulo');
  }
  const d = await _get<{ chapter?: { pages?: string[] } }>(
    `${BASE}/api/capitulo/${encodeURIComponent(slug)}/${encodeURIComponent(numero)}?type=comic`,
  );
  return { urls: d.chapter?.pages || [] };
}
