// ─── InkaPelis · reproducción ───────────────────────────────────────────────
//
// De la dirección del episodio (o de la película) se saca el número de TMDB,
// se pide la lista de Vimeus y se resuelve cada enlace de Vimeos. El nombre de
// cada fuente es «Vimeos · Idioma». Por qué queda un solo servidor: ver
// `servidores/index.ts`.
import type { PrismStream, PrismWatch } from '../../sdk/types';
import { resolver, servidorDe } from './servidores';
import { embedDeResuelta } from './servidores/vimeos';
import { enlacesDe as enlacesDeVimeus, type Enlace } from './servidores/vimeus';
import { idDe, referenciaDe } from './tmdb';

/** El orden de los idiomas: latino primero, como en el sitio. */
const ORDEN_IDIOMA = ['Latino', 'Castellano', 'Subtitulado'];

function ordenIdioma(i: string): number {
  const n = ORDEN_IDIOMA.indexOf(i);
  return n < 0 ? ORDEN_IDIOMA.length : n;
}

/**
 * Una dirección ya resuelta que hay que volver a resolver: la de Vimeos lleva
 * una credencial que no viaja con ella y vence (ver `vimeos/`). La app la pide
 * de nuevo al cambiar de servidor o de calidad y al descargar.
 */
export function volverAResolver(url: string): boolean {
  return embedDeResuelta(url) !== null;
}

async function uno(url: string, referer: string): Promise<PrismStream | null> {
  const r = await resolver(url, referer);
  // `nativo`: medido bajando vídeo de verdad; sin esto la app adivina por el
  // nombre.
  return r ? { url: r.url, headers: r.headers, nativo: true } : null;
}

export async function reproducir(url: string): Promise<PrismWatch> {
  // Cambio de servidor desde la app: llega el embed, o la dirección resuelta.
  const embed = embedDeResuelta(url) || (servidorDe(url) ? url : null);
  if (embed) {
    const s = await uno(embed, 'https://inkapelis.cyou/');
    return s ? { streams: [s] } : { streams: [], reason: 'servidores_no_disponibles' };
  }

  const ref = referenciaDe(url);
  if (ref.clase === 'tv' && !(ref.temporada && ref.episodio)) {
    return { streams: [], reason: 'sin_servidores' };
  }
  const id = await idDe(ref);
  const lista = await enlacesDeVimeus(id, ref.temporada, ref.episodio).catch(() => [] as Enlace[]);

  // Uno por dirección, solo los que la app sabe reproducir, latino primero.
  const vistos: Record<string, boolean> = {};
  const enlaces: Enlace[] = [];
  for (const e of lista) {
    if (vistos[e.url] || !servidorDe(e.url)) continue;
    vistos[e.url] = true;
    enlaces.push(e);
  }
  console.log(`[inkapelis] TMDB ${id}${ref.temporada ? ` ${ref.temporada}x${ref.episodio}` : ''}: ${lista.length} enlaces, ${enlaces.length} propios`);
  if (!enlaces.length) {
    return { streams: [], reason: lista.length ? 'servidores_no_disponibles' : 'sin_servidores' };
  }
  enlaces.sort((a, b) => ordenIdioma(a.idioma) - ordenIdioma(b.idioma));

  const resueltos = await Promise.all(
    enlaces.map((e) => uno(e.url, 'https://inkapelis.cyou/').catch(() => null)),
  );
  // El nombre de cada fuente tiene que ser único: la app las guarda por nombre.
  const usados: Record<string, number> = {};
  const streams: PrismStream[] = [];
  resueltos.forEach((r, i) => {
    if (!r) return;
    const base = `Vimeos · ${enlaces[i].idioma}`;
    usados[base] = (usados[base] || 0) + 1;
    streams.push({ ...r, quality: usados[base] > 1 ? `${base} ${usados[base]}` : base });
  });
  if (!streams.length) return { streams: [], reason: 'servidores_no_disponibles' };
  return { streams };
}
