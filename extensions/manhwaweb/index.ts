import type { PrismItem, PrismDetail, PrismMangaWatch } from '../../sdk/types';
import { cualquiera, conUno, elegidos, TOPE_DE_PEDIDOS } from '../../sdk/varios';

declare function sendMessage(channel: string, data: string): Promise<string>;

// El servidor de datos del sitio. Se mudó el 2026-10 a su propio dominio: la
// dirección vieja (manhwawebbackend-production.up.railway.app) contesta 404
// «Application not found» y la extensión quedaba sin nada. La nueva sale del
// código de la propia web (`te="https://api.manhwaweb.com"`) y responde con el
// mismo formato (medido: /manhwa/nuevos y /manhwa/library iguales).
const API = 'https://api.manhwaweb.com';
const HEADERS = { 'Referer': 'https://manhwaweb.com' };

async function _get<T = unknown>(path: string): Promise<T> {
  const raw = await sendMessage('request', JSON.stringify([`${API}${path}`, { method: 'get', headers: {} }]));
  try { return JSON.parse(raw) as T; } catch { return raw as unknown as T; }
}

function _item(m: Record<string, unknown>): PrismItem {
  const id = (m['real_id'] || m['id_rel'] || m['id_manhwa'] || m['_id']) as string;
  const cover = (m['_imagen'] || m['img']) as string || '';
  const title = (m['the_real_name'] || m['name_esp'] || m['name_manhwa']) as string || id;
  const caps = m['_numero_cap'] || m['chapter'];
  // «Novela» en la línea de abajo y no en el título: el sitio tiene la novela
  // y el manhwa de una misma obra con el mismo nombre («Solo Leveling:
  // Ragnarok» salía tres veces sin forma de distinguirlas). El título queda
  // intacto porque la reparación de enlaces de la app compara títulos.
  const novela = m['_tipo'] === 'novela' ? 'Novela' : '';
  const update = [novela, caps != null ? `Cap. ${caps}` : ''].filter(Boolean).join(' · ') || undefined;
  // `_erotico` viene en el listado de /manhwa/library (no en /manhwa/nuevos):
  // si falta, no se informa nada y la app decide con sus otras señales.
  const adult = m['_erotico'] === 'si' ? true : m['_erotico'] === 'no' ? false : undefined;
  return { title, url: id, cover, update, headers: HEADERS, adult };
}

// Géneros reales del sitio (id -> nombre) — confirmado desde el bundle JS
// (no hay endpoint que los liste, están hardcodeados ahí). El backend los
// recibe bajo el nombre "generes" (typo propio del sitio, no nuestro),
// unidos con la letra "a" como separador literal — confirmado en vivo
// contra la API real (generes=3a29 filtra por Acción+Aventura).
const GENRES: Record<string, string> = {
  '3': 'Acción', '29': 'Aventura', '18': 'Comedia', '1': 'Drama',
  '42': 'Recuentos de la vida', '2': 'Romance', '5': 'Venganza', '6': 'Harem',
  '23': 'Fantasía', '31': 'Sobrenatural', '25': 'Tragedia', '43': 'Psicológico',
  '32': 'Horror', '44': 'Thriller', '28': 'Historias cortas', '30': 'Ecchi',
  '34': 'Gore', '27': 'Girls love', '45': 'Boys love', '41': 'Reencarnación',
  '37': 'Sistema de niveles', '33': 'Ciencia ficción', '38': 'Apocalíptico',
  '39': 'Artes marciales', '40': 'Superpoderes', '35': 'Cultivación (cultivo)',
  '8': 'Milf',
};

// Arma el query de /manhwa/library con todos los filtros reales del sitio
// (confirmados en vivo contra el backend, uno por uno) — no solo
// estado/tipo como antes.
function _libraryQuery(page: number, buscar: string, filter?: Record<string, string[]>): string {
  const f = filter ?? {};
  const estado = f['estado']?.[0] ?? '';
  const tipo = elegidos(f, 'tipo')[0] ?? '';
  // Default 'no' (no '') a propósito: latest() llama acá SIN filter
  // (f={}), y sin este default explícito el query mandaba erotico=
  // (vacío) al backend — que server-side se comporta como "sin filtro",
  // mezclando contenido +18 en el catálogo/búsqueda por defecto. Con 'no'
  // fijo como piso, +18 solo aparece cuando alguien elige a propósito
  // "Sí" en el filtro (ver adultOption en createFilter).
  const erotico = f['erotico']?.[0] ?? 'no';
  const demografia = f['demografia']?.[0] ?? '';
  const orderItem = f['order_item']?.[0] ?? 'alfabetico';
  const orderDir = f['order_dir']?.[0] ?? 'desc';
  // Filtra cualquier entrada vacía antes de unir — el mecanismo genérico de
  // filtros de la app arranca cada filtro con [defaultOption] (acá ''),
  // que para un multi-selección como este no es un género real; sin
  // filtrarlo se colaría como generes=a3 en vez de generes=3.
  const generes = (f['generos'] ?? []).filter((id) => id !== '').join('a');
  return `buscar=${encodeURIComponent(buscar)}&estado=${estado}&tipo=${tipo}` +
    `&erotico=${erotico}&demografia=${demografia}&order_item=${orderItem}` +
    `&order_dir=${orderDir}&page=${page}&generes=${generes}`;
}

export async function latest(page: number): Promise<PrismItem[]> {
  if (page === 1) {
    const d = await _get<Record<string, unknown>>('/manhwa/nuevos');
    const manhwas = d['manhwas'] as Record<string, unknown>;
    // ── Solo `manhwas_esp`, que es la pestaña "Principal" ──────────────────
    //
    // Ese endpoint devuelve TRES listas y el sitio las muestra separadas: en
    // su portada, "Nuevos Capítulos" tiene dos solapas, "Principal" y la de
    // adultos. Medido comparando los títulos contra la web:
    //
    //   · `manhwas_esp`  → los mismos doce de "Principal", en el mismo orden
    //   · `_manhwas`     → los de la otra solapa
    //   · `manhwas_raw`  → sin traducir, también con contenido de la otra
    //
    // Acá se mezclaban `manhwas_esp` con `_manhwas`, así que lo último de la
    // extensión venía con las dos cosas juntas y no había forma de pedirle
    // una sola: este endpoint no toma el parámetro `erotico`.
    //
    // Con la primera sola, `latest()` es la solapa Principal y nada más — que
    // es justo lo que el Inicio necesita mostrar.
    const esp = (manhwas['manhwas_esp'] as Record<string, unknown>[]) || [];
    const seen = new Set<string>();
    const items: PrismItem[] = [];
    for (const m of esp) {
      const id = (m['id_rel'] || m['id_manhwa']) as string;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      items.push(_item(m));
    }
    return items;
  }
  // Page 2+ → library paginated (0-indexed)
  const d = await _get<Record<string, unknown>>(`/manhwa/library?${_libraryQuery(page - 2, '')}`);
  return ((d['data'] as Record<string, unknown>[]) || []).map(_item);
}

export async function search(
  keyword: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  // El sitio acepta un tipo por pedido: con dos separados no devuelve nada
  // (medido 2026-12-28). Se pide cada uno y se juntan.
  const tipos = elegidos(filter, 'tipo');
  if (tipos.length > 1) {
    const otros = `${keyword}|${JSON.stringify({ ...filter, tipo: [] })}`;
    return cualquiera(otros, page, tipos.slice(0, TOPE_DE_PEDIDOS), (t) =>
      search(keyword, page, conUno(filter, 'tipo', t)),
    );
  }
  const d = await _get<Record<string, unknown>>(`/manhwa/library?${_libraryQuery(page - 1, keyword, filter)}`);
  return ((d['data'] as Record<string, unknown>[]) || []).map(_item);
}

export async function createFilter(): Promise<Record<string, unknown>> {
  return {
    tipo: {
      title: 'Tipo',
      options: {
        '': 'Todos',
        manhwa: 'Manhwa',
        manga: 'Manga',
        manhua: 'Manhua',
        doujinshi: 'Doujinshi',
        novela: 'Novela',
        one_shot: 'One shot',
      },
      default: '',
      min: 1,
      max: TOPE_DE_PEDIDOS,
      combina: 'cualquiera',
    },
    demografia: {
      title: 'Demografía',
      options: {
        '': 'Todas',
        seinen: 'Seinen',
        shonen: 'Shonen',
        josei: 'Josei',
        shojo: 'Shojo',
      },
      default: '',
      min: 1,
      max: 1,
    },
    estado: {
      title: 'Estado',
      options: {
        '': 'Todos',
        publicandose: 'En curso',
        finalizado: 'Finalizado',
        pausado: 'Pausado',
      },
      default: '',
      min: 1,
      max: 1,
    },
    // Sin adultOption (y con "Todos" como default) esto mezclaba contenido
    // +18 con contenido normal SIN NINGUNA distinción por ítem — ni el
    // switch de NSFW en Ajustes de PrismHub podía filtrarlo, porque no
    // había forma de saber qué resultado era erótico y cuál no. Ahora,
    // igual que el filtro "adultos" de ShadeManga: oculto por defecto
    // (default: 'no'), y adultOption:'si' le avisa a PrismHub que ESE valor
    // puntual es la sección +18 (bloquea con aviso si el switch está
    // apagado, y lo separa a la Zona +18 en vez del Continuar normal).
    erotico: {
      title: 'Erótico',
      options: {
        no: 'No',
        si: 'Sí',
      },
      default: 'no',
      min: 1,
      max: 1,
      adultOption: 'si',
    },
    order_item: {
      title: 'Ordenar por',
      options: {
        alfabetico: 'Alfabético',
        creacion: 'Creación',
        popularidad: 'Popularidad',
        num_chapter: 'Núm. capítulos',
      },
      default: 'alfabetico',
      min: 1,
      max: 1,
    },
    order_dir: {
      title: 'Dirección',
      options: {
        desc: 'Descendente',
        asc: 'Ascendente',
      },
      default: 'desc',
      min: 1,
      max: 1,
    },
    generos: {
      title: 'Géneros',
      options: GENRES,
      default: '',
      min: 0,
      max: Object.keys(GENRES).length,
      combina: 'todos',
    },
  };
}

// "Lo más leído" — confirmado en vivo: /manhwa/nuevos (el mismo endpoint de
// latest()) ya trae un campo `top` con DOS rankings reales y distintos:
// manhwas_esp (traducido al español) y manhwas_raw (sin traducir). No es lo
// mismo que el toggle "Semanal"/"Total" del sitio (ese parámetro no se pudo
// confirmar), así que se expone la distinción real que sí existe —
// traducido vs raw — en vez de fabricar semanal/total.
export async function createTopFilter(): Promise<Record<string, unknown>> {
  return {
    idioma: {
      title: 'Idioma',
      options: { esp: 'Traducido', raw: 'Raw' },
      default: 'esp',
      min: 1,
      max: 1,
    },
  };
}

export async function top(
  filter?: Record<string, string[]>,
  _page?: number,
): Promise<PrismItem[]> {
  const idioma = filter?.['idioma']?.[0] ?? 'esp';
  const d = await _get<Record<string, unknown>>('/manhwa/nuevos');
  const topData = d['top'] as Record<string, unknown> | undefined;
  const key = idioma === 'raw' ? 'manhwas_raw' : 'manhwas_esp';
  const list = (topData?.[key] as Record<string, unknown>[]) || [];
  return list.map(_topItem);
}

// Los ítems de top() tienen forma distinta a los de latest()/search() (traen
// `link`, no id_rel/id_manhwa) — confirmado en vivo contra /manhwa/see/{id}:
// el último segmento del link es el mismo id que espera detail().
function _topItem(m: Record<string, unknown>): PrismItem {
  const link = (m['link'] as string) || '';
  const id = link.split('/').filter(Boolean).pop() || link;
  return {
    title: (m['name'] as string) || id,
    url: id,
    cover: (m['imagen'] as string) || '',
    update: m['caps'] != null ? `Cap. ${m['caps']}` : undefined,
    headers: HEADERS,
  };
}

export async function detail(id: string): Promise<PrismDetail> {
  const d = await _get<Record<string, unknown>>(`/manhwa/see/${encodeURIComponent(id)}`);

  const title = (d['the_real_name'] || d['name_esp'] || d['_name'] || id) as string;
  const cover = (d['_imagen']) as string || '';
  const description = (d['_sinopsis']) as string || '';

  const rawCats = (d['_categoris'] as (Record<string, string> | number | string)[]) || [];
  const genres: string[] = rawCats
    .map((c) => {
      if (typeof c === 'object' && c !== null) return Object.values(c)[0] as string;
      return null;
    })
    .filter((g): g is string => typeof g === 'string');

  // ── Por qué ya NO se filtra por `img`, ni siquiera en plataformas
  // agregadas (_plataforma != "manual") ──────────────────────────────────
  //
  // Acá antes se creía que `img` vacío en el listado significaba capítulo
  // "fantasma" (el link existe pero /chapters/see/{id} tira 404) — medido
  // en su momento con Vinland Saga. Pero eso resultó ser la MISMA confusión
  // que ya se había corregido para "manual" más abajo, solo que sin medirla
  // todavía en plataformas agregadas: `img` es una miniatura de preview que
  // tarda en generarse, no una señal de si el capítulo funciona.
  //
  // Confirmado en vivo (2026-08-26) con "¿Alcance Mi Punto Máximo En Un
  // Programa Nocturno?" (_plataforma "lezhin", sex_variety_1747318243369):
  // 22 capítulos reales en el listado, pero SOLO 8 con `img` poblado — el
  // filtro viejo escondía los otros 14, incluido un especial "8.5" que el
  // propio sitio muestra sin problema. Se pidió a mano /chapters/see del
  // capítulo 9 (uno de los "sin img"): responde 200, con sus 14 páginas
  // reales y `roto: "no"`. O sea que el capítulo andaba perfecto y no se
  // veía en la app por nada.
  //
  // La API no manda ninguna otra señal en el listado que distinga un
  // capítulo roto de uno real (mismos campos siempre: chapter/img/link/
  // create/versions) — un capítulo genuinamente roto (si existe alguno hoy)
  // va a fallar recién al abrirlo, con el lector mostrando "sin páginas" en
  // ESE capítulo puntual, que es mejor que esconder catálogo entero por las
  // dudas.
  // El enlace de un capítulo puede venir directo en `link`, o si no —
  // confirmado en vivo con una novela ("El villano rubio..."): sus 200
  // capítulos NO traían `link` directo, solo adentro de `versions[0]`—
  // adentro de `versions`, el array de re-subidas/otros grupos de scan.
  // Un manga normal trae las dos formas a la vez (el mismo enlace
  // duplicado); acá se prefiere la directa cuando existe, y si no se cae a
  // la primera versión. Antes esto filtraba por `c['link']` a secas, así
  // que un capítulo sin esa copia directa quedaba afuera — con las 200
  // faltando así, el listado entero llegaba vacío a la app ("sin capítulos
  // aún" con la ficha cargando bien, porque la ficha no depende de esto).
  const rawChapters = (d['chapters'] as Record<string, unknown>[]) || [];
  const episodes = rawChapters
    .map((c) => {
      const versions = (c['versions'] as Record<string, unknown>[]) || [];
      const link = (c['link'] as string) || (versions[0]?.['link'] as string);
      if (!link) return null;
      // Extract chapter ID: last non-empty path segment of the link
      const chapterId = link.replace(/\/$/, '').split('/').pop() ?? link;
      const num = c['chapter'] as number;
      // La vista previa del capítulo (`img`, una lista). Solo la traen
      // algunos (medido 2026-12-06: 249 de 1661 capítulos en 20 obras), y
      // las alojadas en imageshack están muertas (0 de 17 cargaron; las de
      // img1mw/img2mw, 23 de 23): esas no se mandan. La app la muestra solo
      // si el usuario enciende el ojo de vista previa (spoilers).
      const imgs = Array.isArray(c['img']) ? (c['img'] as unknown[]) : [];
      const previews = imgs
        .filter((u): u is string => typeof u === 'string' && /^https?:\/\//.test(u) && !/imageshack/i.test(u))
        .slice(0, 4);
      const thumbnail = previews[0];
      // La fecha en que el sitio subió el capítulo (`create`, en milisegundos),
      // la misma que muestra la web debajo de cada uno.
      const creado = Number(c['create']);
      const airDate = Number.isFinite(creado) && creado > 0
        ? new Date(creado).toISOString().slice(0, 10)
        : undefined;
      return {
        title: `Capítulo ${num}`,
        url: chapterId,
        number: typeof num === 'number' ? num : undefined,
        thumbnail,
        previews: previews.length ? previews : undefined,
        airDate,
      };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);

  // Estado de publicación — el backend lo manda en `_status` en minúsculas
  // (confirmado en vivo: "publicandose"). Solo se mapea lo que reconocemos;
  // cualquier otro valor queda undefined y la app no dibuja el badge en vez
  // de inventar un estado.
  const rawStatus = String(d['_status'] ?? '').toLowerCase();
  const status: PrismDetail['status'] =
    rawStatus.includes('publicando') ? 'ongoing'
    : rawStatus.includes('finalizado') || rawStatus.includes('completo') ? 'completed'
    : rawStatus.includes('pausa') || rawStatus.includes('hiatus') ? 'hiatus'
    : rawStatus.includes('proximamente') || rawStatus.includes('próximamente') ? 'upcoming'
    : undefined;

  // ── La marca de adultos del propio sitio ──────────────────────────────
  //
  // La ficha trae `_erotico` ("si"/"no"), que es lo que el sitio usa para
  // separar su solapa de adultos. Sin informarlo, una obra erótica abierta
  // por un camino normal (búsqueda, novedades) quedaba guardada como normal
  // en la app: medido con «La Tienda del Placer» (`_erotico: "si"`, géneros
  // Milf/Mujer casada, ninguno de los que la app reconoce como sexuales).
  // Mismo campo que ya usa MangaDex con su contentRating.
  const adult = d['_erotico'] === 'si' ? true : d['_erotico'] === 'no' ? false : undefined;

  return { title, cover, description, episodes, genres, status, headers: HEADERS, adult };
}

// ── Capítulos que no se pueden leer (medido 2026-10-05) ─────────────────────
//
// Sobre 103 capítulos de 40 obras (populares, las más viejas y las más
// nuevas), el 28 % no se podía leer, de dos formas:
//
//   · 14 %: las páginas están en imagizer.imageshack.com, que está caído
//     entero (404 con cualquier cabecera; ni los íconos de la propia web de
//     ManhwaWeb cargan).
//   · 15 %: el sitio contesta el texto "errorrgaarotosi" en vez del capítulo,
//     su marca de capítulo roto. Obras enteras, y populares
//     («Lector omnisciente»).
//
// Algunos traen otra versión subida del mismo capítulo que SÍ anda (Leviatán:
// el enlace directo está roto y el de `versions` no). Antes se mostraba el
// lector vacío y sin aviso. Ahora se prueban las otras versiones, y si
// ninguna anda se avisa qué pasa.
//
// ── Endpoint nuevo de lectura (medido 2026-12) ────────────────────────────
//
// El sitio pasó a leer con `/chapters/see_new/{id}`: la web arma el lector con
// ese pedido y las páginas vienen en `img` (arriba), no en `chapter.img`. El
// `/chapters/see/{id}` viejo sigue contestando para los capítulos viejos pero
// da 404 en los nuevos: «Bonkotsu Shinpei no Monster Life» cap. 23 y 23.5
// abren en la web y acá fallaban con «las imágenes ya no existen». En una
// muestra de 53 capítulos de 23 obras (5 plataformas), see_new anduvo en 51 y
// el viejo en 36, sin ningún caso en que solo anduviera el viejo. Se prueba
// primero see_new y queda el viejo como respaldo.

/** Las imágenes de un capítulo, venga del endpoint nuevo o del viejo. */
async function _imgsDeCapitulo(chapterId: string): Promise<string[] | null> {
  const id = encodeURIComponent(chapterId);
  // Formato nuevo: `{ img: [...] }`.
  try {
    const d = await _get<Record<string, unknown>>(`/chapters/see_new/${id}`);
    const imgs = (d?.['img'] as string[]) || [];
    if (Array.isArray(imgs) && imgs.length) return imgs;
  } catch {
    // El sitio puede no conocer see_new para este capítulo puntual.
  }
  // Formato viejo: `{ chapter: { img: [...] } }`.
  try {
    const d = await _get<Record<string, unknown>>(`/chapters/see/${id}`);
    if (typeof d !== 'object' || d === null) return null;
    const imgs = ((d['chapter'] as Record<string, unknown>)?.['img'] as string[]) || [];
    if (Array.isArray(imgs) && imgs.length) return imgs;
  } catch {
    // Capítulo roto o sin páginas.
  }
  return null;
}

/** Las páginas de un capítulo, o null si está roto o vacío. */
async function _paginas(chapterId: string): Promise<string[] | null> {
  const imgs = await _imgsDeCapitulo(chapterId);
  if (!imgs) return null;
  // Se pregunta por la primera página en vez de dar imageshack por muerto
  // para siempre: si vuelve, vuelve a andar solo.
  if (imgs[0].indexOf('imageshack.com') !== -1) {
    try {
      const r = await sendMessage('request', JSON.stringify([imgs[0], { method: 'get', headers: HEADERS }]));
      if (!r || r.indexOf('404 Not Found') !== -1) return null;
    } catch {
      return null;
    }
  }
  return imgs;
}

/** Las otras versiones subidas de ese mismo capítulo, sacadas de la ficha. */
async function _otrasVersiones(chapterId: string): Promise<string[]> {
  // El id del capítulo es «{obra}-{número}» o «{obra}-{número}_{versión}».
  // En las obras viejas de mangas.in eso no da el id de la ficha: ahí no hay
  // a quién preguntar y queda solo el aviso.
  const obra = chapterId.replace(/-[\d.]+(?:_\d+)?$/, '');
  if (obra === chapterId) return [];
  const d = await _get<Record<string, unknown>>(`/manhwa/see/${encodeURIComponent(obra)}`);
  if (typeof d !== 'object' || d === null) return [];
  const idDe = (l: string) => l.replace(/\/$/, '').split('/').pop() ?? l;
  for (const c of (d['chapters'] as Record<string, unknown>[]) || []) {
    const versiones = (c['versions'] as Record<string, unknown>[]) || [];
    const ids = [c['link'] as string, ...versiones.map((v) => v['link'] as string)]
      .filter(Boolean)
      .map(idDe);
    if (ids.indexOf(chapterId) === -1) continue;
    return ids.filter((id, i) => id !== chapterId && ids.indexOf(id) === i);
  }
  return [];
}

export async function watch(chapterId: string): Promise<PrismMangaWatch> {
  const paginas = await _paginas(chapterId);
  if (paginas) return { urls: paginas, headers: HEADERS };
  for (const otra of await _otrasVersiones(chapterId)) {
    const deOtra = await _paginas(otra);
    if (deOtra) {
      console.log(`[manhwaweb] capítulo roto, se abre otra versión subida: ${otra}`);
      return { urls: deOtra, headers: HEADERS };
    }
  }
  throw new Error('Este capítulo está roto en ManhwaWeb: las imágenes ya no existen en el sitio.');
}
