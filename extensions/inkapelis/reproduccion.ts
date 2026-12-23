// ─── InkaPelis · reproducción ───────────────────────────────────────────────
//
// De la dirección del episodio (o de la película) se saca el número de TMDB,
// se piden las listas de los reproductores del sitio y se resuelve cada
// enlace. El nombre de cada fuente es «Servidor · Idioma».
import type { PrismStream, PrismWatch } from '../../sdk/types';
import { resolver, servidorDe, SERVIDORES } from './servidores';
import { embedDeResuelta } from './servidores/vimeos';
import { enlacesDe as enlacesDeVimeus, type Enlace } from './servidores/vimeus';
import { enlacesDe as enlacesDePlayLatin } from './servidores/playlatinsrc';
import { direccionDe as direccionVixSrc } from './servidores/vixsrc';
import { idDe, referenciaDe } from './tmdb';

/** El orden de los idiomas: latino primero, como en el sitio. */
const ORDEN_IDIOMA = ['Latino', 'Castellano', 'Subtitulado'];

function ordenIdioma(i: string): number {
  const n = ORDEN_IDIOMA.indexOf(i);
  return n < 0 ? ORDEN_IDIOMA.length : n;
}

function ordenServidor(url: string): number {
  const s = servidorDe(url);
  return s ? SERVIDORES.indexOf(s) : SERVIDORES.length;
}

// ─── Direcciones resueltas que hay que volver a resolver ────────────────────
//
// La app recibe los servidores alternativos SOLO con su dirección y su
// Referer (`X-Servers` / `X-Server-Referers` del empaquetado): el User-Agent
// con que se resolvieron se pierde. Dropload, SuperVideo y MixDrop atan la
// firma a ese User-Agent (medido el 2026-12-23: el mismo 200, otro 403), así
// que al elegirlos en el selector o al descargarlos daban 403 en la app aunque
// anduvieran perfecto acá. Igual que Vimeos: la app pide de nuevo esa
// dirección, se reconoce de qué reproductor salió y se resuelve otra vez, con
// sus cabeceras completas.

/** Ruta del archivo (sin nodo ni firma) → la página del reproductor. */
const embedDeArchivo = new Map<string, string>();
const TOPE_DE_ARCHIVOS = 300;

function archivoDe(url: string): string {
  return url.replace(/^https?:\/\/[^/]+/, '').split('?')[0];
}

function anotarArchivo(resuelta: string, embed: string): void {
  const clave = archivoDe(resuelta);
  embedDeArchivo.delete(clave);
  embedDeArchivo.set(clave, embed);
  if (embedDeArchivo.size > TOPE_DE_ARCHIVOS) {
    const vieja = embedDeArchivo.keys().next().value;
    if (vieja !== undefined) embedDeArchivo.delete(vieja);
  }
}

/**
 * La página del reproductor de una dirección ya resuelta de Dropload, SuperVideo
 * o MixDrop. Si se perdió lo anotado (la app reinició el motor), se rearma con
 * el código del archivo, que en Dropload y MixDrop es el mismo del reproductor.
 */
function embedPropio(url: string): string | null {
  const anotado = embedDeArchivo.get(archivoDe(url));
  if (anotado) return anotado;
  const drop = /dropcdn\.[a-z]+\/hls2\/[^/]+\/[^/]+\/([a-z0-9]{8,})_[a-z]\//i.exec(url);
  if (drop) return `https://dr0pstream.com/e/${drop[1]}`;
  const mix = /mxcontent\.[a-z]+\/v2\/([a-z0-9]{8,})\.mp4/i.exec(url);
  if (mix) return `https://mxdrop.to/e/${mix[1]}`;
  return null;
}

/**
 * Una dirección ya resuelta que hay que volver a resolver: la de Vimeos lleva
 * una credencial que no viaja con ella y vence (ver `vimeos/`); las de
 * Dropload, SuperVideo y MixDrop, un User-Agent que tampoco viaja.
 */
export function volverAResolver(url: string): boolean {
  return embedDeResuelta(url) !== null || embedPropio(url) !== null;
}

interface Resuelto { stream: PrismStream; idioma?: string }

async function uno(url: string, referer: string): Promise<Resuelto | null> {
  const r = await resolver(url, referer);
  // `nativo`: todos los servidores se midieron bajando vídeo de verdad (ver
  // `servidores/index.ts`); sin esto la app adivina por el nombre.
  return r ? { stream: { url: r.url, headers: r.headers, nativo: true }, idioma: r.idioma } : null;
}

export async function reproducir(url: string): Promise<PrismWatch> {
  // Cambio de servidor desde la app: llega el embed, o la dirección resuelta.
  const embed = embedDeResuelta(url) || embedPropio(url) || (servidorDe(url) ? url : null);
  if (embed) {
    const s = await uno(embed, 'https://inkapelis.cyou/');
    return s ? { streams: [s.stream] } : { streams: [], reason: 'servidores_no_disponibles' };
  }

  const ref = referenciaDe(url);
  if (ref.clase === 'tv' && !(ref.temporada && ref.episodio)) {
    return { streams: [], reason: 'sin_servidores' };
  }
  const id = await idDe(ref);
  const listas = await Promise.all([
    enlacesDeVimeus(id, ref.temporada, ref.episodio).catch(() => [] as Enlace[]),
    // VixSrc no tiene lista: hay uno por título, o ninguno (lo dice al resolver).
    Promise.resolve([{ url: direccionVixSrc(id, ref.temporada, ref.episodio), idioma: 'Original' }]),
    // PlayLatinSRC, solo con películas (con series da otro título).
    ref.clase === 'tv' ? Promise.resolve([] as Enlace[]) : enlacesDePlayLatin(id).catch(() => [] as Enlace[]),
  ]);

  // Uno por dirección, solo los que la app sabe reproducir, en orden.
  const vistos: Record<string, boolean> = {};
  const enlaces: Enlace[] = [];
  for (const e of ([] as Enlace[]).concat(...listas)) {
    if (vistos[e.url] || !servidorDe(e.url)) continue;
    vistos[e.url] = true;
    enlaces.push(e);
  }
  const total = listas.reduce((a, l) => a + l.length, 0);
  console.log(`[inkapelis] TMDB ${id}${ref.temporada ? ` ${ref.temporada}x${ref.episodio}` : ''}: ${total} enlaces, ${enlaces.length} propios`);
  if (!enlaces.length) {
    return { streams: [], reason: total ? 'servidores_no_disponibles' : 'sin_servidores' };
  }
  enlaces.sort((a, b) => ordenIdioma(a.idioma) - ordenIdioma(b.idioma) || ordenServidor(a.url) - ordenServidor(b.url));

  const resueltos = await Promise.all(
    enlaces.map((e) => uno(e.url, 'https://inkapelis.cyou/').catch(() => null)),
  );
  // El nombre de cada fuente tiene que ser único: la app las guarda por nombre.
  const usados: Record<string, number> = {};
  const streams: PrismStream[] = [];
  // SuperVideo suele entregar el MISMO archivo que Dropload, desde otro nodo
  // del mismo CDN (r1 en vez de r2): se compara la ruta sola, sin el nodo ni
  // la firma (`?t=…`), que cambia en cada pedido.
  const archivos: Record<string, boolean> = {};
  resueltos.forEach((r, i) => {
    if (!r) return;
    const e = enlaces[i];
    if (servidorDe(e.url) !== servidorDe(r.stream.url)) anotarArchivo(r.stream.url, e.url);
    const archivo = archivoDe(r.stream.url);
    if (archivos[archivo]) return;
    archivos[archivo] = true;
    const base = `${servidorDe(e.url)?.boton ?? 'Servidor'} · ${r.idioma || e.idioma}`;
    usados[base] = (usados[base] || 0) + 1;
    streams.push({ ...r.stream, quality: usados[base] > 1 ? `${base} ${usados[base]}` : base });
  });
  if (!streams.length) return { streams: [], reason: 'servidores_no_disponibles' };
  return { streams };
}
