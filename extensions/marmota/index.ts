import type { PrismDetail, PrismEpisode, PrismItem, PrismMangaWatch } from '../../sdk/types';
import { elegidos } from '../../sdk/varios';

declare function sendMessage(channel: string, data: string): Promise<string>;

// ─── Marmota Comics ─────────────────────────────────────────────────────────
//
// Cómics occidentales traducidos al español (DC, Marvel, Image, IDW, Dark
// Horse…). Es un WordPress con el tema Madara, el de casi todos los sitios de
// manga, así que todo sale de direcciones estándar del tema. Medido el
// 2026-12-05:
//
//   · catálogo y búsqueda: /?s=<texto>&post_type=wp-manga (+ filtros), ~49
//     series por página, 13 páginas → unas 625 series.
//   · la serie: /comic/<serie>/; sus números llegan COMPLETOS con un POST a
//     /comic/<serie>/ajax/chapters/ (27 de 27 en Absolute Batman).
//   · el lector: /comic/<serie>/<número>/, una <img> por página.
//
// La API de WordPress (wp-json) no expone los cómics: son un tipo propio.
const BASE = 'https://marmota.me';

// Las imágenes del sitio bajan sin cabeceras especiales; el Referer va igual
// por si un día lo empiezan a pedir.
const CABECERAS: Record<string, string> = { Referer: `${BASE}/` };

async function _html(url: string, method = 'get'): Promise<string> {
  return sendMessage('request', JSON.stringify([url, { method, headers: CABECERAS }]));
}

function _decode(s: string): string {
  return s
    .replace(/&#8211;/g, '–')
    .replace(/&#8217;/g, '’')
    .replace(/&#8230;/g, '…')
    .replace(/&#0?38;|&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
}

function _texto(s: string): string {
  return _decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

/** «absolute-batman-2024» de cualquier dirección de la serie o de un número. */
function _serieDe(url: string): string {
  const m = /\/comic\/([^/?#]+)/.exec(url);
  return m ? m[1] : url.replace(/^\/+|\/+$/g, '');
}

// La portada tal cual la da el listado (193x278). Se probó pedir la de
// 350x476, más nítida, pero no existe para todas: 2 de 13 daban 404 y la
// tarjeta quedaba vacía (medido el 2026-12-05). Una portada un poco más chica
// es mejor que una que falta.
function _portada(src: string | undefined): string | undefined {
  if (!src) return undefined;
  return src.trim().replace(/^http:\/\//, 'https://');
}

// ─── Listado ────────────────────────────────────────────────────────────────

function _itemsDe(html: string): PrismItem[] {
  const items: PrismItem[] = [];
  const vistos: Record<string, boolean> = {};
  const bloques = html.split('<div class="row c-tabs-item__content').slice(1);
  for (const b of bloques) {
    const enlace = /<h3 class="h4">\s*<a href="([^"]+)">([\s\S]*?)<\/a>/.exec(b);
    if (!enlace) continue;
    const slug = _serieDe(enlace[1]);
    if (!slug || vistos[slug]) continue;
    vistos[slug] = true;
    const img = /data-src="([^"]+)"/.exec(b) || /<img[^>]+src="([^"]+)"/.exec(b);
    const ultimo = /latest-chap[\s\S]*?<a [^>]*>([\s\S]*?)<\/a>/.exec(b);
    const anio = /\/publicacion\/(\d{4})\//.exec(b);
    const editorial = [...b.matchAll(/\/genero\/[^"]+">([^<]+)</g)].map((m) => _decode(m[1]).trim());
    const numero = ultimo ? /#\s*([\d.]+)/.exec(_texto(ultimo[1])) : null;
    items.push({
      title: _texto(enlace[2]),
      url: slug,
      cover: _portada(img?.[1]),
      headers: CABECERAS,
      update: numero ? `#${numero[1]}` : undefined,
      year: anio ? parseInt(anio[1], 10) : undefined,
      tags: editorial.length ? editorial : undefined,
    });
  }
  return items;
}

// ─── Filtros ────────────────────────────────────────────────────────────────

// Las «categorías» del sitio son editoriales y sellos. Leídas del formulario
// de búsqueda avanzada el 2026-12-05.
const EDITORIALES: Record<string, string> = {
  'dc-comics': 'DC Comics',
  'marvel-comics': 'Marvel Comics',
  'image-comics': 'Image Comics',
  idw: 'IDW',
  'dark-horse': 'Dark Horse',
  'boom-studios': 'BOOM! Studios',
  dynamite: 'Dynamite',
  'black-label': 'DC Black Label',
  'dc-horror': 'DC Horror',
  vertigo: 'Vertigo',
  'eventos-dc': 'Eventos DC',
  'eventos-marvel': 'Eventos Marvel',
  crossovers: 'Crossovers',
  'archie-comics': 'Archie Comics',
  aftershock: 'AfterShock',
  'oni-press': 'Oni Press',
  'mad-cave': 'Mad Cave',
  zenescope: 'Zenescope',
  'rebellion-developments': 'Rebellion',
  'editorial-awa': 'AWA',
  '20th-century-studios': '20th Century Studios',
  europeo: 'Europeo',
  indies: 'Indies',
  manga: 'Manga',
  virus: 'Virus',
};

export async function createFilter(): Promise<Record<string, unknown>> {
  return {
    orden: {
      title: 'Orden',
      options: {
        latest: 'Últimos números',
        'new-manga': 'Recién agregados',
        views: 'Más vistos',
        trending: 'Tendencia',
        rating: 'Mejor puntuados',
        alphabet: 'A–Z',
      },
      default: 'latest',
      min: 1,
      max: 1,
    },
    editorial: {
      title: 'Editorial',
      options: EDITORIALES,
      default: '',
      min: 0,
      max: Object.keys(EDITORIALES).length,
      combina: 'cualquiera',
    },
    estado: {
      title: 'Estado',
      options: {
        '': 'Todos',
        'on-going': 'En curso',
        end: 'Terminado',
        'on-hold': 'En pausa',
        canceled: 'Cancelado',
      },
      default: '',
      min: 1,
      max: 4,
      combina: 'cualquiera',
    },
  };
}

function _consulta(page: number, texto: string, filter?: Record<string, string[]>): string {
  const partes = [`s=${encodeURIComponent(texto)}`, 'post_type=wp-manga'];
  for (const g of filter?.['editorial'] ?? []) {
    if (g) partes.push(`genre%5B%5D=${encodeURIComponent(g)}`);
  }
  for (const estado of elegidos(filter, 'estado')) partes.push(`status%5B%5D=${encodeURIComponent(estado)}`);
  // Con texto, el sitio ordena por parecido si no se le pide otra cosa: es lo
  // que conviene al buscar. Sin texto, por los últimos números.
  const orden = filter?.['orden']?.[0] || (texto ? '' : 'latest');
  if (orden) partes.push(`m_orderby=${encodeURIComponent(orden)}`);
  const ruta = page > 1 ? `/page/${page}/` : '/';
  return `${BASE}${ruta}?${partes.join('&')}`;
}

export async function latest(page: number): Promise<PrismItem[]> {
  return _itemsDe(await _html(_consulta(page, '')));
}

export async function search(
  keyword: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  return _itemsDe(await _html(_consulta(page, keyword.trim(), filter)));
}

// ─── Ficha ──────────────────────────────────────────────────────────────────

const _ESTADO: Record<string, PrismDetail['status']> = {
  ongoing: 'ongoing',
  'on going': 'ongoing',
  'en curso': 'ongoing',
  completed: 'completed',
  end: 'completed',
  terminado: 'completed',
  'on hold': 'hiatus',
  'on-hold': 'hiatus',
  canceled: 'completed',
};

// El sitio fue comprometido: en las sinopsis hay enlaces de spam escondidos
// (sitios de "ghostwriter" alemanes, con estilo para que no se noten) metidos
// en medio del texto. Medido el 2026-12-05 en Absolute Batman. Se saca todo
// enlace que no sea del propio sitio, con su texto.
function _sinopsis(html: string): string | undefined {
  const m = /<div class="manga-excerpt[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(html)
    || /<div class="summary__content[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(html);
  if (!m) return undefined;
  const limpio = m[1]
    .replace(/<a\b[^>]*href="(?!https?:\/\/(?:www\.)?marmota\.me)[^"]*"[^>]*>[\s\S]*?<\/a>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n');
  const texto = _decode(limpio.replace(/<[^>]*>/g, ''))
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').replace(/\s+([,.…!?])/g, '$1').trim())
    .filter(Boolean)
    .join('\n');
  return texto || undefined;
}

function _campos(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /<div class="summary-heading">([\s\S]*?)<\/div>\s*<div class="summary-content[^"]*"[^>]*>([\s\S]*?)<\/div>/g;
  for (const m of html.matchAll(re)) {
    const clave = _texto(m[1]);
    if (clave && !(clave in out)) out[clave] = m[2];
  }
  return out;
}

export async function detail(url: string): Promise<PrismDetail> {
  const slug = _serieDe(url);
  const dir = `${BASE}/comic/${encodeURIComponent(slug)}/`;
  const [html, capsHtml] = await Promise.all([
    _html(dir),
    _html(`${dir}ajax/chapters/`, 'post').catch(() => ''),
  ]);
  const titulo = /<div class="post-title">\s*<h1>([\s\S]*?)<\/h1>/.exec(html);
  const portada = /<div class="summary_image">[\s\S]*?(?:data-src|src)="([^"]+)"/.exec(html);
  const c = _campos(html);
  const generos = [...(c['Género(s)'] ?? c['Géneros'] ?? '').matchAll(/>([^<]+)<\/a>/g)].map((m) =>
    _decode(m[1]).trim(),
  );
  const extra: Record<string, string> = {};
  for (const [clave, nombre] of [
    ['Autores', 'Autores'],
    ['Artistas', 'Artistas'],
    ['Nombre alternativo', 'También conocido como'],
    ['Tipo', 'Tipo'],
  ]) {
    const v = c[clave] ? _texto(c[clave]) : '';
    if (v) extra[nombre] = v;
  }
  const anio = /(\d{4})/.exec(_texto(c['Publicación'] ?? ''));
  const estado = _ESTADO[_texto(c['Estado'] ?? '').toLowerCase().replace(/\s+/g, ' ')];

  // Los números, del más viejo al más nuevo (el sitio los da al revés). El
  // HTML de la serie trae solo los últimos; el ajax, todos. Si el ajax falla
  // se usa lo que haya en la página para no dejar la ficha vacía.
  const fuente = capsHtml && capsHtml.indexOf('wp-manga-chapter') !== -1 ? capsHtml : html;
  const episodios: PrismEpisode[] = [];
  const vistos: Record<string, boolean> = {};
  const reCap = /<li class="wp-manga-chapter[^"]*">\s*<a href="([^"]+)">([\s\S]*?)<\/a>(?:[\s\S]*?chapter-release-date">\s*<i>([^<]*)<\/i>)?/g;
  for (const m of fuente.matchAll(reCap)) {
    const href = m[1];
    if (vistos[href]) continue;
    vistos[href] = true;
    const nombre = _texto(m[2]);
    const num = /#\s*([\d.]+)/.exec(nombre);
    episodios.push({
      title: nombre,
      url: href.replace(/^https?:\/\/[^/]+/, ''),
      number: num ? parseFloat(num[1]) : undefined,
      airDate: _fecha(m[3]),
    });
  }
  episodios.reverse();

  return {
    title: titulo ? _texto(titulo[1]) : slug,
    cover: _portada(portada?.[1]),
    headers: CABECERAS,
    description: _sinopsis(html),
    genres: generos.length ? generos : undefined,
    status: estado,
    year: anio ? parseInt(anio[1], 10) : undefined,
    extra: Object.keys(extra).length ? extra : undefined,
    episodes: episodios,
  };
}

const _MESES: Record<string, string> = {
  enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06',
  julio: '07', agosto: '08', septiembre: '09', setiembre: '09', octubre: '10',
  noviembre: '11', diciembre: '12',
};

/** «14 de noviembre de 2026» → «2026-11-14». */
function _fecha(s: string | undefined): string | undefined {
  const m = /(\d{1,2}) de (\p{L}+) de (\d{4})/u.exec((s || '').trim().toLowerCase());
  if (!m || !_MESES[m[2]]) return undefined;
  return `${m[3]}-${_MESES[m[2]]}-${m[1].padStart(2, '0')}`;
}

// ─── Lector ─────────────────────────────────────────────────────────────────

export async function watch(url: string): Promise<PrismMangaWatch> {
  const dir = /^https?:/.test(url) ? url : `${BASE}${url.startsWith('/') ? '' : '/'}${url}`;
  const html = await _html(dir);
  const urls: string[] = [];
  // Las páginas vienen como `data-src=" http://…/Absolute-Batman-025-(2026)-….jpg"`:
  // con espacio adelante, por http y con paréntesis. Se pasan a https (el
  // servidor contesta igual, medido) y se codifican los caracteres raros.
  const re = /<img[^>]+id="image-\d+"[^>]*?(?:data-src|src)="\s*([^"]+?)\s*"/g;
  for (const m of html.matchAll(re)) {
    const u = m[1].replace(/^http:\/\//, 'https://');
    urls.push(encodeURI(decodeURI(u)));
  }
  return { urls, headers: CABECERAS };
}
