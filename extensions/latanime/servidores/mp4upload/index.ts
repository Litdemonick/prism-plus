// ─── Mp4upload ⚡ nativo ──────────────────────────────────────────────────────
//
// Medido el 2026-08-04 sobre 120 títulos: **101 botones**.
//
//   embed   https://www.mp4upload.com/embed-129ueyj6bsir.html
//   sale    https://a4.mp4upload.com:183/d/xkxv6n5pz3b4quuobcsew…
//   tarda   510–560 ms
//   se abre 206 application/octet-stream
//
// La dirección está en texto plano en la página del embed; alcanza con agarrar
// el primer mp4 que no sea un archivo del propio sitio. Dos cosas que parecen
// un error y no lo son: sale por un puerto raro (`:183`) y NO declara
// `video/mp4` sino `application/octet-stream`. El reproductor lo toma igual.
// El Referer tiene que ser el de mp4upload, con el de latanime no anda.

declare function sendMessage(channel: string, data: string): Promise<string>;

import { pedir, type ServidorResuelto } from '../comun';

export async function resolver(url: string, referer: string): Promise<ServidorResuelto | null> {
  const html = await pedir(url, referer);
  if (!html) return null;
  // El mp4 tiene que ser el ARCHIVO (ruta que termina en .mp4), no cualquier
  // dirección con «.mp4» adentro: `www.mp4upload.com` lo tiene en el nombre
  // del sitio. Con el patrón viejo salía el GIF de seguimiento del sitio en
  // un vídeo vivo y la portada del sitio en uno borrado (medido 2026-12-24:
  // ningún MP4Upload abría).
  const candidatos =
    html.match(/https?:\/\/[^"'\s/]+\/[^"'\s]*\.mp4(?:\?[^"'\s]*)?(?=["'\s]|$)/g) ?? [];
  const real = candidatos.find((u) => !/\.(?:css|js|jpg|png)/.test(u));
  if (!real) return null;
  return { url: real, headers: { Referer: 'https://www.mp4upload.com/' } };
}

/**
 * ¿El vídeo fue borrado? Dos formas, medidas el 2026-12-24:
 *  - la página dice «This video has left the building. Removed from
 *    mp4upload»;
 *  - la página está bien pero el ARCHIVO contesta 404 (un caso en
 *    MonosChinos, Boruto episodio 0).
 * Solo `true` si una de las dos lo confirma; ante la duda, `false`.
 */
export async function borrado(url: string, referer: string): Promise<boolean> {
  const html = await pedir(url, referer);
  if (typeof html !== 'string') return false;
  if (/Removed from mp4upload|has left the building/i.test(html)) return true;
  const archivo = (
    html.match(/https?:\/\/[^"'\s/]+\/[^"'\s]*\.mp4(?:\?[^"'\s]*)?(?=["'\s]|$)/g) ?? []
  ).find((u) => !/\.(?:css|js|jpg|png)/.test(u));
  if (!archivo) return false;
  try {
    const crudo = await sendMessage(
      'request',
      JSON.stringify([
        archivo,
        {
          method: 'get',
          headers: { Referer: 'https://www.mp4upload.com/', Range: 'bytes=0-15' },
          comoBytes: true,
        },
      ]),
    );
    const r = JSON.parse(crudo) as { status?: number };
    return r.status === 404 || r.status === 410;
  } catch {
    return false;
  }
}
