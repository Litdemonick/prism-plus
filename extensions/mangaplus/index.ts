import type {
  PrismDetail,
  PrismEpisode,
  PrismItem,
  PrismMangaWatch,
} from '../../sdk/types';
import {
  CABECERAS, catalogo, etiquetas, ficha, ranking, recientes, visor, WEB,
  type Grupo, type Obra,
} from './api';

// ─── MANGA Plus (Shueisha) ──────────────────────────────────────────────────
//
// El manga oficial y gratis de Shueisha: One Piece, Dandadan, Kagurabachi…
// Todo sale de la API de su web (ver api.ts), nada de raspar HTML.
//
// Lo que es del SITIO, no de la extensión:
//   · En muchas series solo deja leer los primeros y los últimos capítulos
//     («Sólo quedarán visibles los últimos 3 capítulos»). Los del medio no
//     están para nadie; la ficha lo dice con el mismo texto del sitio.
//   · Las páginas vienen cifradas: cada una trae su clave. Se le pasa a
//     PrismHub con la marca `#prismxor=` (ver `watch`).

// ── Idiomas del contenido ─────────────────────────────────────────────────
//
// El código que pide la API y el número con que marca cada obra (enum
// Language de la web). Medido: español 163 series, inglés 815.
const IDIOMAS: Record<string, { nombre: string; numero: number }> = {
  esp: { nombre: 'Español', numero: 1 },
  eng: { nombre: 'English', numero: 0 },
  ptb: { nombre: 'Português (BR)', numero: 4 },
  fra: { nombre: 'Français', numero: 2 },
  ind: { nombre: 'Bahasa (IND)', numero: 3 },
  tha: { nombre: 'ภาษาไทย', numero: 6 },
  rus: { nombre: 'Русский', numero: 5 },
  deu: { nombre: 'Deutsch', numero: 7 },
  vie: { nombre: 'Tiếng Việt', numero: 9 },
};
const IDIOMA_POR_DEFECTO = 'esp';

function idiomaDe(filtro?: Record<string, string[]>): string {
  const i = filtro?.['idioma']?.[0];
  return i && IDIOMAS[i] ? i : IDIOMA_POR_DEFECTO;
}

/** Una obra como tarjeta. La dirección es su id. */
function tarjeta(o: Obra, actualizacion?: string): PrismItem {
  return {
    title: o.nombre,
    url: String(o.id),
    cover: o.portada || undefined,
    update: actualizacion || undefined,
  };
}

/** De las versiones por idioma de una obra, la del idioma pedido. */
function enIdioma(versiones: Obra[], idioma: string): Obra | undefined {
  const n = IDIOMAS[idioma].numero;
  return versiones.find((o) => o.idioma === n);
}

// ─── Lo último ───────────────────────────────────────────────────────────────

/**
 * «Reciente» de la web: lo que salió hoy y los días anteriores, en español.
 *
 * El sitio la da en una sola lista, sin páginas. De la segunda en adelante
 * se sigue por el catálogo en español, de lo más leído a lo menos, sin
 * repetir lo que ya salió en la primera (lo mismo que hace Ikigai con su
 * portada): así la zona no se corta en seco al bajar.
 */
export async function latest(page: number): Promise<PrismItem[]> {
  const lista = await recientesGuardados();
  if (page <= 1) return lista;
  const yaSalieron = new Set(lista.map((i) => i.url));
  const resto: Obra[] = [];
  for (const tipo of ['serializing', 'completed']) {
    for (const g of await catalogoGuardado(tipo, IDIOMA_POR_DEFECTO)) {
      const o = enIdioma(g.obras, IDIOMA_POR_DEFECTO);
      if (o && !yaSalieron.has(String(o.id))) {
        yaSalieron.add(String(o.id));
        resto.push(o);
      }
    }
  }
  resto.sort((a, b) => b.vistas - a.vistas);
  const desde = (page - 2) * POR_PAGINA;
  return resto.slice(desde, desde + POR_PAGINA).map((o) => tarjeta(o));
}

// La primera página se vuelve a mirar al pedir las siguientes (para no
// repetir): se guarda unos minutos para no pedirla de nuevo cada vez.
let _recientes: { cuando: number; items: PrismItem[] } | null = null;
async function recientesGuardados(): Promise<PrismItem[]> {
  if (_recientes && Date.now() - _recientes.cuando < 10 * 60 * 1000) {
    return _recientes.items;
  }
  const vistos = new Set<number>();
  const items: PrismItem[] = [];
  for (const r of await recientes(IDIOMA_POR_DEFECTO)) {
    if (vistos.has(r.obra.id)) continue;
    vistos.add(r.obra.id);
    items.push(tarjeta(r.obra, r.capitulo));
  }
  _recientes = { cuando: Date.now(), items };
  return items;
}

// ─── Catálogo y búsqueda ─────────────────────────────────────────────────────
//
// La web busca sobre la lista entera que ya bajó (no hay búsqueda en la API),
// así que acá igual: se baja el catálogo y se filtra. Queda en memoria un rato
// para que pasar de página o escribir otra cosa no lo pida de nuevo. Con tope:
// a lo sumo un tipo por idioma (3 × 9), y se vence solo.

const POR_PAGINA = 30;
const VIGENCIA_MS = 30 * 60 * 1000;
const _catalogos = new Map<string, { cuando: number; grupos: Grupo[] }>();

async function catalogoGuardado(tipo: string, idioma: string): Promise<Grupo[]> {
  const clave = `${tipo}|${idioma}`;
  const ya = _catalogos.get(clave);
  if (ya && Date.now() - ya.cuando < VIGENCIA_MS) return ya.grupos;
  const grupos = await catalogo(tipo, idioma);
  _catalogos.set(clave, { cuando: Date.now(), grupos });
  return grupos;
}

const ESTADOS: Record<string, string> = {
  '': 'Todos',
  serializing: 'En emisión',
  completed: 'Completados',
  'one-shot': 'One-shot',
};

const ORDENES: Record<string, string> = {
  popular: 'Más leídos',
  nombre: 'Nombre (A-Z)',
};

/** Sin tildes ni mayúsculas, para comparar lo escrito con los nombres. */
function normal(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export async function search(
  keyword: string,
  page: number,
  filter?: Record<string, string[]>,
): Promise<PrismItem[]> {
  const idioma = idiomaDe(filter);
  const estado = filter?.['estado']?.[0] ?? '';
  const genero = filter?.['genero']?.[0] ?? '';
  const orden = filter?.['orden']?.[0] || 'popular';
  const tipos = estado && ESTADOS[estado] ? [estado] : ['serializing', 'completed', 'one-shot'];

  // Una obra puede estar en dos listas (un one-shot que además es serie): se
  // cuenta una vez.
  const vistos = new Set<number>();
  const obras: Obra[] = [];
  const buscado = normal(keyword);
  for (const tipo of tipos) {
    for (const g of await catalogoGuardado(tipo, idioma)) {
      const o = enIdioma(g.obras, idioma);
      if (!o || vistos.has(o.id)) continue;
      if (genero && !g.etiquetas.includes(genero)) continue;
      if (buscado) {
        const donde = normal(`${o.nombre} ${g.nombreOriginal} ${o.autor}`);
        if (!donde.includes(buscado)) continue;
      }
      vistos.add(o.id);
      obras.push(o);
    }
  }
  if (orden === 'nombre') obras.sort((a, b) => a.nombre.localeCompare(b.nombre));
  else obras.sort((a, b) => b.vistas - a.vistas);

  const desde = (Math.max(1, page) - 1) * POR_PAGINA;
  return obras.slice(desde, desde + POR_PAGINA).map((o) => tarjeta(o));
}

function opcionesDeIdioma(): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const [k, v] of Object.entries(IDIOMAS)) salida[k] = v.nombre;
  return salida;
}

export async function createFilter(): Promise<Record<string, unknown>> {
  // Los géneros se piden al sitio: son los suyos y en su idioma (inglés).
  // Si no contesta, el filtro sale sin géneros en vez de fallar entero.
  const generos: Record<string, string> = { '': 'Todos' };
  try {
    for (const t of await etiquetas(IDIOMA_POR_DEFECTO)) generos[t.slug] = t.nombre;
  } catch {
    // sin géneros
  }
  return {
    idioma: {
      title: 'Idioma',
      options: opcionesDeIdioma(),
      default: IDIOMA_POR_DEFECTO,
      min: 1,
      max: 1,
    },
    estado: { title: 'Estado', options: ESTADOS, default: '', min: 1, max: 1 },
    genero: { title: 'Género', options: generos, default: '', min: 1, max: 1 },
    orden: { title: 'Ordenar por', options: ORDENES, default: 'popular', min: 1, max: 1 },
  };
}

// ─── Ranking ──────────────────────────────────────────────────────────────

const RANKINGS: Record<string, string> = {
  hottest: 'Más populares',
  trending: 'En tendencia',
  completed: 'Completados',
};

export async function createTopFilter(): Promise<Record<string, unknown>> {
  return {
    tipo: { title: 'Ranking', options: RANKINGS, default: 'hottest', min: 1, max: 1 },
    idioma: {
      title: 'Idioma',
      options: opcionesDeIdioma(),
      default: IDIOMA_POR_DEFECTO,
      min: 1,
      max: 1,
    },
  };
}

/** El ranking de la web, en el idioma pedido. Una sola lista, sin páginas. */
export async function top(
  filter?: Record<string, string[]>,
  page?: number,
): Promise<PrismItem[]> {
  if ((page ?? 1) > 1) return [];
  const idioma = idiomaDe(filter);
  const pedido = filter?.['tipo']?.[0];
  const tipo = pedido && RANKINGS[pedido] ? pedido : 'hottest';
  const salida: PrismItem[] = [];
  for (const versiones of await ranking(tipo, idioma)) {
    const o = enIdioma(versiones, idioma);
    if (o) salida.push(tarjeta(o));
  }
  return salida;
}

// ─── Ficha ──────────────────────────────────────────────────────────────────

function fechaIso(segundos: number): string | undefined {
  if (!segundos) return undefined;
  return new Date(segundos * 1000).toISOString().slice(0, 10);
}

export async function detail(url: string): Promise<PrismDetail> {
  const id = url.trim();
  const f = await ficha(id);

  const episodios: PrismEpisode[] = f.capitulos.map((c) => {
    // `#001` → 1. Los extras (`ex`) no tienen número.
    const n = /^#?(\d+(?:\.\d+)?)$/.exec(c.numero.trim());
    return {
      title: c.titulo || c.numero,
      url: String(c.id),
      number: n ? Number(n[1]) : undefined,
      thumbnail: c.miniatura || undefined,
      airDate: fechaIso(c.fecha),
    };
  });

  // El aviso del propio sitio va primero: explica por qué faltan capítulos.
  const partes: string[] = [];
  if (f.conHueco && f.aviso) partes.push(f.aviso.trim());
  if (f.sinopsis) partes.push(f.sinopsis.trim());

  const extra: Record<string, string> = {};
  if (f.obra?.autor) extra['Autor'] = f.obra.autor;
  const idioma = Object.values(IDIOMAS).find((i) => i.numero === f.obra?.idioma);
  if (idioma) extra['Idioma'] = idioma.nombre;
  const proximo = fechaIso(f.proximo);
  // Una fecha muy lejana es la forma del sitio de decir «sin fecha».
  if (proximo && f.proximo * 1000 - Date.now() < 365 * 24 * 3600 * 1000) {
    extra['Próximo capítulo'] = proximo;
  }

  return {
    title: f.obra?.nombre || 'Sin título',
    cover: f.obra?.portada || f.portada || undefined,
    description: partes.length ? partes.join('\n\n') : undefined,
    genres: f.etiquetas.length ? f.etiquetas : undefined,
    extra: Object.keys(extra).length ? extra : undefined,
    episodes: episodios,
  };
}

// ─── Lectura ────────────────────────────────────────────────────────────────

/**
 * Las páginas de un capítulo.
 *
 * Cada página baja con el token del visor (`Plus-Vw-Token`; sin él el
 * servidor de imágenes da 400) y viene cifrada con su clave: aplicada con XOR
 * queda un JPEG normal (medido el 2026-12-23). La clave viaja en la dirección
 * como `#prismxor=<clave>`: PrismHub la reconoce, pide la dirección sin la
 * marca y descifra antes de mostrar o guardar. Un fragmento nunca sale en el
 * pedido HTTP, así que el servidor recibe la dirección tal cual.
 */
export async function watch(url: string): Promise<PrismMangaWatch> {
  const v = await visor(url.trim());
  if (!v.paginas.length) return { urls: [] };
  return {
    urls: v.paginas.map((p) => (p.clave ? `${p.url}#prismxor=${p.clave}` : p.url)),
    headers: {
      'User-Agent': CABECERAS['User-Agent'],
      Referer: WEB + '/',
      ...(v.token ? { 'Plus-Vw-Token': v.token } : {}),
    },
  };
}
