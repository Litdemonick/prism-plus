// ─── InkaPelis · VixSrc ⚡ nativo ────────────────────────────────────────────
//
// «Opción 3» del sitio (`vixsrc.to/movie/<tmdb>?lang=es`). Medido el
// 2026-12-23, tres pedidos y ningún script:
//
//   1. `GET /api/movie/<id>?lang=es` (o `/api/tv/<id>/<s>/<e>`) → `{src}`:
//      la página del reproductor, ya firmada (`token` y `expires`).
//   2. Esa página trae `window.masterPlaylist = {params:{token, expires},
//      url}`; la lista es `url` + esos dos parámetros (+ `h=1` si
//      `canPlayFHD`, que es lo que habilita 1080p).
//   3. Se pide la lista: confirma que el vídeo existe y dice qué audios trae.
//
// **El audio no es en español.** Las muestras traen italiano (por defecto) e
// inglés, con subtítulos en esos dos. Por eso va último y su nombre dice los
// audios que trae de verdad, leídos de la lista: si algún título trae
// español, el nombre lo dice.
import { pedir, type ServidorResuelto } from './comun';

const HOST = 'https://vixsrc.to';
const CABECERAS = { Referer: `${HOST}/`, Origin: HOST };

export function direccionDe(id: number, temporada?: number, episodio?: number): string {
  return temporada && episodio
    ? `${HOST}/tv/${id}/${temporada}/${episodio}?lang=es`
    : `${HOST}/movie/${id}?lang=es`;
}

/** Los nombres de los audios de una lista HLS, en español. */
const NOMBRES: Record<string, string> = {
  spa: 'Español', es: 'Español', lat: 'Latino', eng: 'Inglés', en: 'Inglés',
  ita: 'Italiano', it: 'Italiano', jpn: 'Japonés', ja: 'Japonés',
  kor: 'Coreano', ko: 'Coreano', fre: 'Francés', fra: 'Francés', fr: 'Francés',
  ger: 'Alemán', deu: 'Alemán', de: 'Alemán', por: 'Portugués', pt: 'Portugués',
  chi: 'Chino', zho: 'Chino', zh: 'Chino', hin: 'Hindi', hi: 'Hindi',
};

function audiosDe(lista: string): string[] {
  const out: string[] = [];
  const re = /#EXT-X-MEDIA:TYPE=AUDIO[^\n]*LANGUAGE="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(lista))) {
    const n = NOMBRES[m[1].toLowerCase()] || m[1];
    if (out.indexOf(n) < 0) out.push(n);
  }
  return out;
}

/** El idioma para el nombre de la fuente: español si lo trae, si no los que trae. */
function idiomaDe(audios: string[]): string {
  const es = audios.find((a) => a === 'Latino' || a === 'Español');
  if (es) return es;
  return audios.length ? audios.join('/') : 'Original';
}

export async function resolver(url: string, _referer: string): Promise<ServidorResuelto | null> {
  // Una lista ya resuelta (cambio de servidor): lleva su propia firma.
  if (url.indexOf('/playlist/') >= 0) return { url, headers: CABECERAS };

  const m = /vixsrc\.to\/(movie\/\d+|tv\/\d+\/\d+\/\d+)/.exec(url);
  if (!m) return null;
  const api = await pedir(`${HOST}/api/${m[1]}?lang=es`, url);
  let src: string | undefined;
  try {
    src = api ? JSON.parse(api).src : undefined;
  } catch {
    src = undefined;
  }
  if (!src) return null;

  const html = await pedir(`${HOST}${src}`, url);
  if (!html) return null;
  const tramo = html.slice(html.indexOf('window.masterPlaylist'));
  const token = /'token':\s*'([^']+)'/.exec(tramo)?.[1];
  const expira = /'expires':\s*'(\d+)'/.exec(tramo)?.[1];
  const base = /url:\s*'([^']+)'/.exec(tramo)?.[1];
  if (!token || !expira || !base) return null;
  const fhd = /window\.canPlayFHD\s*=\s*true/.test(html) ? '&h=1' : '';
  const lista = `${base}${base.indexOf('?') >= 0 ? '&' : '?'}token=${token}&expires=${expira}${fhd}&lang=es`;

  const m3u = await pedir(lista, `${HOST}/`, { Origin: HOST });
  if (!m3u || m3u.indexOf('#EXTM3U') < 0) return null;
  return { url: lista, headers: CABECERAS, idioma: idiomaDe(audiosDe(m3u)) };
}
