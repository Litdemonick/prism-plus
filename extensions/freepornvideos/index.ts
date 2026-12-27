import { decodeEntities, stripTags } from '../../sdk/html';
import type { PrismDetail, PrismItem, PrismStream, PrismWatch } from '../../sdk/types';

// sendMessage("request", ...) usa el cliente de red de la app.
declare function sendMessage(channel: string, data: string): Promise<string>;

const BASE = 'https://www.freepornvideos.xxx';
// La versión en español: mismos vídeos, con las categorías traducidas.
const SITIO = `${BASE}/es`;
const HEADERS: Record<string, string> = { Referer: `${BASE}/` };

async function _get(url: string): Promise<string> {
  return sendMessage('request', JSON.stringify([url, { method: 'get', headers: HEADERS }]));
}

const _texto = (s: string | undefined): string =>
  decodeEntities(stripTags(s ?? '')).replace(/\s+/g, ' ').trim();

// ─── Listados ────────────────────────────────────────────────────────────────

interface _Tarjeta {
  item: PrismItem;
  segundos: number;
}

function _segundosDe(texto: string | undefined): number {
  const m = /(?:(\d+):)?(\d{1,2}):(\d{2})/.exec(texto ?? '');
  if (!m) return 0;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/**
 * Las tarjetas de un listado.
 *
 * Se corta por texto literal (cada una abre con `<div class="item">`): lineal y
 * sin retroceso en el motor de la app. Los anuncios usan la misma caja, pero su
 * título no lleva a `/videos/`, así que quedan afuera solos.
 */
function _tarjetasDe(html: string): _Tarjeta[] {
  const salida: _Tarjeta[] = [];
  const vistos: Record<string, boolean> = {};
  const trozos = html.split('<div class="item">');
  for (let i = 1; i < trozos.length; i++) {
    const t = trozos[i];
    const enlace = /class="thumb_title"\s+href="([^"]*\/videos\/(\d+)\/[^"]*)"([^>]*)>([\s\S]{0,400}?)<\/a>/.exec(t);
    if (!enlace || vistos[enlace[2]]) continue;
    const titulo = _texto(/title="([^"]*)"/.exec(enlace[3])?.[1]) || _texto(enlace[4]);
    if (!titulo) continue;
    vistos[enlace[2]] = true;

    // Las primeras traen la portada en src; las demás, en data-original.
    const img = /<img[^>]+>/.exec(t)?.[0] ?? '';
    const cover = /(?:data-original|data-src|src)="(https:\/\/[^"]+)"/.exec(img)?.[1];
    const duracion = /(?:\d+:)?\d{1,2}:\d{2}/.exec(
      /class="duration">([^<]*)</.exec(t)?.[1] ?? '',
    )?.[0];
    const estudio = _texto(/\/sites\/[^"]*"[^>]*>[\s\S]{0,300}?<span>([^<]*)<\/span>/.exec(t)?.[1]);

    salida.push({
      segundos: _segundosDe(duracion),
      item: {
        title: titulo,
        url: enlace[1],
        cover,
        headers: HEADERS,
        update: [duracion, estudio].filter((x) => x).join(' · ') || undefined,
      },
    });
  }
  return salida;
}

// ─── Filtros ─────────────────────────────────────────────────────────────────

// Selección de las categorías del sitio (tiene 362, inservibles como lista).
const CATEGORIAS: Record<string, string> = {
  '': 'Todas',
  '60-fps': '60 FPS',
  amateur: 'Amateur',
  anal: 'Anal',
  asian: 'Asiática',
  'strap-on': 'Arnés',
  bbw: 'BBW',
  bdsm: 'BDSM',
  bisexual: 'Bisexual',
  bondage: 'Bondage',
  brazilian: 'Brasileña',
  british: 'Británica',
  bukkake: 'Bukkake',
  webcam: 'Cámara web',
  casting: 'Casting',
  cosplay: 'Cosplay',
  cougar: 'Cougar',
  creampie: 'Creampie',
  cuckold: 'Cuckold',
  foursome: 'Cuarteto',
  'big-ass': 'Culo grande',
  czech: 'Checa',
  colombian: 'Colombiana',
  'behind-the-scenes': 'Detrás de escena',
  'double-penetration': 'Doble penetración',
  domination: 'Dominación',
  shower: 'Ducha',
  outdoor: 'Exteriores',
  nurse: 'Enfermera',
  wife: 'Esposa',
  spanish: 'Española',
  striptease: 'Estriptis',
  european: 'Europea',
  femdom: 'Femdom',
  fetish: 'Fetiche',
  party: 'Fiesta',
  fitness: 'Fitness',
  french: 'Francesa',
  glasses: 'Gafas',
  gangbang: 'Gangbang',
  gym: 'Gimnasio',
  'group-sex': 'Grupo',
  hardcore: 'Hardcore',
  hotel: 'Hotel',
  indian: 'India',
  interracial: 'Interracial',
  italian: 'Italiana',
  japanese: 'Japonesa',
  'sex-toys': 'Juguetes',
  latex: 'Látex',
  latina: 'Latina',
  lingerie: 'Lencería',
  lesbian: 'Lesbianas',
  mature: 'Madura',
  massage: 'Masaje',
  masturbation: 'Masturbación',
  stockings: 'Medias',
  mexican: 'Mexicana',
  milf: 'MILF',
  brunette: 'Morena',
  ebony: 'Ébano',
  office: 'Oficina',
  orgy: 'Orgía',
  couple: 'Pareja',
  parody: 'Parodias',
  redhead: 'Pelirroja',
  pool: 'Piscina',
  beach: 'Playa',
  pov: 'POV',
  blonde: 'Rubia',
  secretary: 'Secretaria',
  squirt: 'Squirt',
  swinger: 'Swinger',
  tattoo: 'Tatuajes',
  threesome: 'Trío',
  vintage: 'Vintage',
};

// El valor es el tramo de la dirección que usa el propio sitio.
const ORDENES: Record<string, string> = {
  '': 'Predeterminado',
  'latest-updates': 'Más recientes',
  'most-popular': 'Más vistos',
  'top-rated': 'Mejor valorados',
};

// Minutos, "desde-hasta". El sitio no filtra por duración: se mira la de cada
// tarjeta, que la trae siempre.
const DURACIONES: Record<string, string> = {
  '': 'Cualquiera',
  '0-20': 'Menos de 20 min',
  '20-40': 'De 20 a 40 min',
  '40-': 'Más de 40 min',
};

export async function createFilter(): Promise<Record<string, unknown>> {
  return {
    categoria: { title: 'Categoría', options: CATEGORIAS, default: '', min: 1, max: 1 },
    orden: { title: 'Ordenar por', options: ORDENES, default: '', min: 1, max: 1 },
    duracion: { title: 'Duración', options: DURACIONES, default: '', min: 1, max: 1 },
  };
}

type _Filtro = Record<string, string[]> | undefined;
const _uno = (f: _Filtro, k: string): string => f?.[k]?.[0] ?? '';

/** La dirección de una página del listado, con el orden y el número al final. */
function _direccion(pagina: number, texto: string, filtro: _Filtro): string {
  const categoria = _uno(filtro, 'categoria');
  const orden = _uno(filtro, 'orden');
  let ruta: string;
  if (texto) {
    // El sitio no cruza búsqueda y categoría, pero una categoría también vale
    // como palabra de búsqueda: se suma a lo escrito en vez de ignorarla.
    const palabras = (categoria ? `${texto} ${categoria}` : texto)
      .toLowerCase()
      .split(/[\s\-/?#]+/)
      .filter((p) => p)
      .map((p) => encodeURIComponent(p))
      .join('-');
    ruta = `/search/${palabras}/${orden ? `${orden}/` : ''}`;
  } else if (categoria) {
    // Sin tramo, una categoría sale por más vistos.
    const o = orden || 'latest-updates';
    ruta = `/categories/${categoria}/${o === 'most-popular' ? '' : `${o}/`}`;
  } else {
    ruta = `/${orden || 'latest-updates'}/`;
  }
  return `${SITIO}${ruta}${pagina > 1 ? `${pagina}/` : ''}`;
}

function _cumple(t: _Tarjeta, duracion: string): boolean {
  if (!duracion || t.segundos === 0) return true;
  const [min, max] = duracion.split('-');
  if (min && t.segundos < Number(min) * 60) return false;
  return !(max && t.segundos >= Number(max) * 60);
}

// Con duración elegida, cada página de la app junta varias del sitio: siempre
// el mismo bloque, así la siguiente no repite ni se saltea vídeos.
const PAGINAS_POR_TANDA = 3;

async function _listar(pagina: number, texto: string, filtro: _Filtro): Promise<PrismItem[]> {
  const n = pagina < 1 ? 1 : pagina;
  const duracion = _uno(filtro, 'duracion');
  const cuantas = duracion ? PAGINAS_POR_TANDA : 1;
  const primera = (n - 1) * cuantas + 1;
  const pedidas: Promise<_Tarjeta[]>[] = [];
  for (let i = 0; i < cuantas; i++) {
    const pedido = _get(_direccion(primera + i, texto, filtro)).then(_tarjetasDe);
    // Pasada la última página el sitio contesta 404: ahí termina el listado.
    // Un fallo de la primera de todas sí se avisa.
    pedidas.push(primera + i === 1 ? pedido : pedido.catch(() => []));
  }
  const salida: PrismItem[] = [];
  const vistos: Record<string, boolean> = {};
  for (const lote of await Promise.all(pedidas)) {
    for (const t of lote) {
      if (vistos[t.item.url] || !_cumple(t, duracion)) continue;
      vistos[t.item.url] = true;
      salida.push(t.item);
    }
  }
  return salida;
}

export async function latest(page: number): Promise<PrismItem[]> {
  return _listar(page, '', undefined);
}

export async function search(
  keyword: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  return _listar(page, (keyword ?? '').trim(), filter);
}

// ─── Ficha ───────────────────────────────────────────────────────────────────

/** Los textos de los enlaces de la ficha con esa clase (canal, categorías…). */
function _enlaces(html: string, clase: string): string[] {
  const salida: string[] = [];
  const trozos = html.split(`class="${clase}"`);
  for (let i = 1; i < trozos.length; i++) {
    const nombre = _texto(/^[^>]*>([^<]*)</.exec(trozos[i])?.[1]);
    if (nombre && salida.indexOf(nombre) === -1) salida.push(nombre);
  }
  return salida;
}

export async function detail(url: string): Promise<PrismDetail> {
  const html = await _get(url);
  const meta = (p: string): string =>
    _texto(new RegExp(`property="og:${p}" content="([^"]*)"`).exec(html)?.[1]);
  const cover = meta('image') || undefined;

  const d = /"duration":\s*"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?"/.exec(html);
  const segundos = d
    ? Number(d[1] ?? 0) * 3600 + Number(d[2] ?? 0) * 60 + Number(d[3] ?? 0)
    : 0;
  const fecha = /"uploadDate":\s*"(\d{4})-(\d{2})-(\d{2})/.exec(html);
  const vistas = /WatchAction"[\s\S]{0,80}?"userInteractionCount":\s*"?(\d+)/.exec(html)?.[1];

  const extra: Record<string, string> = {};
  const estudio = _enlaces(html, 'btn_sponsor')[0];
  const red = _enlaces(html, 'btn_sponsor_group')[0];
  const reparto = _enlaces(html, 'btn_model');
  if (estudio) extra['Estudio'] = estudio;
  if (red && red !== estudio) extra['Red'] = red;
  if (reparto.length) extra['Reparto'] = reparto.join(', ');
  if (fecha) extra['Fecha'] = `${fecha[3]}/${fecha[2]}/${fecha[1]}`;
  if (vistas) extra['Vistas'] = vistas.replace(/\B(?=(\d{3})+$)/g, '.');

  const generos = _enlaces(html, 'btn_tag');
  return {
    title: meta('title') || _texto(/<h1[^>]*>([\s\S]{1,400}?)<\/h1>/.exec(html)?.[1]) || 'Vídeo',
    cover,
    // El sitio no escribe sinopsis: la suya es publicidad con la resolución.
    description: '',
    genres: generos.length ? generos.slice(0, 24) : undefined,
    year: fecha ? Number(fecha[1]) : undefined,
    extra,
    headers: HEADERS,
    // Un vídeo suelto: la única entrada es el botón de reproducir.
    episodes: [
      {
        title: 'Reproducir',
        url,
        thumbnail: cover,
        duration: segundos || undefined,
        number: 1,
      },
    ],
  };
}

// ─── Reproducción ────────────────────────────────────────────────────────────

// Abre en 480p a propósito. Medido el 2026-12-27: el servidor que toca casi
// siempre entrega 0,06-0,27 MB/s por conexión, y 720p necesita 0,24 (1080p,
// 0,43): se pararía a cargar. 480p necesita 0,11. Las otras quedan en la lista
// para elegirlas a mano, y para descargar, que baja por partes a la vez.
const ORDEN_DE_CALIDAD = [480, 720, 1080];

// La app abre un archivo cuando reconoce que lo es, y las direcciones del
// sitio terminan en «.mp4/», con barra: sin la barra contesta 404. Esta marca,
// que el sitio ignora, le dice que es un vídeo. Solo hace falta con una única
// calidad: con varias, la app vuelve a preguntar (ver `watch`), y la marca le
// haría abrir una conexión de más contra un servidor que ya es lento.
const MARCA_DE_VIDEO = '?mime=video';

export async function watch(url: string): Promise<PrismWatch> {
  // Al elegir una calidad, la app vuelve a preguntar con la dirección del
  // archivo. Se devuelve tal cual: pedirla como página bajaba el vídeo entero
  // y nunca abría (2026-12-27).
  if (url.indexOf('/get_file/') !== -1) {
    return { type: 'mp4', url, headers: HEADERS } as unknown as PrismWatch;
  }
  const html = await _get(url);
  const fuentes: { alto: number; src: string }[] = [];
  const trozos = html.split('<source ');
  for (let i = 1; i < trozos.length; i++) {
    const etiqueta = trozos[i].slice(0, trozos[i].indexOf('>'));
    const src = /src=['"](https:\/\/[^'"]+)['"]/.exec(etiqueta)?.[1];
    const alto = Number(/label=['"](\d{3,4})p/.exec(etiqueta)?.[1] ?? 0);
    if (!src || !alto) continue;
    fuentes.push({
      src: decodeEntities(src),
      // El sitio la anuncia como «2160p», pero el archivo mide 1920x1080
      // (65 de 65 leídos del propio vídeo, 2026-12-27). Se dice lo que es.
      alto: alto === 2160 ? 1080 : alto,
    });
  }
  if (fuentes.length === 1) fuentes[0].src += MARCA_DE_VIDEO;
  const puesto = (a: number): number => {
    const i = ORDEN_DE_CALIDAD.indexOf(a);
    return i === -1 ? ORDEN_DE_CALIDAD.length : i;
  };
  fuentes.sort((a, b) => puesto(a.alto) - puesto(b.alto));

  // La dirección es la de la página, que lleva al archivo con un enlace nuevo
  // en cada pedido: el del archivo caduca y solo sirve para una conexión.
  const streams: PrismStream[] = fuentes.map((f) => ({
    url: f.src,
    quality: `${f.alto}p`,
    label: `${f.alto}p`,
    mimeType: 'video/mp4',
    headers: HEADERS,
    nativo: true,
  }));
  return {
    streams,
    pageUrl: url,
    headers: HEADERS,
    reason: streams.length === 0 ? 'servidores_no_disponibles' : undefined,
  };
}
