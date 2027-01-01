// ─── InkaPelis · ficha ──────────────────────────────────────────────────────
//
// La ficha sale de `movie/<id>` o `tv/<id>`, igual que en el sitio. Las
// temporadas de una serie se piden JUNTO con la ficha: TMDB acepta hasta 20
// `season/N` en `append_to_response`, así que una serie de 36 temporadas son
// 2 pedidos y no 37.
//
// Los episodios que todavía no se estrenaron no se listan: ningún
// reproductor los tiene y quedaban como episodios que no abren.
import type { ContentStatus, PrismDetail, PrismEpisode, PrismSeason } from '../../sdk/types';
import {
  anioDe, generosDe, idDe, IDIOMA_INGLES, IDIOMA_LATINO, imagen, legible, puntaje, tmdb, verEpisodioUrl, verPeliculaUrl,
  type Referencia,
} from './tmdb';

interface TmdbGenero { id: number; name: string }

interface TmdbPelicula {
  id: number;
  title: string;
  original_title?: string;
  overview?: string;
  poster_path?: string | null;
  release_date?: string;
  runtime?: number;
  vote_average?: number;
  genres?: TmdbGenero[];
  status?: string;
  adult?: boolean;
  production_countries?: { name: string }[];
  imdb_id?: string;
}

interface TmdbEpisodio {
  episode_number: number;
  name?: string;
  air_date?: string | null;
  still_path?: string | null;
  runtime?: number | null;
}

interface TmdbTemporada {
  season_number: number;
  name?: string;
  air_date?: string | null;
  poster_path?: string | null;
  episodes?: TmdbEpisodio[];
}

interface TmdbSerie {
  id: number;
  name: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  first_air_date?: string;
  vote_average?: number;
  genres?: TmdbGenero[];
  status?: string;
  adult?: boolean;
  origin_country?: string[];
  seasons?: { season_number: number; episode_count?: number }[];
  [extra: string]: unknown;
}

/** Cuántas temporadas acepta TMDB por pedido. */
const POR_PEDIDO = 20;

function hoy(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Los géneros en español. TMDB deja varios en inglés aunque se le pida
 * español («Action & Adventure», «Kids»): manda el número, no el nombre.
 */
function nombresDe(generos: TmdbGenero[] | undefined): string[] {
  return (generos || []).map((g) => generosDe([g.id])?.[0] || g.name);
}

function estadoDe(s: string | undefined): ContentStatus | undefined {
  if (s === 'Returning Series') return 'ongoing';
  if (s === 'Ended' || s === 'Canceled') return 'completed';
  if (s === 'In Production' || s === 'Planned' || s === 'Post Production' || s === 'Rumored') return 'upcoming';
  if (s === 'Released') return 'completed';
  return undefined;
}

/** El mismo nombre que se ve en las listas (ver `legible` en `tmdb.ts`). */
async function nombreDe(ref: 'movie' | 'tv', id: number, suyo: string): Promise<string> {
  if (legible(suyo)) return suyo;
  for (const idioma of [IDIOMA_LATINO, IDIOMA_INGLES]) {
    const r = await tmdb<{ title?: string; name?: string }>(`/${ref}/${id}`, '', idioma).catch(() => null);
    const t = r?.title || r?.name;
    if (t && legible(t)) return t;
  }
  return suyo;
}

async function fichaPelicula(id: number): Promise<PrismDetail> {
  const p = await tmdb<TmdbPelicula>(`/movie/${id}`);
  const titulo = await nombreDe('movie', id, p.title);
  const extra: Record<string, string> = {};
  if (p.original_title && p.original_title !== titulo) extra['Título original'] = p.original_title;
  if (p.runtime) extra['Duración'] = `${Math.floor(p.runtime / 60)}h ${p.runtime % 60}m`;
  const paises = (p.production_countries || []).map((c) => c.name);
  if (paises.length) extra['País'] = paises.join(', ');
  return {
    title: titulo,
    cover: imagen(p.poster_path, 'w500'),
    description: p.overview || undefined,
    episodes: [{
      title: titulo,
      url: verPeliculaUrl(p.title, p.id),
      duration: p.runtime ? p.runtime * 60 : undefined,
      airDate: p.release_date || undefined,
    }],
    genres: nombresDe(p.genres),
    status: estadoDe(p.status),
    year: anioDe(p.release_date),
    rating: puntaje(p.vote_average),
    extra,
    type: 'bangumi',
    adult: p.adult ? true : undefined,
  };
}

/** Pide la ficha con un tramo de temporadas pegado. */
async function serieConTemporadas(id: number, numeros: number[]): Promise<TmdbSerie> {
  const tramo = numeros.map((n) => `season/${n}`).join(',');
  return tmdb<TmdbSerie>(`/tv/${id}`, tramo ? `append_to_response=${encodeURIComponent(tramo)}` : '');
}

function episodiosDe(serie: TmdbSerie, t: TmdbTemporada, limite: string): PrismEpisode[] {
  return (t.episodes || [])
    .filter((e) => !e.air_date || e.air_date <= limite)
    .sort((a, b) => a.episode_number - b.episode_number)
    .map((e) => ({
      title: `Episodio ${e.episode_number}`,
      url: verEpisodioUrl(serie.name, serie.id, t.season_number, e.episode_number),
      thumbnail: imagen(e.still_path, 'w300'),
      duration: e.runtime ? e.runtime * 60 : undefined,
      airDate: e.air_date || undefined,
      number: e.episode_number,
    }));
}

async function fichaSerie(id: number): Promise<PrismDetail> {
  // Primer pedido: la ficha y las 20 primeras temporadas a la vez. Como la
  // lista de temporadas todavía no se sabe, se piden 0..19 (las que no
  // existen TMDB simplemente no las devuelve).
  const primeras = Array.from({ length: POR_PEDIDO }, (_, i) => i);
  const serie = await serieConTemporadas(id, primeras);
  const numeros = (serie.seasons || []).map((s) => s.season_number);
  const resto = numeros.filter((n) => primeras.indexOf(n) < 0);
  const tramos: number[][] = [];
  for (let i = 0; i < resto.length; i += POR_PEDIDO) tramos.push(resto.slice(i, i + POR_PEDIDO));
  const extras = await Promise.all(
    tramos.map((t) => serieConTemporadas(id, t).catch((e) => {
      console.log(`[inkapelis] temporadas ${t[0]}–${t[t.length - 1]} sin cargar: ${e}`);
      return {} as TmdbSerie;
    })),
  );

  const limite = hoy();
  const porNumero = (n: number): TmdbTemporada | undefined => {
    const clave = `season/${n}`;
    const t = (serie[clave] || extras.map((x) => x[clave]).find((x) => !!x)) as TmdbTemporada | undefined;
    return t && t.episodes ? t : undefined;
  };
  // La 0 («Especiales») al final, como en las demás extensiones.
  const orden = numeros.slice().sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));
  const seasons: PrismSeason[] = [];
  for (const n of orden) {
    const t = porNumero(n);
    if (!t) continue;
    const episodes = episodiosDe(serie, t, limite);
    if (!episodes.length) continue;
    seasons.push({
      title: n === 0 ? 'Especiales' : `Temporada ${n}`,
      episodes,
      year: anioDe(t.air_date || undefined),
      cover: imagen(t.poster_path, 'w342'),
    });
  }

  const titulo = await nombreDe('tv', id, serie.name);
  const extra: Record<string, string> = {};
  if (serie.original_name && serie.original_name !== titulo) extra['Título original'] = serie.original_name;
  if (serie.origin_country?.length) extra['País'] = serie.origin_country.join(', ');
  return {
    title: titulo,
    cover: imagen(serie.poster_path, 'w500'),
    description: serie.overview || undefined,
    episodes: [],
    seasons,
    genres: nombresDe(serie.genres),
    status: estadoDe(serie.status),
    year: anioDe(serie.first_air_date),
    rating: puntaje(serie.vote_average),
    extra,
    type: 'bangumi',
    adult: serie.adult ? true : undefined,
  };
}

export async function ficha(ref: Referencia): Promise<PrismDetail> {
  const id = await idDe(ref);
  return ref.clase === 'tv' ? fichaSerie(id) : fichaPelicula(id);
}
