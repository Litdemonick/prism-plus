// ─── InkaPelis · Vimeus (la lista) ──────────────────────────────────────────
//
// Uno de los reproductores de `config.js` del sitio. No es un servidor de
// vídeo: es una página que trae, en `<script type="text/json" id="data">`, la
// lista `embeds[{url, lang, quality, server}]` de ese título. Los enlaces son
// de vimeos.net (ver `vimeos/`).
//
// Medido el 2026-12-23: Spider-Man (TMDB 969681) trae «Latino - Ingles -
// Portugues · Dual 1080p» y Juego de Tronos 1x01 «Latino · Full HD».
import { pedir } from './comun';

/** La clave pública con la que el sitio arma estas direcciones. */
const CLAVE = '7yyCcYQdez9G3IH3w-hlRiCILnXaTMdlGI9KIg1ueIo';
const COLA = `view_key=${CLAVE}&minimal&font=v2&overlay=v2&splash=v2&autoplay=1`;

export interface Enlace {
  url: string;
  /** «Latino», «Subtitulado», «Castellano»… el primero que declara. */
  idioma: string;
}

export function direccionDe(id: number, temporada?: number, episodio?: number): string {
  return temporada && episodio
    ? `https://vimeus.net/e/serie?tmdb=${id}&se=${temporada}&ep=${episodio}&${COLA}`
    : `https://vimeus.net/e/movie?tmdb=${id}&${COLA}`;
}

/** «Latino - Ingles - Portugues» → «Latino»: el audio principal. */
function idiomaDe(lang: string | undefined): string {
  const primero = (lang || '').split('-')[0].trim().toLowerCase();
  if (primero.indexOf('lat') === 0) return 'Latino';
  if (primero.indexOf('cast') === 0 || primero.indexOf('esp') === 0) return 'Castellano';
  if (primero.indexOf('sub') === 0) return 'Subtitulado';
  if (primero.indexOf('ing') === 0 || primero.indexOf('eng') === 0) return 'Inglés';
  return primero ? primero.charAt(0).toUpperCase() + primero.slice(1) : 'Latino';
}

/**
 * Si Vimeus dijo que NO lo tiene, que no es lo mismo que no contestar: su
 * respuesta es «Not Found» a secas (404, 18 letras; medido 2027-01-01).
 */
const noLoTienen = new Map<string, true>();
export const dijoQueNo = (id: number, temporada?: number, episodio?: number): boolean =>
  noLoTienen.has(direccionDe(id, temporada, episodio));

/** Los enlaces de un título, o [] si Vimeus no lo tiene. */
export async function enlacesDe(id: number, temporada?: number, episodio?: number): Promise<Enlace[]> {
  const pagina = direccionDe(id, temporada, episodio);
  const html = await pedir(pagina, 'https://inkapelis.cyou/');
  noLoTienen.delete(pagina);
  if (!html) return [];
  if (html.length < 100 && /not found/i.test(html)) {
    if (noLoTienen.size >= 2000) noLoTienen.clear();
    noLoTienen.set(pagina, true);
    return [];
  }
  const m = /<script[^>]*id="data"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!m) return [];
  let datos: { embeds?: { url?: string; lang?: string }[] };
  try {
    datos = JSON.parse(m[1].trim());
  } catch {
    return [];
  }
  return (datos.embeds || [])
    .filter((e) => !!e.url)
    .map((e) => ({ url: e.url as string, idioma: idiomaDe(e.lang) }));
}
