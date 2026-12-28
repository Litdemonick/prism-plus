import { DESKTOP_UA } from '../../sdk/http';
import { stripTags, decodeEntities } from '../../sdk/html';
import type { PrismDetail, PrismItem, PrismMangaWatch, PrismEpisode } from '../../sdk/types';
import { cualquiera, conUno, elegidos, TOPE_DE_PEDIDOS } from '../../sdk/varios';

declare function sendMessage(channel: string, data: string): Promise<string>;

const BASE = 'https://zonatmo.org';

async function _get(url: string): Promise<string> {
  const raw = await sendMessage(
    'request',
    JSON.stringify([
      url,
      {
        method: 'get',
        headers: { Referer: `${BASE}/`, 'User-Agent': DESKTOP_UA },
      },
    ]),
  );
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function _buildQuery(params: Record<string, string | string[] | undefined>): string {
  const parts: string[] = [];
  for (const key of Object.keys(params)) {
    const value = params[key];
    if (!value) continue;
    if (Array.isArray(value)) {
      for (const v of value) if (v) parts.push(`${key}=${encodeURIComponent(v)}`);
    } else {
      parts.push(`${key}=${encodeURIComponent(value)}`);
    }
  }
  return parts.join('&');
}

function _fullUrl(url: string): string {
  if (url.indexOf('http') === 0) return url;
  return `${BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

// ─── Catálogo ───────────────────────────────────────────────────────────────

function _parseCatalog(html: string): PrismItem[] {
  const items: PrismItem[] = [];
  const re =
    /<a href="(https:\/\/zonatmo\.org\/library\/[a-z_]+\/\d+\/[a-z0-9-]+)">\s*<div class="thumbnail book lazy-cover" data-bg="([^"]+)">[\s\S]*?<h4 class="text-truncate" title="([^"]+)">/g;
  for (const m of html.matchAll(re)) {
    items.push({
      title: decodeEntities(m[3].trim()),
      url: m[1],
      cover: m[2],
    });
  }
  return items;
}

// Hasta qué página llegó el top semanal (null: todavía no se terminó) y lo
// que ya se mostró, para que el mensual no repita. Se reinicia en la página 1.
let _finDelSemanal: number | null = null;
const _yaEnElTop = new Set<string>();
// Con qué modo se armó lo de arriba: si cambia, se empieza de cero.
let _topModo = '';

/**
 * Los géneros que se le piden sacar al sitio: lo explícito, salvo que se quiera
 * ver, más lo que la persona eligió no mostrar en la app (`sin`).
 *
 * El sitio respeta SOLO los primeros cinco (medido 2026-12-28: el mismo género
 * en sexto lugar ya no se saca). Lo explícito son justo cinco y va siempre
 * adelante; lo demás entra solo con esa puerta abierta. Lo que no entra lo tapa
 * la app por su cuenta.
 */
function _aSacar(adultos: boolean, sin?: string[]): string[] {
  const otros = (sin ?? []).filter((g) => /^\d+$/.test(g));
  return (adultos ? otros : _GENEROS_ADULTOS).slice(0, 5);
}

/** Una página del top de la biblioteca, sin los géneros [excluidos]. */
async function _top(
  orden: 'weekly' | 'monthly',
  page: number,
  excluidos: string[],
): Promise<PrismItem[]> {
  const query = _buildQuery({
    sort: orden,
    'exclude_genders[]': excluidos,
    page: page > 1 ? String(page) : undefined,
  });
  return _parseCatalog(await _get(`${BASE}/biblioteca?${query}`));
}

export async function latest(
  page: number,
  opciones?: { adultos?: boolean; sin?: string[] },
): Promise<PrismItem[]> {
  // ── Con el modo para adultos de la app encendido, el top completo ───────
  //
  // La app manda `{adultos: true}` solo con ese modo prendido; ahí el top es
  // el del sitio tal cual, explícito incluido. Sin el dato —una app vieja o
  // el modo apagado— se queda en lo seguro.
  const adultos = opciones?.adultos === true;
  const excluidos = _aSacar(adultos, opciones?.sin);
  const modo = excluidos.join();
  // ── «Lo más leído»: primero el semanal y después el mensual ─────────────
  //
  // Pedido para el Inicio, en vez de lo último añadido. Es el «Lo más leído»
  // de la portada del sitio, con sus dos pestañas una detrás de la otra (sin
  // botones): las páginas del top semanal y, cuando se terminan (unas doce,
  // medido), las del mensual, sin repetir las que ya salieron.
  //
  // Los dos salen de la biblioteca (`sort=weekly` / `sort=monthly`, los
  // mismos enlaces «Ver todo el top» del sitio, mismo orden: medido en vivo),
  // así que siguen aceptando que se excluyan géneros. Sin eso la segunda
  // página del semanal ya traía obras explícitas (medido).
  //
  // ── Y sale de la biblioteca, no de la portada ───────────────────────────
  //
  // La portada tiene su sección de recién agregados, y era la que se usaba:
  // viene curada por el sitio y es la que le muestra a su gente. El problema
  // es que NO se puede filtrar — trae lo que sea que se haya subido, explícito
  // incluido. Se vio en vivo, con cuatro portadas que no tenían nada que hacer
  // en el Inicio de la app.
  //
  // La biblioteca ordenada por fecha de alta da lo mismo —«lo último
  // añadido»— y sí acepta que se le excluyan géneros. Se paga un orden un
  // poco menos curado a cambio de poder decir qué no se quiere ver, que en el
  // Inicio no es negociable.
  //
  // `/biblioteca` a secas devolvía el orden por defecto del sitio: por eso el
  // orden va puesto a mano.
  if (page <= 1 || modo !== _topModo) {
    _finDelSemanal = null;
    _yaEnElTop.clear();
    _topModo = modo;
  }
  if (_finDelSemanal === null) {
    const semanal = await _top('weekly', page, excluidos);
    if (semanal.length > 0) {
      for (const o of semanal) _yaEnElTop.add(o.url);
      return semanal;
    }
    _finDelSemanal = page - 1;
  }
  // Del mensual, solo lo que no estuvo en el semanal. Si una página entera
  // ya había salido, se mira la siguiente (hasta tres) para no devolver una
  // vacía: la app lo tomaría como que no hay más.
  for (let i = 0; i < 3; i++) {
    const mensual = await _top('monthly', page - _finDelSemanal + i, excluidos);
    if (mensual.length === 0) return [];
    const nuevas = mensual.filter((o) => !_yaEnElTop.has(o.url));
    for (const o of nuevas) _yaEnElTop.add(o.url);
    if (nuevas.length > 0) return nuevas;
  }
  return [];
}

export async function search(
  keyword: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  // Un tipo por pedido: con dos, el sitio se queda con el primero (medido
  // 2026-12-28). Los géneros sí los cruza: trae los que tienen TODOS.
  const tipos = elegidos(filter, 'tipo');
  if (tipos.length > 1) {
    const otros = `${keyword}|${JSON.stringify({ ...filter, tipo: [] })}`;
    return cualquiera(otros, page, tipos.slice(0, TOPE_DE_PEDIDOS), (t) =>
      search(keyword, page, conUno(filter, 'tipo', t)),
    );
  }
  const orden = filter?.['orden']?.[0] || 'likes_count';
  const query = _buildQuery({
    title: keyword.trim() || undefined,
    type: tipos[0],
    demography: filter?.['demografia']?.[0],
    status: filter?.['estado']?.[0],
    'genders[]': elegidos(filter, 'genero'),
    // Sin lo explícito, salvo que se pida a propósito. El defecto es 'no', y
    // se toma también cuando no viene filtro ninguno: ese es el caso del Home
    // y del buscador normal.
    'exclude_genders[]': _aSacar(
      filter?.['adulto']?.[0] === 'si',
      filter?.['__sin'],
    ),
    order_item: orden === 'likes_count' ? undefined : orden,
    order_dir:
      orden === 'likes_count'
        ? undefined
        : orden === 'alphabetically'
          ? 'asc'
          : 'desc',
    page: page > 1 ? String(page) : undefined,
  });
  const html = await _get(`${BASE}/biblioteca${query ? `?${query}` : ''}`);
  return _parseCatalog(html);
}

const _TYPE_OPTIONS: Record<string, string> = {
  '': 'Todos',
  manga: 'Manga',
  manhua: 'Manhua',
  manhwa: 'Manhwa',
  webtoon: 'Webtoon',
  novel: 'Novela',
  comic: 'Comic',
  one_shot: 'One shot',
  doujinshi: 'Doujinshi',
  oel: 'OEL',
};

const _DEMOGRAPHY_OPTIONS: Record<string, string> = {
  '': 'Todas',
  seinen: 'Seinen',
  shoujo: 'Shoujo',
  shounen: 'Shounen',
  josei: 'Josei',
  kodomo: 'Kodomo',
};

const _STATUS_OPTIONS: Record<string, string> = {
  '': 'Todos',
  ongoing: 'En emisión',
  completed: 'Completado',
  ended: 'Finalizado',
  hiatus: 'En pausa',
  cancelled: 'Cancelado',
};

// Lista agregada en vivo desde los checkboxes reales del formulario de
// filtros del catálogo (confirmado en vivo, ?genders[]=N funciona). El
// sitio acumuló etiquetas de años sin depurar — hay bastante duplicado
// en español/inglés ("Shonen"/"Shounen", "Acción"/"Action", etc.), pero es
// lo que el catálogo real ofrece.
const _GENRE_OPTIONS: Record<string, string> = {
  '': 'Todos',
  '1': 'Acción', '2': 'Aventura', '3': 'Comedia', '4': 'Drama', '5': 'Fantasía',
  '6': 'Horror', '7': 'Misterio', '8': 'Romance', '9': 'Ciencia Ficción',
  '10': 'Slice of Life', '11': 'Deportes', '12': 'Sobrenatural', '13': 'Thriller',
  '14': 'Histórico', '15': 'Psicológico', '16': 'Isekai', '17': 'Mecha',
  '18': 'Escolar', '19': 'Ecchi', '20': 'Harem', '22': 'Recuentos de la vida',
  '23': 'Shoujo', '24': 'Regresión', '25': 'Familia', '26': 'Magia', '27': '+18',
  '28': 'Vida Escolar', '29': 'Smut', '30': 'Boys Love', '31': 'Yaoi',
  '32': 'Adulto', '33': 'Maduro', '34': 'Supernatural', '35': 'Girls Love',
  '36': 'Reencarnación', '37': 'Tragedia', '38': 'Transmigración', '39': 'Sistema',
  '40': 'Harem Inverso', '41': 'Artes Marciales', '42': 'Shonen', '43': 'Militar',
  '44': 'Gore', '46': 'Deporte', '47': 'Apocalíptico', '48': 'Supervivencia',
  '49': 'Realidad Virtual', '50': 'Demonios', '51': 'Josei', '52': 'Yuri',
  '53': 'Seinen', '54': 'Género Bender', '56': 'Parodia', '57': 'Vampiros',
  '58': 'Superpoderes', '59': 'Samurái', '62': 'Ciberpunk', '64': 'Guerra',
  '65': 'Policiaco', '66': 'Crimen', '68': 'Traps', '73': 'Shounen',
  '76': 'Action', '77': 'Adventure', '78': 'Fantasy', '80': 'BL (Boys Love)',
  '83': 'Comedy', '84': 'School', '86': 'Novela', '87': 'Historical',
  '90': 'Military', '92': 'Doujinshi', '99': 'Sports', '101': 'Psychological',
  '102': 'Mystery', '104': 'Oneshot', '106': 'Manhwa', '107': 'Manga',
  '111': 'Academia', '114': 'Webtoon', '119': 'Reincarnation', '124': 'Viaje en el tiempo',
  '127': 'Time Travel',
  // Los que el sitio fue sumando (formulario leído el 2026-12-28). Quedan
  // afuera los que no son géneros: nombres de grupos, chistes y edades.
  '63': 'Música', '79': 'Gender Bender', '82': 'Fantasía urbana', '85': 'Music',
  '88': 'Mitología', '91': 'Gourmet', '94': 'Shonen-ai', '95': 'Shonen-ai (Yaoi Soft)',
  '96': 'Yaoi (Soft)', '103': 'Vampire', '105': 'Vida Cotidiana', '108': 'School Life',
  '110': 'Premiados', '112': 'Cultivo', '116': 'Videojuegos', '121': 'Fantasía oscura',
  '122': 'Suspense', '128': 'Venganza', '129': 'Shounen Ai', '131': 'Sci-Fi',
  '132': 'Omegaverse', '134': 'Antihéroe', '138': 'Murim', '147': 'Detective',
  '152': 'Universitarios', '158': 'Oficina', '164': 'Mafia',
};

const _ORDER_OPTIONS: Record<string, string> = {
  likes_count: 'Más gustados',
  score: 'Mejor puntuados',
  creation: 'Agregados hace poco',
  release_date: 'Fecha de estreno',
  num_chapters: 'Más capítulos',
  alphabetically: 'A - Z',
};

// ─── La puerta a contenido para adultos ─────────────────────────────────────
//
// ZonaTMO no tiene un interruptor de «solo apto»: lo marca con GÉNEROS, y su
// biblioteca acepta `exclude_genders[]`. Estos cinco son los que marcan
// contenido explícito, sacados del propio formulario de filtros del sitio
// (131 géneros, leídos de su HTML).
//
// Ecchi (19) queda FUERA de la lista a propósito: es sugerente, no explícito,
// y sacarlo se llevaría media biblioteca de manga normal. Yaoi, Yuri, BL y GL
// tampoco entran: son de a quién le gusta quién, no de cuánto se muestra.
//
// Medido contra la red: de las 24 obras más recientes, excluir estos cinco
// deja fuera exactamente las cuatro explícitas y ninguna más.
const _GENEROS_ADULTOS = ['27', '32', '123', '29', '33'];

export async function createFilter(): Promise<Record<string, unknown>> {
  return {
    // Primero, y con `adultOption`: es la marca con la que PrismHub reconoce
    // una puerta a contenido para adultos. Con ella, el app manda SIEMPRE el
    // valor seguro desde el Inicio y desde el buscador normal, y solo la abre
    // dentro de la Zona +18.
    adulto: {
      title: 'Contenido adulto',
      options: { no: 'No', si: 'Sí' },
      default: 'no',
      adultOption: 'si',
      min: 1,
      max: 1,
    },
    orden: { title: 'Orden', options: _ORDER_OPTIONS, default: 'likes_count', min: 1, max: 1 },
    tipo: { title: 'Tipo', options: _TYPE_OPTIONS, default: '', min: 1, max: TOPE_DE_PEDIDOS, combina: 'cualquiera' },
    demografia: { title: 'Demografía', options: _DEMOGRAPHY_OPTIONS, default: '', min: 1, max: 1 },
    estado: { title: 'Estado', options: _STATUS_OPTIONS, default: '', min: 1, max: 1 },
    genero: { title: 'Género', options: _GENRE_OPTIONS, default: '', min: 1, max: 6, combina: 'todos', excluye: true },
  };
}

// ─── Detalle ────────────────────────────────────────────────────────────────

export async function detail(url: string): Promise<PrismDetail> {
  const fullUrl = _fullUrl(url);
  const html = await _get(fullUrl);

  // ── El sitio rediseñó la ficha (medido 2026-12-06) ─────────────────────
  //
  // El encabezado pasó a clases `zt-hd__*`: el título va en
  // `<h1 class="zt-hd__title">`, la portada en `.zt-hd__cover img`, los
  // géneros en `.zt-hd__genre` y el estado en `.zt-hd__state--…`. Con los
  // patrones viejos la ficha llegaba SIN título ni portada (la app mostraba
  // «Sin título» en la ficha y en el lector, y el historial lo guardaba así).
  // Se prueba primero lo nuevo, después lo viejo (por si el sitio vuelve
  // atrás) y al final las etiquetas `og:` de la página.
  const titleHtml =
    /<h1 class="zt-hd__title[^"]*"[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ??
    /<h1 class="element-title[^"]*">([\s\S]*?)<\/h1>/i.exec(html)?.[1] ??
    '';
  // El viejo traía un <small>(2022)</small> con el año dentro del h1.
  let title = decodeEntities(
    stripTags(titleHtml.replace(/<small[\s\S]*?<\/small>/gi, '')),
  ).trim();
  if (!title) {
    const og = /<meta property="og:title" content="([^"]+)"/i.exec(html)?.[1] ?? '';
    title = decodeEntities(og)
      .replace(/^Ver\s+/i, '')
      .replace(/\s+Online Gratis\s*\|.*$/i, '')
      .replace(/\s*\|\s*ZonaTMO\s*$/i, '')
      .trim();
  }
  const cover =
    /<div class="zt-hd__cover">\s*<img src="([^"]+)"/i.exec(html)?.[1] ??
    /<img class="book-thumbnail" src="([^"]+)"/i.exec(html)?.[1] ??
    /<meta property="og:image" content="([^"]+)"/i.exec(html)?.[1];
  const description = stripTags(
    /<p[^>]*id="manga-synopsis"[^>]*>([\s\S]*?)<\/p>/i.exec(html)?.[1] ?? '',
  ).trim();

  const genres: string[] = [];
  for (const m of html.matchAll(/class="zt-hd__genre"[^>]*>\s*([^<]+?)\s*</g)) {
    genres.push(decodeEntities(m[1].trim()));
  }
  if (genres.length === 0) {
    for (const m of html.matchAll(
      /class="badge badge-primary py-2 px-4 mx-1 my-2"\s*href="https:\/\/zonatmo\.org\/biblioteca\?genders\[\]=\d+">\s*([^<]+?)\s*</g,
    )) {
      genres.push(decodeEntities(m[1].trim()));
    }
  }

  const estadoNuevo = /zt-hd__state--([a-z]+)/i.exec(html)?.[1];
  const statusText = /class="book-status [a-z]+">(?:[\s\S]*?<\/span>)?\s*([^<]+)</i.exec(html)?.[1]?.trim();
  const status: PrismDetail['status'] =
    estadoNuevo === 'publishing' || statusText === 'En curso'
      ? 'ongoing'
      : estadoNuevo === 'ended' || statusText === 'Completado' || statusText === 'Finalizado'
        ? 'completed'
        : estadoNuevo === 'hiatus' || statusText === 'Hiatus'
          ? 'hiatus'
          : undefined;

  // Las cifras del encabezado: «2026 Estreno», «4.5 Puntuación».
  const cifras = new Map<string, string>();
  for (const m of html.matchAll(
    /<b[^>]*>(?:<i[^>]*><\/i>)?\s*([^<]*?)\s*<\/b>\s*<span>([^<]+)<\/span>/g,
  )) {
    cifras.set(m[2].trim().toLowerCase(), m[1].trim());
  }
  const anio = parseInt(cifras.get('estreno') ?? '', 10);
  const puntaje = parseFloat(cifras.get('puntuación') ?? '');

  // Autor y otros títulos, para la sección «Detalles» de la app. «Subido
  // por» y «Actualizado» son del sitio, no de la obra: quedan afuera.
  const extra: Record<string, string> = {};
  for (const m of html.matchAll(/<dt>\s*([^<]+?)\s*<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g)) {
    const clave = decodeEntities(m[1].trim());
    if (/^(subido por|actualizado)$/i.test(clave)) continue;
    const valor = decodeEntities(stripTags(m[2]).replace(/\s+/g, ' ')).trim();
    if (valor) extra[clave] = valor;
  }
  // Lo que el encabezado muestra y la ficha no traía (pedido): el tipo y
  // la demografía de la línea de arriba del título («manga · shounen») y
  // las visitas de las cifras («516 K Visitas»). La puntuación y el año ya
  // van en sus campos propios, y los capítulos los cuenta la app.
  const kicker = /<p class="zt-hd__kicker">([\s\S]*?)<\/p>/i.exec(html)?.[1] ?? '';
  const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const tipo = /<a[^>]*>\s*([^<]+?)\s*<\/a>/i.exec(kicker)?.[1];
  if (tipo) extra['Tipo'] = mayuscula(decodeEntities(tipo));
  const demografia = /<span>\s*([^<]+?)\s*<\/span>/i.exec(kicker)?.[1];
  if (demografia) extra['Demografía'] = mayuscula(decodeEntities(demografia));
  const visitas = cifras.get('visitas');
  if (visitas) extra['Visitas'] = visitas;

  const otros: string[] = [];
  const alt = /<p class="zt-hd__alt">([\s\S]*?)<\/p>/i.exec(html)?.[1];
  if (alt) otros.push(decodeEntities(stripTags(alt)).trim());
  const lista = /<details class="zt-hd__alts[^"]*"[^>]*>([\s\S]*?)<\/details>/i.exec(html)?.[1];
  if (lista) {
    for (const m of lista.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)) {
      otros.push(decodeEntities(stripTags(m[1])).trim());
    }
  }
  const otrosUnicos = [...new Set(otros.filter((o) => o && o !== title))];
  // Con « | » y no con coma: los títulos largos llevan comas adentro, y la
  // app corta la lista sin dudas en «|» (ver DatosEnPastillas).
  if (otrosUnicos.length > 0) extra['Títulos alternativos'] = otrosUnicos.join(' | ');

  // Cada capítulo puede tener varios grupos de traducción subidos — se usa
  // el primer link "Leer online" listado (el que el sitio muestra primero
  // por defecto), igual que hace el propio botón principal del sitio.
  const episodes: PrismEpisode[] = [];
  const chapterRe =
    /data-number="([0-9.]+)">\s*Capítulo [0-9.]+\s*<\/span>[\s\S]*?<a href="(https:\/\/zonatmo\.org\/view_uploads\/\d+)" class="btn btn-sm btn-primary">/g;
  const capitulos = [...html.matchAll(chapterRe)];
  capitulos.forEach((m, i) => {
    const num = parseFloat(m[1]);
    // La fecha de subida va dentro del mismo capítulo, después del botón
    // «Leer online» (dd/mm/aaaa junto al ícono de calendario).
    const desde = (m.index ?? 0) + m[0].length;
    const hasta = capitulos[i + 1]?.index ?? html.length;
    const f = /fa-calendar[^>]*><\/i>\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(
      html.slice(desde, hasta),
    );
    episodes.push({
      title: `Capítulo ${m[1]}`,
      url: m[2],
      number: Number.isFinite(num) ? num : undefined,
      airDate: f ? `${f[3]}-${f[2]}-${f[1]}` : undefined,
    });
  });
  episodes.reverse();

  return {
    title,
    cover,
    description,
    genres,
    episodes,
    status,
    year: Number.isFinite(anio) && anio > 0 ? anio : undefined,
    rating: Number.isFinite(puntaje) && puntaje > 0 ? puntaje : undefined,
    extra: Object.keys(extra).length > 0 ? extra : undefined,
  };
}

// ─── Lectura ────────────────────────────────────────────────────────────────

// ZonaTMO sirve páginas tanto desde /chapters/ como desde su proxy /i/.
// Se leen imágenes, no preloads ni URLs dentro de scripts. La clase del lector
// permite conservar las páginas ante otro cambio de CDN sin incluir portadas.
export async function watch(url: string): Promise<PrismMangaWatch> {
  const html = await _get(_fullUrl(url));
  const urls: string[] = [];
  const vistos = new Set<string>();
  const limpio = html.replace(/<!--[^]*?-->|<script\b[^]*?<\/script\s*>/gi, '');
  for (const imagen of limpio.matchAll(/<img\b[^>]*>/gi)) {
    const atributos: Record<string, string> = {};
    for (const a of imagen[0].matchAll(/([\w-]+)\s*=\s*(["'])([^]*?)\2/g)) {
      atributos[a[1].toLowerCase()] = decodeEntities(a[3]).trim();
    }
    const delLector = /(?:^|\s)reader-image(?:\s|$)/.test(atributos['class'] || '');
    for (const clave of ['data-src', 'data-lazy-src', 'src']) {
      const valor = atributos[clave];
      if (!valor) continue;
      const pagina = valor.startsWith('//') ? `https:${valor}`
        : valor.startsWith('/') ? `${BASE}${valor}` : valor;
      if (!/^https?:\/\/[^/\s]+\/\S+$/i.test(pagina)) continue;
      const rutaConocida = /^https:\/\/(?:[a-z0-9.-]+\.)?zonatmo\.org(?::\d+)?\/(?:chapters|i)\//i.test(pagina);
      if (!delLector && !rutaConocida) continue;
      if (!vistos.has(pagina)) { vistos.add(pagina); urls.push(pagina); }
      break;
    }
  }
  return { urls, headers: { Referer: `${BASE}/` } };
}
