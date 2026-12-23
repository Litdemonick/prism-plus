// ─── InkaPelis · PlayLatinSRC (la lista) ────────────────────────────────────
//
// Otro de los reproductores de `config.js`. Como Vimeus, no es un servidor de
// vídeo: su página `/movie/<tmdb>` trae, en el `fetch` que arma la lista, un
// cuerpo `{ type, id (tt…), token }` ya firmado. Ese cuerpo se manda tal cual a
// `POST /api/embed-links` y vuelve `sources[{url, version}]`.
//
// Medido el 2026-12-23 con Interstellar (TMDB 157336): ocho enlaces, cuatro
// servidores en latino y castellano:
//
//   dropload    dr0pstream.com/e/…   ⚡ HLS 720p
//   supervideo  superplayer.ws/e/…   ⚡ el MISMO archivo de dropcdn que dropload
//   mixdrop     mxdrop.to/e/…        ⚡ MP4 directo, se adelanta por tramos
//   doodstream  doodstream.com/e/…   ✗ corta la conexión en el saludo TLS
//
// Solo películas: con series (`/serial/<tmdb>`) devuelve OTRO título, así que
// ahí no se usa.
import { pedir, enviar } from './comun';
import { type Enlace } from './vimeus';

const BASE = 'https://playlatinsrc.co';

/** «latino» → «Latino». */
function idiomaDe(version: string | undefined): string {
  const v = (version || '').toLowerCase();
  if (v.indexOf('lat') === 0) return 'Latino';
  if (v.indexOf('cast') === 0 || v.indexOf('esp') === 0) return 'Castellano';
  if (v.indexOf('sub') === 0) return 'Subtitulado';
  return v ? v.charAt(0).toUpperCase() + v.slice(1) : 'Latino';
}

/** Los enlaces de una película, o [] si no la tiene. */
export async function enlacesDe(id: number): Promise<Enlace[]> {
  const pagina = `${BASE}/movie/${id}`;
  const html = await pedir(pagina, 'https://inkapelis.cyou/');
  if (!html) return [];
  const cuerpo = /body:\s*JSON\.stringify\(\s*\{([^}]*)\}\s*\)/.exec(html)?.[1];
  if (!cuerpo) return [];
  const campo = (k: string) => new RegExp(`${k}\\s*:\\s*["']([^"']+)["']`).exec(cuerpo)?.[1];
  const tipo = campo('type');
  const tt = campo('id');
  const token = campo('token');
  if (!tipo || !tt || !token) return [];

  const r = await enviar(`${BASE}/api/embed-links`, pagina, '', {
    'Content-Type': 'application/json',
  }, { type: tipo, id: tt, token });
  if (!r) return [];
  let datos: { ok?: boolean; sources?: { url?: string; version?: string }[] };
  try {
    datos = JSON.parse(r.body);
  } catch {
    return [];
  }
  return (datos.sources || [])
    .filter((s) => !!s.url)
    .map((s) => ({ url: s.url as string, idioma: idiomaDe(s.version) }));
}
