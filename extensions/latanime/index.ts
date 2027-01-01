import { DESKTOP_UA } from '../../sdk/http';
import { decodeEntities, stripTags } from '../../sdk/html';
import { b64decode } from '../../sdk/embeds';
import { borrados, fichaDe, motivoSinVideo, resolverServidor } from './servidores';
import type { PrismDetail, PrismItem, PrismWatch, PrismStream, PrismEpisode } from '../../sdk/types';
import { elegidos } from '../../sdk/varios';

declare function sendMessage(channel: string, data: string): Promise<string>;

const BASE = 'https://latanime.org';

async function _get(url: string): Promise<string> {
  const raw = await sendMessage(
    'request',
    JSON.stringify([
      url,
      { method: 'get', headers: { Referer: `${BASE}/`, 'User-Agent': DESKTOP_UA } },
    ]),
  );
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function _fullUrl(url: string): string {
  if (url.indexOf('http') === 0) return url;
  return `${BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

// ─── Catálogo ───────────────────────────────────────────────────────────────

/**
 * Tarjetas de un listado (directorio o resultados de búsqueda).
 *
 * Las dos páginas usan la MISMA tarjeta pero cargan la portada distinto, y esto
 * hay que respetarlo o una de las dos queda sin imágenes:
 *
 *   directorio → carga diferida: `src` es un placeholder gris igual para todos
 *                (`/img/anime.png`) y la portada real está en `data-src`
 *   búsqueda   → sin diferir: la portada real está directamente en `src`
 *
 * Por eso se toma `data-src` si está y `src` si no, en vez de exigir uno solo
 * (exigir `data-src` dejaba la búsqueda devolviendo cero resultados).
 */
function _parseCatalog(html: string): PrismItem[] {
  const items: PrismItem[] = [];
  const re =
    // h2 o h3: el directorio pasó a <h2> y la búsqueda sigue en <h3>
    // (medido, 2026-12-23). Se aceptan los dos para no depender de cuál.
    /<a href="(https:\/\/latanime\.org\/anime\/[^"]+)">([\s\S]*?)<h[23][^>]*>([^<]+)<\/h[23]>/g;
  for (const m of html.matchAll(re)) {
    const bloque = m[2];
    const portada =
      /data-src="([^"]+)"/.exec(bloque)?.[1] ??
      /<img[^>]*\ssrc="([^"]+)"/.exec(bloque)?.[1];
    items.push({
      title: decodeEntities(m[3].trim()),
      url: m[1],
      cover: portada ? _fullUrl(portada) : undefined,
    });
  }
  return items;
}

/**
 * «Añadidos recientemente» de la portada.
 *
 * Devuelve EPISODIOS: la direccion termina en /ver/<slug>-episodio-<n>. El
 * titulo del sitio viene como «Episodio 15 - Nombre de la serie», asi que se
 * parte: el nombre al titulo y el numero a `update`.
 *
 * La portada carga las imagenes en diferido, asi que la portada real esta en
 * `data-src` y no en `src` —ahi hay un marcador de posicion en blanco—.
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
  const i = html.search(/A.adidos recientemente/);
  if (i < 0) return [];
  const items: PrismItem[] = [];
  // Tarjeta por tarjeta. Las cuatro primeras, las recien salidas, traen la
  // imagen en `src` sin diferir; las demas en `data-src`. Exigir `data-src`
  // dejaba afuera justo esas cuatro (medido 2027-01-01: 32 de 36).
  for (const trozo of html.slice(i).split(/<a href="(?=[^"]*\/ver\/)/).slice(1)) {
    const url = /^[^"]+/.exec(trozo)?.[0];
    // h2 o h3: las tarjetas de la portada pasaron a <h3> (2026-12-23).
    const nombre = /<h[23][^>]*>([^<]+)<\/h[23]>/.exec(trozo);
    if (!url || !nombre) continue;
    const bloque = trozo.slice(0, nombre.index);
    const portada =
      /data-src="([^"]+)"/.exec(bloque)?.[1] ?? /<img[^>]*\ssrc="([^"]+)"/.exec(bloque)?.[1];
    const crudo = decodeEntities(nombre[1].trim());
    // «Episodio 15 - Nombre». Si no viniera con ese formato se deja tal cual:
    // mejor sin etiqueta que inventando una.
    const partes = /^Episodio\s+(\d+)\s*-\s*(.+)$/i.exec(crudo);
    items.push({
      title: partes ? partes[2] : crudo,
      url,
      cover: portada ? _fullUrl(portada) : undefined,
      update: partes ? `Ep. ${partes[1]}` : undefined,
    });
  }
  return items;
}

/**
 * Cambia la miniatura apaisada por la portada vertical de cada serie.
 *
 * ── Por que no alcanza con lo que trae la portada ───────────────────────────
 *
 * Las tarjetas de «Anadidos recientemente» traen `/thumbs/portada/<slug>-<n>`,
 * que es un banner APAISADO de 380x220. Nuestras tarjetas son verticales, asi
 * que esa imagen se recorta y se estira: al lado de una extension que devuelve
 * la portada de verdad, se ve borrosa.
 *
 * La vertical vive en otra carpeta, `/thumbs/imagen/<slug>-<otro-n>`, y mide
 * 400x600. El numero NO es el mismo —medido: 1777044275 para el banner y
 * 1777044194 para la vertical de la misma serie— asi que no se puede deducir
 * cambiando la ruta, como si se puede en TioAnime. Tampoco sirve el slug pelado:
 * sin numero el sitio contesta 500.
 *
 * ── De donde sale ───────────────────────────────────────────────────────────
 *
 * Antes se abria la ficha de CADA serie: unos 30 pedidos por carga, que en un
 * televisor lento eran segundos. Medido el 2027-01-01: la misma portada, mas
 * abajo, y la pagina «En emision» ya traen la vertical de la mitad. Con esa
 * pagina sola —un pedido, a la vez que la portada— quedan unas 14 fichas, las
 * de doblajes viejos que no estan en ningun listado corto.
 *
 * Lo ya averiguado se recuerda: una portada no cambia de un rato para otro.
 *
 * ── El plazo ────────────────────────────────────────────────────────────────
 *
 * Con internet lento esos 1,8 s pueden ser diez, y una fila que no aparece es
 * peor que una fila con la imagen fea. Por eso hay un plazo: cumplido, se
 * devuelve lo que haya llegado y el resto se queda con el banner. Nunca se
 * espera de mas, y nunca se pierde un item por no haber conseguido su portada.
 */
const _portadas = new Map<string, string>();
const _TOPE_PORTADAS = 400;

function _recordarPortada(slug: string, portada: string): void {
  if (!_portadas.has(slug) && _portadas.size >= _TOPE_PORTADAS) {
    const vieja = _portadas.keys().next().value;
    if (vieja !== undefined) _portadas.delete(vieja);
  }
  _portadas.set(slug, portada);
}

/** Las portadas verticales que ya trae una pagina con tarjetas de series. */
function _juntarPortadas(html: string): void {
  // Hasta el cierre de CADA enlace: un enlace suelto, sin imagen, no puede
  // quedarse con la portada de la tarjeta que viene despues.
  for (const m of html.matchAll(/<a [^>]*href="[^"]*\/anime\/([^"/?#]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const portada = /(?:data-)?src="([^"]*\/thumbs\/imagen\/[^"]+)"/.exec(m[2])?.[1];
    if (portada) _recordarPortada(m[1], _fullUrl(portada));
  }
}

async function _conPortadaVertical(items: PrismItem[]): Promise<PrismItem[]> {
  const slugDe = (url: string) =>
    /\/ver\/([a-z0-9-]+)-episodio-\d+/i.exec(url)?.[1] ?? null;

  // Una serie puede aparecer dos veces —castellano y latino son entradas
  // distintas pero a veces comparten ficha— asi que se pide una sola vez.
  const pendientes = [
    ...new Set(items.map((x) => slugDe(x.url)).filter((x): x is string => !!x)),
  ].filter((slug) => !_portadas.has(slug));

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
        if (m) _recordarPortada(slug, _fullUrl(m[1]));
      } catch {
        // Esta serie se queda con su banner. Una ficha caida no puede dejar sin
        // portada a las demas.
      }
    }
  };

  if (pendientes.length) await Promise.race([
    Promise.all([obrero(), obrero(), obrero(), obrero(), obrero(), obrero()]),
    plazo,
  ]);

  return items.map((x) => {
    const slug = slugDe(x.url);
    const mejor = slug ? _portadas.get(slug) : undefined;
    return mejor ? { ...x, cover: mejor } : x;
  });
}

export async function latest(page: number): Promise<PrismItem[]> {
  // ── Pagina 1: lo que el sitio muestra como recien salido ────────────────
  //
  // /animes devuelve el catalogo en su orden, que no es por fecha: el Home
  // mostraba animes viejos como novedades. La portada tiene «Añadidos
  // recientemente», que es lo que la gente mira al entrar.
  //
  // Desde la pagina 2 sigue por el catalogo: la portada no se pagina.
  if (page <= 1) {
    try {
      const [portada, enEmision] = await Promise.all([
        _get(BASE),
        // Solo ayuda con las portadas: si falla, se piden ficha por ficha.
        _get(`${BASE}/emision`).catch(() => ''),
      ]);
      const recientes = _parseRecientes(portada);
      _juntarPortadas(portada);
      _juntarPortadas(enEmision);
      if (recientes.length) return await _conPortadaVertical(_unaPorSerie(recientes));
    } catch {
      // Sin portada se sigue por el catalogo, que es lo que hacia antes.
    }
  }
  const html = await _get(`${BASE}/animes${page > 1 ? `?p=${page}` : ''}`);
  return _parseCatalog(html);
}

// Los filtros sin elegir viajan con el valor 'false', no vacíos — así los manda
// el propio formulario del sitio (confirmado en la URL real:
// /animes?fecha=false&genero=false&letra=false&categoria=false).
const _SIN_FILTRO = 'false';

function _valorFiltro(filter: Record<string, string[]> | undefined, clave: string): string {
  const v = elegidos(filter, clave, _SIN_FILTRO)[0];
  return v && v.length > 0 ? v : _SIN_FILTRO;
}

export async function search(
  keyword: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  const kw = keyword.trim();
  // El buscador es su propia ruta y NO admite los filtros del directorio, así
  // que se usa uno u otro según haya texto. El campo es `q` (el formulario
  // apunta a /buscar pero el input se llama q).
  if (kw) {
    const html = await _get(
      `${BASE}/buscar?q=${encodeURIComponent(kw)}${page > 1 ? `&p=${page}` : ''}`,
    );
    return _parseCatalog(html);
  }
  // El directorio acepta varios valores juntos (`genero[]`, formulario nuevo
  // medido el 2026-12-28): los géneros los cruza, categorías y años los suma.
  const varios = (clave: string): string[] =>
    elegidos(filter, clave, _SIN_FILTRO).map(
      (v) => `${clave}[]=${encodeURIComponent(v)}`,
    );
  const partes = [
    ...varios('genero'),
    ...varios('categoria'),
    ...varios('fecha'),
    ...varios('estado'),
    `letra=${encodeURIComponent(_valorFiltro(filter, 'letra'))}`,
  ];
  const orden = filter?.['orden']?.[0];
  if (orden) partes.push(`orden=${encodeURIComponent(orden)}`);
  if (page > 1) partes.push(`p=${page}`);
  const html = await _get(`${BASE}/animes?${partes.join('&')}`);
  return _parseCatalog(html);
}

// Los cuatro filtros del directorio, tal cual los `<select>` del sitio.
// Comprobados uno por uno en vivo, y también combinados
// (genero=accion + fecha=2024 + categoria=anime devuelve 2 resultados, o sea
// que filtran de verdad y no devuelven el listado entero).

const _ANIO_OPTIONS: Record<string, string> = { [_SIN_FILTRO]: 'Todos' };
for (let a = 2026; a >= 1982; a--) _ANIO_OPTIONS[String(a)] = String(a);

const _GENERO_OPTIONS: Record<string, string> = {
  [_SIN_FILTRO]: 'Todos',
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
  'donghua': 'Donghua',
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

const _LETRA_OPTIONS: Record<string, string> = { [_SIN_FILTRO]: 'Todas', '09': '0-9' };
for (let i = 0; i < 26; i++) {
  const l = String.fromCharCode(65 + i);
  _LETRA_OPTIONS[l] = l;
}

const _CATEGORIA_OPTIONS: Record<string, string> = {
  [_SIN_FILTRO]: 'Todas',
  'anime': 'Anime',
  'ova': 'Ova',
  'Película': 'Película',
  'especial': 'Especial',
  'corto': 'Corto',
  'ona': 'Ona',
  'donghua': 'Donghua',
  'sin-censura': 'Sin Censura',
  'preestreno': 'Preestreno',
  'pelicula-1080p': 'Película 1080p',
  'latino': 'Latino',
  'Película Latino': 'Película Latino',
  'castellano': 'Castellano',
  'Película Castellano': 'Película Castellano',
  'ova-latino': 'Ova Latino',
  'ova-castellano': 'Ova Castellano',
  'latino-sin-censura': 'Latino Sin Censura',
  'live-action': 'Live Action',
  'Cartoon': 'Cartoon',
  'catalan': 'Catalán',
};

// «Próximamente» también está en el sitio, pero no trae ninguna obra.
const _ESTADO_OPTIONS: Record<string, string> = {
  [_SIN_FILTRO]: 'Todos',
  '1': 'En emisión',
  '2': 'Finalizado',
};

const _ORDEN_OPTIONS: Record<string, string> = {
  '': 'El del sitio',
  nuevos: 'Más nuevos',
  antiguos: 'Más antiguos',
  nombre: 'A - Z',
  'nombre-desc': 'Z - A',
};

export async function createFilter(): Promise<Record<string, unknown>> {
  return {
    genero: { title: 'Género', options: _GENERO_OPTIONS, default: _SIN_FILTRO, min: 1, max: 5, combina: 'todos' },
    categoria: {
      title: 'Categoría',
      options: _CATEGORIA_OPTIONS,
      default: _SIN_FILTRO,
      min: 1,
      max: 5,
      combina: 'cualquiera',
    },
    estado: { title: 'Estado', options: _ESTADO_OPTIONS, default: _SIN_FILTRO, min: 1, max: 1 },
    orden: { title: 'Orden', options: _ORDEN_OPTIONS, default: '', min: 1, max: 1 },
    fecha: { title: 'Año', options: _ANIO_OPTIONS, default: _SIN_FILTRO, min: 1, max: 5, combina: 'cualquiera' },
    letra: { title: 'Letra', options: _LETRA_OPTIONS, default: _SIN_FILTRO, min: 1, max: 1 },
  };
}

// ─── Detalle ────────────────────────────────────────────────────────────────

/**
 * De la direccion de un episodio a la de su serie.
 *
 * La pagina del episodio tiene UN solo enlace /anime/<slug>. Se lee de ahi en
 * vez de recortarle el «-episodio-N» al slug: el recorte parece seguro pero
 * depende de que el sitio no cambie nunca ese sufijo, y leer el enlace real es
 * un dato, no una suposicion.
 */
async function _serieDelEpisodio(url: string): Promise<string | null> {
  try {
    const html = await _get(url);
    const m = /href="([^"]*\/anime\/[^"]+)"/.exec(html);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

export async function detail(url: string): Promise<PrismDetail> {
  // Viene de una tarjeta de «Añadidos recientemente». Si no se pudo averiguar
  // la serie, se sigue con lo que vino.
  if (url.indexOf('/ver/') >= 0) {
    const serie = await _serieDelEpisodio(url);
    if (serie) url = serie;
  }
  const html = await _get(_fullUrl(url));

  // El nombre de la serie está en el <h1> (desde 2026-12; antes era el
  // primer <h2>, que ahora es «Sinopsis»). Se cae al <h2> por si vuelve.
  const title = decodeEntities(
    (/<h1[^>]*>([^<]+)<\/h1>/i.exec(html)?.[1] ??
      /<h2[^>]*>([^<]+)<\/h2>/i.exec(html)?.[1] ??
      '').trim(),
  );
  // La portada de la ficha sí va en `src` (no es diferida como las del
  // catálogo). El bloque se llamaba `serieimgficha` y desde el 2027-01 es
  // `ficha-cartel`: se aceptan los dos, y si cambia otra vez queda la imagen
  // vertical de la página, que siempre es de `/thumbs/imagen/`.
  const coverM = (
    /class="(?:serieimgficha|ficha-cartel)[^"]*"[\s\S]{0,200}?<img[^>]*src="([^"]+)"/i.exec(html) ??
    /src="([^"]*\/thumbs\/imagen\/[^"]+)"/i.exec(html)
  )?.[1];

  // Por el comienzo de la clase: en 2026-12 le sumaron « sinopsis» y un id, y
  // la sinopsis salía vacía en todas las obras.
  const description = decodeEntities(
    stripTags(/<p class="my-2 opacity-75[^"]*"[^>]*>([\s\S]*?)<\/p>/i.exec(html)?.[1] ?? '').trim(),
  );

  // El texto va dentro de un <div> propio, o de un <span> desde el 2027-01:
  // <a href="/genero/x"><span class="chip-genero">Acción</span></a>.
  //
  // Solo hasta el pie: ahí el sitio lista TODOS sus géneros, y cada obra salía
  // con los cincuenta (medido 2027-01-01).
  const pie = html.search(/<footer[\s>]/i);
  const genres: string[] = [];
  for (const m of (pie > 0 ? html.slice(0, pie) : html).matchAll(
    /href="https:\/\/latanime\.org\/genero\/[^"]*"[^>]*>\s*(?:<(?:div|span)[^>]*>\s*)?([^<]{2,30})</g,
  )) {
    const g = decodeEntities(m[1].trim());
    if (g && genres.indexOf(g) === -1) genres.push(g);
  }

  // Los episodios se leen de los enlaces /ver/ y se ordenan por número: el
  // sitio los lista en un contenedor con scroll y no siempre en el mismo
  // sentido, así que confiar en el orden del HTML deja capítulos desordenados.
  const vistos: Record<string, boolean> = {};
  const sueltos: { n: number; url: string }[] = [];
  for (const m of html.matchAll(/href="(https:\/\/latanime\.org\/ver\/[^"]+)"/g)) {
    const u = m[1];
    if (vistos[u]) continue;
    vistos[u] = true;
    const nM = /-episodio-(\d+(?:\.\d+)?)/.exec(u);
    sueltos.push({ n: nM ? parseFloat(nM[1]) : sueltos.length + 1, url: u });
  }
  sueltos.sort((a, b) => a.n - b.n);
  const episodes: PrismEpisode[] = sueltos.map((e) => ({
    title: `Episodio ${e.n}`,
    url: e.url,
  }));

  // El dibujo que va delante creció en 2027-01 (más de 320 letras): sin margen
  // el estado se perdía.
  const estado = /class="btn-estado[^"]*"[\s\S]{0,1200}?<\/svg>\s*([A-Za-zÁÉÍÓÚáéíóúñÑ]+)/i
    .exec(html)?.[1]
    ?.toLowerCase();
  const status: PrismDetail['status'] =
    // «Estreno» es lo de la temporada: con episodios ya salidos, está en
    // emisión (Hotaru no Yomeiri, 10 episodios, medido 2027-01-01).
    estado === 'emision' || estado === 'emisión' || (estado === 'estreno' && sueltos.length > 0)
      ? 'ongoing'
      : estado === 'finalizado'
        ? 'completed'
        : estado === 'estreno' || estado === 'proximamente' || estado === 'próximamente'
          ? 'upcoming'
          : undefined;

  return {
    title,
    cover: coverM ? _fullUrl(coverM) : undefined,
    description,
    genres,
    episodes,
    status,
  };
}

// ─── Reproducción ───────────────────────────────────────────────────────────

// Mega es el único que no puede ir por el reproductor nativo: cifra el ARCHIVO
// (no la dirección), así que lo que viaja por la red son bytes cifrados que
// solo un navegador descifra mientras reproduce — no hay URL que sacar. Igual
// se deja en la lista: al fallar el nativo la app abre el WebView, que sí lo
// reproduce. Todos los demás servidores del sitio se resuelven nativos, ver
// sdk/embeds.ts (dsvplay/Doodstream, byse, hexload, savefiles, mixdrop, voe y
// mp4upload — medidos uno por uno).
export async function watch(url: string): Promise<PrismWatch> {
  // Fast-path: switchServer pidiendo resolver UN servidor puntual.
  if (url.indexOf('http') === 0 && url.indexOf('latanime.org') === -1) {
    try {
      const res = await resolverServidor(url, `${BASE}/`);
      if (res && res.url) {
        return {
          streams: [{ url: res.url, quality: _nombreDe(url), headers: res.headers, nativo: true }],
        };
      }
    } catch (e) {
      console.log(`[la] no se pudo resolver ${url.slice(0, 50)}: ${e}`);
    }
    // Sin resolver no hay nada que reproducir, y la app ya no tiene navegador
    // interno al que mandar la página.
    return { streams: [], reason: 'resolve_failed' };
  }

  const episodeUrl = _fullUrl(url);
  const html = await _get(episodeUrl);

  // Cada servidor es un <a data-player="BASE64">etiqueta</a>. El set cambia de
  // un episodio a otro (no todos los capítulos están en todos los hosts), así
  // que se lee lo que haya en vez de asumir una lista fija.
  const streams: PrismStream[] = [];
  for (const m of html.matchAll(/data-player="([^"]+)"[^>]*>\s*([^<]*)</g)) {
    let embed = '';
    try {
      embed = b64decode(m[1]).trim();
    } catch {
      continue;
    }
    if (embed.indexOf('http') !== 0) continue;
    const etiqueta = decodeEntities(m[2].trim()) || _nombreDe(embed);
    // Solo salen los que reproducen en la app, según la tabla de `servidores/`,
    // que va por HOST: el sitio rotula algunos botones como "Ok", el mismo
    // nombre para servidores distintos, así que por la etiqueta no se puede
    // decidir nada. Uno sin ficha nativa sería un botón que no reproduce.
    const ficha = fichaDe(embed);
    if (!ficha || !ficha.nativo) {
      console.log(`[la] servidor sin reproducción en la app, no se ofrece: ${etiqueta} ${embed.slice(0, 50)}`);
      continue;
    }
    streams.push({ url: embed, quality: _nombreBonito(etiqueta), nativo: true });
  }

  // Vídeos borrados que el sitio sigue listando: se sacan (ver `borrados`).
  const fuera = await borrados(
    streams.map((s) => s.url),
    `${BASE}/`,
  );
  for (const u of fuera) console.log(`[la] vídeo borrado en el servidor, no se ofrece: ${u.slice(0, 50)}`);

  const lugar = (u: string) => {
    const i = _ORDEN.indexOf(fichaDe(u)?.boton ?? '');
    return i < 0 ? _ORDEN.length : i;
  };
  const vivos = streams.filter((s) => !fuera.has(s.url)).sort((a, b) => lugar(a.url) - lugar(b.url));
  if (!vivos.length) {
    return { streams: [], reason: motivoSinVideo(streams.map((s) => s.url), fuera) };
  }
  return { streams: vivos };
}

/**
 * Orden de los botones: el primero es con el que arranca la app. Medido el
 * 2026-12-24, todos los servidores en cada episodio y ya sin los borrados:
 *
 *   Voe        9/9    1,7 s  HLS 1080p
 *   Savefiles  9/9    0,7 s  HLS 1080p
 *   Mixdrop    9/9    1,0 s  mp4
 *   Mp4upload 13/13   1,0 s  mp4
 *   Uqload     1/1    2,2 s  HLS 720p
 *
 * Los HLS primero, por la calidad; lo que no está en la lista, al final.
 */
const _ORDEN = ['Voe', 'Savefiles', 'Mixdrop', 'Mp4upload', 'Byse', 'Uqload'];

/** Nombre de servidor a partir del host, para cuando la etiqueta viene vacía. */
function _nombreDe(u: string): string {
  const l = u.toLowerCase();
  if (l.indexOf('bysekoze') !== -1) return 'Byse';
  if (l.indexOf('savefiles') !== -1) return 'Savefiles';
  if (l.indexOf('mixdrop') !== -1) return 'Mixdrop';
  if (l.indexOf('voe') !== -1) return 'Voe';
  if (l.indexOf('mp4upload') !== -1) return 'Mp4upload';
  if (l.indexOf('uqload') !== -1) return 'Uqload';
  return 'Servidor';
}

/** El sitio etiqueta en minúsculas ("voe", "byse"); se muestran capitalizados. */
function _nombreBonito(s: string): string {
  if (!s) return 'Servidor';
  return s.charAt(0).toUpperCase() + s.slice(1);
}
