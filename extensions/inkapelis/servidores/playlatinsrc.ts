// ─── InkaPelis · PlayLatinSRC (la lista) ────────────────────────────────────
//
// Otro de los reproductores de `config.js`. Como Vimeus, no es un servidor de
// vídeo: su página trae, en el `fetch` que arma la lista, un cuerpo
// `{ type, id (tt…), token }` ya firmado. Ese cuerpo se manda tal cual a
// `POST /api/embed-links` (sin cookies: medido 2026-12-24) y vuelve la lista.
//
// Películas: `/movie/<imdb>` → `sources[{url, version}]`, con latino,
// castellano y subtitulado según el título (Interstellar: los tres).
//
// Series: `/serial/<imdb>` → `tv.version` (el idioma de toda la serie) y
// `tv.seasons[].episodes[].sources[{url}]`. **Con el número de TMDB devuelve
// OTRA serie**: el `config.js` del sitio le pasa el de TMDB (1405, Dexter) y
// PlayLatinSRC lo lee como otra cosa («Mi amor: Seis grandes historias de
// amor», sin vídeo). Por eso el sitio parece no tener la serie. Con el código
// de IMDb sí: Dexter en latino, 96 de 96 episodios (medido 2026-12-24).
//
// **Con las películas pasa lo mismo.** Medido el 2026-12-29: `/movie/601` (E.T.
// en TMDB) firma `tt0085811`, que es «Krull»: los dos servidores daban esa
// película, de una duración casi igual. Con `/movie/tt0083866` da la correcta.
// Por eso todo se pide por IMDb y se compara el código que firma la página: si
// es de otro título, es como si no lo tuviera.
//
// Servidores que trae: dropload, supervideo, mixdrop (solo películas) y
// doodstream. De esos la app ofrece solo los de `index.ts` (hoy, Dropload): un
// título cuenta como «con vídeo» únicamente si trae alguno de ESOS, así nunca
// aparece algo que solo tiene un servidor que no se ofrece.
import { pedir, enviar } from './comun';
import { servidorDe } from './index';
import { type Enlace } from './vimeus';
import { tmdb, type Clase } from '../tmdb';

const BASE = 'https://playlatinsrc.co';

/** «latino» → «Latino». */
function idiomaDe(version: string | undefined): string {
  const v = (version || '').toLowerCase();
  if (v.indexOf('lat') === 0) return 'Latino';
  if (v.indexOf('cast') === 0 || v.indexOf('esp') === 0) return 'Castellano';
  if (v.indexOf('sub') === 0) return 'Subtitulado';
  return v ? v.charAt(0).toUpperCase() + v.slice(1) : 'Latino';
}

// ─── El código de IMDb de un título ─────────────────────────────────────────
// Se guarda: no cambia, y cada lista lo pide por cada tarjeta. Tope para que
// no crezca sin fin.
const imdbDeTitulo = new Map<string, string | null>();
const TOPE_IMDB = 3000;

async function imdbDe(clase: Clase, id: number): Promise<string | null> {
  const clave = `${clase}/${id}`;
  if (imdbDeTitulo.has(clave)) return imdbDeTitulo.get(clave) ?? null;
  let tt: string | null = null;
  try {
    const r = await tmdb<{ imdb_id?: string | null }>(`/${clase}/${id}/external_ids`);
    tt = r.imdb_id && /^tt\d+$/.test(r.imdb_id) ? r.imdb_id : null;
  } catch {
    // Sin respuesta de TMDB: no se guarda, se vuelve a preguntar la próxima.
    return null;
  }
  if (imdbDeTitulo.size >= TOPE_IMDB) {
    const viejo = imdbDeTitulo.keys().next().value;
    if (viejo !== undefined) imdbDeTitulo.delete(viejo);
  }
  imdbDeTitulo.set(clave, tt);
  return tt;
}

// ─── La lista ───────────────────────────────────────────────────────────────
interface Fuente {
  url?: string;
  version?: string;
}

interface Datos {
  ok?: boolean;
  sources?: Fuente[];
  tv?: {
    version?: string;
    seasons?: { season_number?: number; episodes?: { episode_number?: number; sources?: Fuente[] }[] }[];
  };
}

/**
 * La respuesta entera de un título, o null si PlayLatinSRC no lo tiene (o no
 * contestó). Una serie trae TODAS sus temporadas en una sola respuesta.
 */
async function datosDe(clase: Clase, id: number): Promise<Datos | null> {
  const clave = await imdbDe(clase, id);
  if (!clave) return null;
  const pagina = `${BASE}/${clase === 'tv' ? 'serial' : 'movie'}/${clave}`;
  const html = await pedir(pagina, 'https://inkapelis.cyou/');
  if (!html) return null;
  // Sin token la página es la de «no lo tenemos».
  const cuerpo = /body:\s*JSON\.stringify\(\s*\{([^}]*)\}\s*\)/.exec(html)?.[1];
  if (!cuerpo) return null;
  const campo = (k: string) => new RegExp(`${k}\\s*:\\s*["']([^"']+)["']`).exec(cuerpo)?.[1];
  const tipo = campo('type');
  const tt = campo('id');
  const token = campo('token');
  if (!tipo || !tt || !token) return null;
  if (tt !== clave) {
    console.log(`[inkapelis] PlayLatinSRC contestó con otro título (${tt} por ${clave}): no se ofrece`);
    return null;
  }

  const r = await enviar(
    `${BASE}/api/embed-links`,
    pagina,
    JSON.stringify({ type: tipo, id: tt, token }),
    { 'Content-Type': 'application/json' },
  );
  if (!r) return null;
  try {
    const datos = JSON.parse(r.body) as Datos;
    return datos && datos.ok ? datos : null;
  } catch {
    return null;
  }
}

/** Los enlaces de una película o de un episodio, o [] si no los tiene. */
export async function enlacesDe(
  clase: Clase,
  id: number,
  temporada?: number,
  episodio?: number,
): Promise<Enlace[]> {
  const datos = await datosDe(clase, id);
  if (!datos) return [];
  if (clase === 'movie') {
    return (datos.sources || [])
      .filter((s) => !!s.url)
      .map((s) => ({ url: s.url as string, idioma: idiomaDe(s.version) }));
  }
  const idioma = idiomaDe(datos.tv?.version);
  const temp = (datos.tv?.seasons || []).find((s) => s.season_number === temporada);
  const ep = (temp?.episodes || []).find((e) => e.episode_number === episodio);
  return (ep?.sources || [])
    .filter((s) => !!s.url)
    .map((s) => ({ url: s.url as string, idioma }));
}

/** Un enlace de un servidor que la app ofrece. */
function ofrecido(f: Fuente): boolean {
  return !!f.url && servidorDe(f.url) !== null;
}

/**
 * ¿Tiene vídeo este título? Una película: si trae algún enlace de un servidor
 * que se ofrece. Una serie: si algún episodio trae alguno (lo que falte lo
 * dice la app al abrirlo, igual que con Vimeus). Null si no se sabe: falló el
 * pedido o no contestó como siempre. A un título que no tiene contesta
 * `ok: true` con la lista vacía (medido 2027-01-01).
 */
export async function tiene(clase: Clase, id: number): Promise<boolean | null> {
  const datos = await datosDe(clase, id);
  if (!datos) return null;
  if (clase === 'movie') return (datos.sources || []).some(ofrecido);
  return (datos.tv?.seasons || []).some((s) =>
    (s.episodes || []).some((e) => (e.sources || []).some(ofrecido)),
  );
}
