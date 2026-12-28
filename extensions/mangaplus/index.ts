import type {
  PrismDetail,
  PrismEpisode,
  PrismItem,
  PrismMangaWatch,
} from '../../sdk/types';
import {
  CABECERAS, catalogo, etiquetas, ficha, idiomaDeLaInterfaz, ranking,
  recientes, visor, WEB, type Ficha, type Grupo, type Obra,
} from './api';
import { elegidos } from '../../sdk/varios';

// ─── MANGA Plus (Shueisha) ──────────────────────────────────────────────────
//
// El manga oficial y gratis de Shueisha: One Piece, Dandadan, Kagurabachi…
// Todo sale de la API de su web (ver api.ts), nada de raspar HTML.
//
// Lo que es del SITIO, no de la extensión:
//   · En muchas series solo deja leer los primeros y los últimos capítulos
//     («Sólo quedarán visibles los últimos 3 capítulos»). Los del medio no
//     están para nadie; la ficha lo dice con el mismo texto del sitio.
//   · Cada obra existe una vez POR IDIOMA, con su propio id (One Piece está
//     en 8). Afuera sale una sola tarjeta por obra, en el idioma de la app;
//     adentro, la ficha trae un grupo de capítulos por idioma para elegir.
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

/** El idioma elegido en el filtro, o `''` para «Todos». */
function idiomaDe(filtro?: Record<string, string[]>): string {
  const i = filtro?.['idioma']?.[0];
  return i && IDIOMAS[i] ? i : '';
}

/**
 * El idioma de quien usa la app: el de la interfaz de PrismHub (inglés o
 * español). Una app que todavía no lo dice se queda en español.
 */
async function idiomaPreferido(): Promise<string> {
  return (await idiomaDeLaInterfaz()).startsWith('en') ? 'eng' : IDIOMA_POR_DEFECTO;
}

/**
 * De las versiones de una obra, la que se muestra afuera: la del idioma
 * preferido; si no está, la inglesa (el sitio publica todo primero en
 * inglés); si no, la española; si no, la que haya.
 */
function elegir<T>(versiones: T[], idiomaDeCadaUna: (v: T) => number, preferido: string): T | undefined {
  for (const codigo of [preferido, 'eng', 'esp']) {
    const v = versiones.find((x) => idiomaDeCadaUna(x) === IDIOMAS[codigo].numero);
    if (v) return v;
  }
  return versiones[0];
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
 * «Reciente» de la web: lo que salió hoy y los días anteriores, una tarjeta
 * por obra en el idioma de la app.
 *
 * El sitio la da en una sola lista, sin páginas. De la segunda en adelante
 * se sigue por el catálogo en español, de lo más leído a lo menos, sin
 * repetir lo que ya salió en la primera (lo mismo que hace Ikigai con su
 * portada): así la zona no se corta en seco al bajar.
 */
export async function latest(page: number): Promise<PrismItem[]> {
  const preferido = await idiomaPreferido();
  const lista = await recientesGuardados(preferido);
  if (page <= 1) return lista;
  const yaSalieron = new Set(lista.map((i) => i.url));
  const resto: Obra[] = [];
  for (const tipo of ['serializing', 'completed']) {
    for (const g of await catalogoGuardado(tipo, preferido)) {
      const o = elegir(g.obras, (x) => x.idioma, preferido);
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
let _recientes: { cuando: number; idioma: string; items: PrismItem[] } | null = null;
async function recientesGuardados(preferido: string): Promise<PrismItem[]> {
  if (
    _recientes &&
    _recientes.idioma === preferido &&
    Date.now() - _recientes.cuando < 10 * 60 * 1000
  ) {
    return _recientes.items;
  }
  const vistos = new Set<number>();
  const items: PrismItem[] = [];
  for (const versiones of await recientes(preferido)) {
    // Una sola versión por obra (ver `elegir`).
    const r = elegir(versiones, (v) => v.obra.idioma, preferido);
    if (!r || vistos.has(r.obra.id)) continue;
    vistos.add(r.obra.id);
    items.push(tarjeta(r.obra, r.capitulo));
  }
  _recientes = { cuando: Date.now(), idioma: preferido, items };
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
  // Con un idioma elegido, solo las obras que están en ese idioma. Con
  // «Todos», cada obra una vez, en el idioma de la app si lo tiene.
  const idioma = idiomaDe(filter);
  const preferido = await idiomaPreferido();
  const estados = elegidos(filter, 'estado').filter((e) => ESTADOS[e]);
  const generos = elegidos(filter, 'genero');
  const orden = filter?.['orden']?.[0] || 'popular';
  const tipos = estados.length ? estados : ['serializing', 'completed', 'one-shot'];

  // Una obra puede estar en dos listas (un one-shot que además es serie): se
  // cuenta una vez.
  const vistos = new Set<number>();
  const obras: Obra[] = [];
  const buscado = normal(keyword);
  for (const tipo of tipos) {
    for (const g of await catalogoGuardado(tipo, idioma || preferido)) {
      const o = idioma ? enIdioma(g.obras, idioma) : elegir(g.obras, (x) => x.idioma, preferido);
      if (!o || vistos.has(o.id)) continue;
      if (!generos.every((x) => g.etiquetas.includes(x))) continue;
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
  const salida: Record<string, string> = { '': 'Todos' };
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
      default: '',
      min: 1,
      max: 1,
    },
    estado: { title: 'Estado', options: ESTADOS, default: '', min: 1, max: 3, combina: 'cualquiera' },
    genero: { title: 'Género', options: generos, default: '', min: 1, max: 6, combina: 'todos' },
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
      default: '',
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
  const preferido = await idiomaPreferido();
  const pedido = filter?.['tipo']?.[0];
  const tipo = pedido && RANKINGS[pedido] ? pedido : 'hottest';
  const salida: PrismItem[] = [];
  for (const versiones of await ranking(tipo, idioma || preferido)) {
    const o = idioma ? enIdioma(versiones, idioma) : elegir(versiones, (x) => x.idioma, preferido);
    if (o) salida.push(tarjeta(o));
  }
  return salida;
}

// ─── Ficha ──────────────────────────────────────────────────────────────────

function fechaIso(segundos: number): string | undefined {
  if (!segundos) return undefined;
  return new Date(segundos * 1000).toISOString().slice(0, 10);
}

/** Los capítulos de una versión, como episodios. */
function episodiosDe(f: Ficha): PrismEpisode[] {
  return f.capitulos.map((c) => {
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
}

function nombreDelIdioma(numero: number): string {
  return Object.values(IDIOMAS).find((i) => i.numero === numero)?.nombre ?? 'Otro idioma';
}

/**
 * La ficha, con un grupo de capítulos por idioma.
 *
 * El sitio dice en qué idiomas está la obra (`versiones`) y cada uno tiene su
 * propia ficha: se piden juntas, de a pocas, y la que falle se saltea. El
 * grupo del idioma de la app va primero, así que es el que se abre; los demás
 * quedan en el selector de la ficha. El título, la portada y la sinopsis son
 * los de ese idioma también.
 */
export async function detail(url: string): Promise<PrismDetail> {
  const id = Number(url.trim());
  const preferido = await idiomaPreferido();
  const propia = await ficha(String(id));

  const versiones = propia.versiones.length
    ? propia.versiones
    : [{ id, idioma: propia.obra?.idioma ?? 0 }];
  // El orden de los grupos: preferido, inglés, español, y el resto como los
  // numera el sitio.
  const peso = (n: number) => {
    const i = [preferido, 'eng', 'esp'].findIndex((c) => IDIOMAS[c].numero === n);
    return i < 0 ? 10 + n : i;
  };
  versiones.sort((a, b) => peso(a.idioma) - peso(b.idioma));

  const fichas = new Map<number, Ficha>([[id, propia]]);
  const faltan = versiones.filter((v) => !fichas.has(v.id));
  const A_LA_VEZ = 4;
  for (let i = 0; i < faltan.length; i += A_LA_VEZ) {
    await Promise.all(
      faltan.slice(i, i + A_LA_VEZ).map(async (v) => {
        try {
          fichas.set(v.id, await ficha(String(v.id)));
        } catch {
          // Esa versión no contestó: queda fuera, las demás siguen.
        }
      }),
    );
  }

  const grupos = versiones
    .map((v) => ({ v, f: fichas.get(v.id) }))
    .filter((g): g is { v: { id: number; idioma: number }; f: Ficha } =>
      !!g.f && g.f.capitulos.length > 0);
  const principal = grupos[0]?.f ?? propia;

  // El aviso del propio sitio va primero: explica por qué faltan capítulos.
  const partes: string[] = [];
  if (principal.conHueco && principal.aviso) partes.push(principal.aviso.trim());
  if (principal.sinopsis) partes.push(principal.sinopsis.trim());

  const extra: Record<string, string> = {};
  if (principal.obra?.autor) extra['Autor'] = principal.obra.autor;
  const idiomas = versiones.map((v) => nombreDelIdioma(v.idioma));
  if (idiomas.length) extra[idiomas.length > 1 ? 'Idiomas' : 'Idioma'] = idiomas.join(', ');
  const proximo = fechaIso(principal.proximo);
  // Una fecha muy lejana es la forma del sitio de decir «sin fecha».
  if (proximo && principal.proximo * 1000 - Date.now() < 365 * 24 * 3600 * 1000) {
    extra['Próximo capítulo'] = proximo;
  }

  const base = {
    title: principal.obra?.nombre || propia.obra?.nombre || 'Sin título',
    cover: principal.obra?.portada || principal.portada || undefined,
    description: partes.length ? partes.join('\n\n') : undefined,
    genres: principal.etiquetas.length ? principal.etiquetas : undefined,
    extra: Object.keys(extra).length ? extra : undefined,
  };
  // En un solo idioma, la lista de siempre, sin selector.
  if (grupos.length <= 1) return { ...base, episodes: episodiosDe(principal) };
  return {
    ...base,
    episodes: [],
    // Los grupos son idiomas: PrismHub los ofrece en un desplegable.
    grupos: 'idioma',
    seasons: grupos.map((g) => ({
      title: nombreDelIdioma(g.v.idioma),
      episodes: episodiosDe(g.f),
    })),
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
