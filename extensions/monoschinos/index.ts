import { DESKTOP_UA } from '../../sdk/http';
import { decodeEntities, stripTags } from '../../sdk/html';
import { b64decode } from '../../sdk/embeds';
import { borrados, fichaDe, motivoSinVideo, resolverServidor } from './servidores';
import type { PrismDetail, PrismItem, PrismWatch, PrismStream, PrismEpisode } from '../../sdk/types';
import { cualquiera, conUno, elegidos, TOPE_DE_PEDIDOS } from '../../sdk/varios';

declare function sendMessage(channel: string, data: string): Promise<string>;

const BASE = 'https://monoschinos.st';

async function _get(url: string, extra?: Record<string, string>): Promise<string> {
  const raw = await sendMessage(
    'request',
    JSON.stringify([
      url,
      { method: 'get', headers: { Referer: `${BASE}/`, 'User-Agent': DESKTOP_UA, ...extra } },
    ]),
  );
  try {
    const v = JSON.parse(raw);
    return typeof v === 'string' ? v : raw;
  } catch {
    return raw;
  }
}

/** Pedido a la API de episodios del sitio, que contesta JSON. */
async function _getJson<T>(url: string): Promise<T | null> {
  try {
    const txt = await _get(url, { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' });
    return JSON.parse(txt) as T;
  } catch {
    return null;
  }
}

function _fullUrl(url: string): string {
  if (url.indexOf('http') === 0) return url;
  return `${BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

// ─── Catálogo ───────────────────────────────────────────────────────────────

/**
 * Tarjetas del catálogo y de la búsqueda (medido 2026-12-24, las dos iguales).
 *
 * La portada carga en diferido: `src` es el mismo marcador gris para todas
 * (`/img/anime.png`) y la real está en `data-src`. El título no tiene etiqueta
 * propia en la tarjeta: viene en el `alt` de la imagen.
 */
function _parseCatalog(html: string): PrismItem[] {
  const items: PrismItem[] = [];
  const vistos: Record<string, boolean> = {};
  const re =
    /<a href="(https:\/\/monoschinos\.st\/anime\/[^"]+)" class="card-wrap[^"]*">[\s\S]{0,800}?(<img[^>]*>)/g;
  for (const m of html.matchAll(re)) {
    if (vistos[m[1]]) continue;
    vistos[m[1]] = true;
    const img = m[2];
    const titulo = decodeEntities((/\salt="([^"]*)"/.exec(img)?.[1] ?? '').trim());
    if (!titulo) continue;
    const portada = /data-src="([^"]+)"/.exec(img)?.[1] ?? /\ssrc="([^"]+)"/.exec(img)?.[1];
    items.push({ title: titulo, url: m[1], cover: portada ? _fullUrl(portada) : undefined });
  }
  return items;
}

/**
 * «Últimos capítulos» de la portada: devuelve EPISODIOS (/ver/<slug>-episodio-N).
 *
 * La tarjeta trae un banner apaisado (`thumbs/portada`), que en nuestras
 * tarjetas verticales se ve recortado; la vertical se busca después en la
 * ficha de cada serie, ver `_conPortadaVertical`.
 */
/**
 * Una tarjeta por serie en lo recién salido: cuando una serie estrena varios
 * episodios el mismo día, la portada los lista uno por uno y se veían tarjetas
 * repetidas (reportado con captura, 2026-12-24). Se deja la del episodio más
 * alto, en el lugar donde apareció la serie por primera vez. Latino y
 * castellano son series distintas en el sitio (otra dirección), así que no se
 * juntan.
 */
function _unaPorSerie(items: PrismItem[]): PrismItem[] {
  const serieDe = (url: string) => /\/ver\/(.+?)-episodio-[\d.]+\/?$/i.exec(url)?.[1] ?? url;
  const numero = (x: PrismItem) => parseFloat(/-episodio-([\d.]+)\/?$/i.exec(x.url)?.[1] ?? '0') || 0;
  const lugar = new Map<string, number>();
  const salida: PrismItem[] = [];
  for (const x of items) {
    const s = serieDe(x.url);
    const i = lugar.get(s);
    if (i === undefined) {
      lugar.set(s, salida.length);
      salida.push(x);
    } else if (numero(x) > numero(salida[i])) {
      salida[i] = x;
    }
  }
  return salida;
}

function _parseRecientes(html: string): PrismItem[] {
  const i = html.indexOf('>Últimos capítulos<');
  if (i < 0) return [];
  const fin = html.indexOf('Series recientes', i);
  const seccion = html.slice(i, fin > i ? fin : undefined);
  const items: PrismItem[] = [];
  const re =
    /<a href="(https:\/\/monoschinos\.st\/ver\/[^"]+)" class="card-wrap[^"]*">[\s\S]{0,600}?<img[^>]*\ssrc="([^"]+)"[\s\S]{0,1600}?<h3[^>]*>([^<]+)<\/h3>/g;
  for (const m of seccion.matchAll(re)) {
    const n = /-episodio-(\d+(?:\.\d+)?)$/.exec(m[1])?.[1];
    items.push({
      title: decodeEntities(m[3].trim()),
      url: m[1],
      cover: m[2],
      update: n ? `Ep. ${n}` : undefined,
    });
  }
  return items;
}

/**
 * Cambia el banner apaisado de cada episodio por la portada vertical de su serie.
 *
 * `/anime/<slug-del-episodio>` abre la ficha aunque la dirección «oficial» de
 * la serie lleve `-sub-espanol` al final (medido: 20 de 20 contestaron 200 con
 * su `thumbs/imagen`). De a seis pedidos y con plazo de 6 s: cumplido, lo que no
 * llegó se queda con el banner. Nunca se pierde un ítem por su portada.
 */
async function _conPortadaVertical(items: PrismItem[]): Promise<PrismItem[]> {
  const slugDe = (url: string) => /\/ver\/([a-z0-9-]+)-episodio-[\d.]+$/i.exec(url)?.[1] ?? null;
  const pendientes = [
    ...new Set(items.map((x) => slugDe(x.url)).filter((x): x is string => !!x)),
  ];
  if (!pendientes.length) return items;

  const portadas = new Map<string, string>();
  let vencido = false;
  const plazo = new Promise<void>((r) =>
    setTimeout(() => {
      vencido = true;
      r();
    }, 6000),
  );
  const obrero = async () => {
    while (pendientes.length && !vencido) {
      const slug = pendientes.pop();
      if (!slug) return;
      try {
        const html = await _get(`${BASE}/anime/${slug}`);
        const m = /(?:data-)?src="([^"]*thumbs\/imagen\/[^"]+)"/.exec(html);
        if (m) portadas.set(slug, m[1]);
      } catch {
        // Esta serie se queda con su banner.
      }
    }
  };
  await Promise.race([
    Promise.all([obrero(), obrero(), obrero(), obrero(), obrero(), obrero()]),
    plazo,
  ]);

  return items.map((x) => {
    const slug = slugDe(x.url);
    const mejor = slug ? portadas.get(slug) : undefined;
    return mejor ? { ...x, cover: mejor } : x;
  });
}

export async function latest(page: number): Promise<PrismItem[]> {
  // Página 1: lo recién salido de la portada. Desde la 2 sigue el catálogo,
  // porque la portada no se pagina.
  if (page <= 1) {
    try {
      const recientes = _parseRecientes(await _get(BASE));
      if (recientes.length) return await _conPortadaVertical(_unaPorSerie(recientes));
    } catch {
      // Sin portada se sigue por el catálogo.
    }
  }
  return _parseCatalog(await _get(`${BASE}/animes${page > 1 ? `?p=${page}` : ''}`));
}

export async function search(
  keyword: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  const kw = keyword.trim();
  // El buscador es su propia ruta, sin filtros y SIN páginas: la página 2
  // vuelve vacía siempre (medido con «naruto», 15 resultados, y «kimetsu»).
  if (kw) {
    if (page > 1) return [];
    return _parseCatalog(await _get(`${BASE}/buscar?q=${encodeURIComponent(kw)}`));
  }
  // De Tipo acepta uno solo: con dos contesta un error (medido 2026-12-28).
  const tipos = elegidos(filter, 'categoria');
  if (tipos.length > 1) {
    const otros = JSON.stringify({ ...filter, categoria: [] });
    return cualquiera(otros, page, tipos.slice(0, TOPE_DE_PEDIDOS), (t) =>
      search('', page, conUno(filter, 'categoria', t)),
    );
  }
  const partes: string[] = [];
  // Varios géneros se combinan como «cualquiera de estos» (medido: vampiros 59
  // + yuri 44 → los dos juntos, 103). Van repetidos, igual que el formulario.
  for (const g of filter?.genero ?? []) {
    if (g) partes.push(`genero%5B%5D=${encodeURIComponent(g)}`);
  }
  for (const clave of ['categoria', 'fecha', 'letra']) {
    const v = elegidos(filter, clave)[0];
    if (v) partes.push(`${clave}=${encodeURIComponent(v)}`);
  }
  if (page > 1) partes.push(`p=${page}`);
  return _parseCatalog(await _get(`${BASE}/animes${partes.length ? `?${partes.join('&')}` : ''}`));
}

// Los filtros del formulario del sitio, con sus valores tal cual.
// Comprobados en vivo: cada uno cambia el resultado (género+año, letra,
// categoría con página 2, año 1990).

const _GENERO_OPTIONS: Record<string, string> = {
  '': 'Todos',
  'accion': 'Acción',
  'artes-marciales': 'Artes Marciales',
  'aventura': 'Aventura',
  'aenime': 'Aenime',
  'blu-ray': 'Blu-ray',
  'carreras': 'Carreras',
  'castellano': 'Castellano',
  'ciencia-ficcion': 'Ciencia Ficción',
  'comedia': 'Comedia',
  'cyberpunk': 'Cyberpunk',
  'dementia': 'Dementia',
  'demonios': 'Demonios',
  'deportes': 'Deportes',
  'drama': 'Drama',
  'ecchi': 'Ecchi',
  'escolares': 'Escolares',
  'espacial': 'Espacial',
  'fantasia': 'Fantasía',
  'gore': 'Gore',
  'harem': 'Harem',
  'historico': 'Histórico',
  'historia-paralela': 'Historia paralela',
  'horror': 'Horror',
  'isekai': 'Isekai',
  'josei': 'Josei',
  'latino': 'Latino',
  'lucha': 'Lucha',
  'magia': 'Magia',
  'mecha': 'Mecha',
  'militar': 'Militar',
  'misterio': 'Misterio',
  'monogatari': 'Monogatari',
  'musica': 'Música',
  'parodias': 'Parodias',
  'policia': 'Policía',
  'psicologico': 'Psicológico',
  'recuerdos-de-la-vida': 'Recuerdos de la vida',
  'romance': 'Romance',
  'samurai': 'Samurai',
  'seinen': 'Seinen',
  'shojo': 'Shojo',
  'shonen': 'Shonen',
  'sobrenatural': 'Sobrenatural',
  'suspenso': 'Suspenso',
  'vampiros': 'Vampiros',
  'yaoi': 'Yaoi',
  'yuri': 'Yuri',
};

const _CATEGORIA_OPTIONS: Record<string, string> = {
  '': 'Todas',
  'anime': 'Anime',
  'ova': 'Ova',
  'pelicula': 'Película',
  'especial': 'Especial',
  'corto': 'Corto',
  'ona': 'Ona',
  'donghua': 'Donghua',
  'sin-censura': 'Sin Censura',
  'preestreno': 'Preestreno',
  'pelicula-1080p': 'Película 1080p',
  'audio-japones': 'Audio Japonés',
};

const _ANIO_OPTIONS: Record<string, string> = { '': 'Todos' };
for (let a = 2026; a >= 1982; a--) _ANIO_OPTIONS[String(a)] = String(a);

const _LETRA_OPTIONS: Record<string, string> = { '': 'Todas', '09': '0-9' };
for (let i = 0; i < 26; i++) {
  const l = String.fromCharCode(65 + i);
  _LETRA_OPTIONS[l] = l;
}

export async function createFilter(): Promise<Record<string, unknown>> {
  return {
    genero: { title: 'Género', options: _GENERO_OPTIONS, default: '', min: 1, max: 10, combina: 'cualquiera' },
    categoria: { title: 'Tipo', options: _CATEGORIA_OPTIONS, default: '', min: 1, max: TOPE_DE_PEDIDOS, combina: 'cualquiera' },
    fecha: { title: 'Año', options: _ANIO_OPTIONS, default: '', min: 1, max: 1 },
    letra: { title: 'Letra', options: _LETRA_OPTIONS, default: '', min: 1, max: 1 },
  };
}

// ─── Detalle ────────────────────────────────────────────────────────────────

interface _ListaDeEpisodios {
  paginate_url?: string;
  perpage?: number | string;
  eps?: { num: number }[];
}
interface _PaginaDeEpisodios {
  caps?: { episodio: number; url: string; thumb?: string }[];
}

/**
 * Los episodios NO vienen en el HTML de la ficha: la página los pide a su API.
 *
 *   `data-ajax` de `.caplist` → { eps: [{num}], perpage: 50, paginate_url }
 *   `paginate_url?p=N`        → { caps: [{episodio, url, thumb}] } de a 50
 *
 * Se piden todas las páginas, de a seis y con plazo de 6 s (One Piece: 1180
 * episodios, 24 páginas, ~0,26 s cada una). Si alguna no llega a tiempo, sus
 * números se completan con la forma de dirección de las que sí llegaron
 * (`/ver/<slug>-episodio-N`, la misma en todas las medidas). Ningún episodio
 * que el sitio lista se pierde por una página lenta.
 */
async function _episodios(html: string): Promise<PrismEpisode[]> {
  const ajax = /class="caplist"[^>]*data-ajax="([^"]+)"/.exec(html)?.[1];
  if (!ajax) return [];
  const lista = await _getJson<_ListaDeEpisodios>(decodeEntities(ajax));
  const numeros = (lista?.eps ?? []).map((e) => Number(e.num)).filter((n) => !isNaN(n));
  if (!lista?.paginate_url || !numeros.length) return [];

  const porPagina = Number(lista.perpage) || 50;
  const paginas = Math.ceil(numeros.length / porPagina);
  const pendientes: number[] = [];
  for (let p = 1; p <= paginas; p++) pendientes.push(p);

  const encontrados = new Map<number, { url: string; thumb?: string }>();
  let vencido = false;
  const plazo = new Promise<void>((r) =>
    setTimeout(() => {
      vencido = true;
      r();
    }, 6000),
  );
  const obrero = async () => {
    while (pendientes.length && !vencido) {
      const p = pendientes.shift();
      if (!p) return;
      const pagina = await _getJson<_PaginaDeEpisodios>(`${lista.paginate_url}?p=${p}`);
      for (const c of pagina?.caps ?? []) {
        if (c?.url) encontrados.set(Number(c.episodio), { url: c.url, thumb: c.thumb });
      }
    }
  };
  await Promise.race([
    Promise.all([obrero(), obrero(), obrero(), obrero(), obrero(), obrero()]),
    plazo,
  ]);

  // Forma de dirección, sacada de un episodio real que sí llegó.
  let molde: ((n: number) => string) | null = null;
  for (const [n, e] of encontrados) {
    const m = new RegExp(`^(.*-episodio-)${String(n).replace('.', '\\.')}$`).exec(e.url);
    if (m) {
      const prefijo = m[1];
      molde = (x) => `${prefijo}${x}`;
      break;
    }
  }

  const episodios: PrismEpisode[] = [];
  for (const n of [...new Set(numeros)].sort((a, b) => a - b)) {
    const e = encontrados.get(n);
    const url = e?.url ?? molde?.(n);
    if (!url) continue;
    episodios.push({ title: `Episodio ${n}`, url, thumbnail: e?.thumb, number: n });
  }
  return episodios;
}

export async function detail(url: string): Promise<PrismDetail> {
  // Viene de «Últimos capítulos»: la ficha vive en /anime/<slug-del-episodio>.
  const deEpisodio = /\/ver\/([a-z0-9-]+)-episodio-[\d.]+$/i.exec(url);
  if (deEpisodio) url = `${BASE}/anime/${deEpisodio[1]}`;
  const html = await _get(_fullUrl(url));

  const title = decodeEntities((/<h1[^>]*>([^<]+)<\/h1>/i.exec(html)?.[1] ?? '').trim());
  const portada = /(?:data-)?src="([^"]*thumbs\/imagen\/[^"]+)"/.exec(html)?.[1];

  // La sinopsis completa está bajo «Sobre la serie»; arriba hay una recortada.
  const description = decodeEntities(
    stripTags(
      /Sobre la serie<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/i.exec(html)?.[1] ??
        /<!-- Sinopsis -->\s*<p[^>]*>([\s\S]*?)<\/p>/i.exec(html)?.[1] ??
        '',
    ).trim(),
  );

  const genres: string[] = [];
  for (const m of html.matchAll(/href="https:\/\/monoschinos\.st\/genero\/[^"]*"[^>]*>\s*([^<]{2,30})</g)) {
    const g = decodeEntities(m[1].trim());
    if (g && genres.indexOf(g) === -1) genres.push(g);
  }

  // «Estado»: el sitio dice «Estreno» para lo que sigue saliendo (One Piece) y
  // «Finalizado» para lo terminado (Naruto).
  const estado = /Estado<\/dt>\s*<dd[^>]*>([^<]+)</i.exec(html)?.[1]?.trim().toLowerCase();
  const status: PrismDetail['status'] =
    estado === 'estreno' || estado === 'en emisión' || estado === 'emision'
      ? 'ongoing'
      : estado === 'finalizado'
        ? 'completed'
        : estado === 'próximamente' || estado === 'proximamente'
          ? 'upcoming'
          : undefined;

  return {
    title,
    cover: portada ? _fullUrl(portada) : undefined,
    description,
    genres,
    episodes: await _episodios(html),
    status,
  };
}

// ─── Reproducción ───────────────────────────────────────────────────────────

/**
 * Orden de los botones: el primero es con el que arranca la app. Medido el
 * 2026-12-24, todos los servidores en cada episodio y ya sin los borrados:
 *
 *   Voe        9/9   2,3 s  HLS, elige entre 1080p y 720p
 *   Savefiles  3/3   0,7 s  HLS 1080p (los otros seis estaban borrados)
 *   Mixdrop    9/9   1,0 s  mp4
 *   Mp4upload 10/10  1,0 s  mp4
 *   Uqload     1/1   2,1 s  HLS
 *
 * Voe primero por las calidades; los mp4 de atrás abren rápido pero sin
 * elegir calidad. Lo que no está en la lista va al final.
 */
const _ORDEN = ['Voe', 'Savefiles', 'Mixdrop', 'Mp4upload', 'Byse', 'Uqload'];

export async function watch(url: string): Promise<PrismWatch> {
  // Camino corto: la app pide resolver UN servidor puntual.
  if (url.indexOf('http') === 0 && url.indexOf('monoschinos.st') === -1) {
    try {
      const res = await resolverServidor(url, `${BASE}/`);
      if (res && res.url) {
        return {
          streams: [{ url: res.url, quality: fichaDe(url)?.boton ?? 'Servidor', headers: res.headers, nativo: true }],
        };
      }
    } catch (e) {
      console.log(`[mc] no se pudo resolver ${url.slice(0, 50)}: ${e}`);
    }
    return { streams: [], reason: 'resolve_failed' };
  }

  const html = await _get(_fullUrl(url));

  // Cada servidor es un <button data-player="BASE64">etiqueta</button>. El set
  // cambia de un episodio a otro, así que se lee lo que haya.
  const botones: { nombre: string; url: string }[] = [];
  const vistos: Record<string, boolean> = {};
  for (const m of html.matchAll(/data-player="([^"]+)"[^>]*>\s*([^<]*)</g)) {
    let embed = '';
    try {
      embed = b64decode(m[1]).trim();
    } catch {
      continue;
    }
    if (embed.indexOf('http') !== 0 || vistos[embed]) continue;
    vistos[embed] = true;
    // Se decide por HOST, no por la etiqueta: el sitio rotula «filemoon» a Byse.
    const ficha = fichaDe(embed);
    if (!ficha || !ficha.nativo) {
      console.log(`[mc] servidor sin reproducción en la app, no se ofrece: ${m[2].trim()} ${embed.slice(0, 50)}`);
      continue;
    }
    botones.push({ nombre: ficha.boton, url: embed });
  }

  // Vídeos borrados que el sitio sigue listando: se sacan (ver `borrados`).
  const fuera = await borrados(
    botones.map((b) => b.url),
    `${BASE}/`,
  );
  for (const u of fuera) console.log(`[mc] vídeo borrado en el servidor, no se ofrece: ${u.slice(0, 50)}`);

  const lugar = (n: string) => {
    const i = _ORDEN.indexOf(n);
    return i < 0 ? _ORDEN.length : i;
  };
  const streams: PrismStream[] = botones
    .filter((b) => !fuera.has(b.url))
    .sort((a, b) => lugar(a.nombre) - lugar(b.nombre))
    .map((b) => ({ url: b.url, quality: b.nombre, nativo: true }));

  if (!streams.length) {
    return { streams, reason: motivoSinVideo(botones.map((b) => b.url), fuera) };
  }
  return { streams };
}
