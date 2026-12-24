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
 * ¿El vídeo fue borrado? La página dice «This video has left the building.
 * Removed from mp4upload» (medido 2026-12-24). Solo `true` si lo dice.
 */
export async function borrado(url: string, referer: string): Promise<boolean> {
  const html = await pedir(url, referer);
  return typeof html === 'string' && /Removed from mp4upload|has left the building/i.test(html);
}
