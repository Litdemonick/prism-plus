// ─── InkaPelis · Dropload y SuperVideo ⚡ nativo ─────────────────────────────
//
// Medido el 2026-12-23 (Interstellar, vía PlayLatinSRC):
//
//   embed   https://dr0pstream.com/e/if0916cjhpxb   (Dropload)
//           https://superplayer.ws/e/a4v52n3wcxoy  (SuperVideo)
//   sale    https://r1.dropcdn.io/hls2/…/master.m3u8?t=…
//   tarda   0,4–0,9 s la página; 2,4–3,6 s hasta el primer pedazo de vídeo
//   calidad 720p (una sola variante)
//
// Los dos son la misma familia: la dirección viene en el `eval(p,a,c,k,e,d)`
// de siempre y la saca `buscarDireccion`. SuperVideo, de hecho, entregó el
// MISMO archivo de dropcdn que Dropload: `reproduccion.ts` deja uno solo.
import { pedir, buscarDireccion, hostDe, type ServidorResuelto } from './comun';

export async function resolver(url: string, referer: string): Promise<ServidorResuelto | null> {
  const html = await pedir(url, referer);
  if (!html) return null;
  const host = hostDe(url);
  return buscarDireccion(html, host ? { Referer: `https://${host}/` } : undefined);
}
